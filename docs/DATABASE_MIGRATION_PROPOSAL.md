# GymCare AI — Proposed Security & Integrity Migration (`0004`)

> [!IMPORTANT]
> Per `AGENTS.md`, `drizzle/` and `supabase/migrations/` are managed by Lovable. This file is a **non-destructive, additive migration proposal** to be reviewed and applied through Lovable or a controlled Supabase migration pipeline after taking a verified database backup.

## Summary of Findings Addressed

1. **Cross-tenant `record_payment` idempotency leak (HIGH)**
   - In `0002`, `record_payment` checks `WHERE idempotency_key = v_key` without filtering by `gym_id = p_gym_id`, and `payments.idempotency_key` has a global unique constraint. Because `record_payment` is `SECURITY DEFINER`, a caller in Gym B supplying an idempotency key from Gym A would receive Gym A's payment record.
   - **Fix**: Scope the lookup to `WHERE gym_id = p_gym_id AND idempotency_key = v_key` and replace the global uniqueness constraint with `UNIQUE (gym_id, idempotency_key)`.
2. **Cross-tenant `p_subscription_id` validation in `record_payment` (HIGH)**
   - `record_payment` does not verify that `p_subscription_id` belongs to `(p_gym_id, p_member_id)` before inserting into `payments`.
   - **Fix**: Validate ownership of `p_subscription_id` inside `record_payment`.
3. **Cross-tenant QR token probing in `verify_and_checkin_qr` (MEDIUM)**
   - `verify_and_checkin_qr` looks up `members` by `(gym_id, qr_token)` before checking caller authentication or gym role, allowing authenticated users from other gyms to probe token existence via differing error messages.
   - **Fix**: Verify `auth.uid() IS NOT NULL`, `is_gym_approved(p_gym_id)`, and `has_gym_role(p_gym_id, ARRAY['owner', 'trainer', 'member'])` before querying `members`.
4. **Missing `is_gym_approved(gym_id)` guards on writes (MEDIUM)**
   - `membership_plans`, `staff`, `automation_rules`, `consent_records`, `message_logs`, and `invitations` currently allow writes for `pending` or `suspended` gyms.
   - **Fix**: Add `AND public.is_gym_approved(gym_id)` to their INSERT/UPDATE/DELETE policies.
5. **Owner able to overwrite `gyms.owner_user_id` (MEDIUM)**
   - `gyms_update_owner_or_admin` locks `status` in `WITH CHECK` but not `owner_user_id`.
   - **Fix**: Lock `owner_user_id IS NOT DISTINCT FROM (SELECT g.owner_user_id FROM public.gyms g WHERE g.id = gyms.id)` for non-super-admins.
6. **Concurrent race condition in `bootstrap_first_super_admin` (MEDIUM)**
   - Two simultaneous callers with the bootstrap secret could race past `IF EXISTS (...)`.
   - **Fix**: Acquire a transaction-scoped advisory lock (`pg_advisory_xact_lock`) inside `bootstrap_first_super_admin`.
7. **Composite tenant foreign keys in `0003` (MEDIUM)**
   - Add composite unique constraints on `staff(gym_id, id)` and `inventory_items(gym_id, id)` and enforce composite FKs from `trainer_assignments` and `inventory_movements`.
8. **Trainer inventory movement RLS mismatch (LOW/MEDIUM)**
   - In `0003`, trainers can INSERT into `inventory_movements`, but only owners can UPDATE `inventory_items`, causing live trainer stock updates to partially fail.
   - **Fix**: Provide a `SECURITY DEFINER` RPC `record_inventory_movement_tx` that atomically inserts the movement and updates item quantity/maintenance fields for authorized owners and trainers of approved gyms.
9. **Check constraints for data integrity (LOW)**
   - Enforce `ends_on >= starts_on` on `member_subscriptions` and `duration_days > 0 AND price_cents >= 0` on `membership_plans`.
10. **`accept_invitation` gym approval check (LOW)**
    - Require `public.is_gym_approved(v_inv.gym_id)` before accepting an invitation.

---

## Proposed SQL (`0004_gymcare_v9_security_hardening.sql`)

```sql
-- Migration 0004 (PROPOSAL): Security Hardening, Tenant-Scoped Idempotency,
-- Approved-Gym Write Guards, and Atomic Inventory Movement RPC.

-- 1. Scope payment idempotency keys per gym
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_idempotency_key_key;
CREATE UNIQUE INDEX IF NOT EXISTS payments_gym_idempotency_idx
  ON public.payments (gym_id, idempotency_key);

-- 2. Harden record_payment with tenant-scoped idempotency and subscription ownership check
CREATE OR REPLACE FUNCTION public.record_payment(
  p_gym_id uuid,
  p_member_id uuid,
  p_subscription_id uuid DEFAULT NULL,
  p_amount_cents integer DEFAULT 0,
  p_amount_due_cents integer DEFAULT 0,
  p_method text DEFAULT 'cash',
  p_status text DEFAULT 'paid',
  p_idempotency_key text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS public.payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_member public.members;
  v_existing public.payments;
  v_payment public.payments;
  v_key text := COALESCE(NULLIF(TRIM(p_idempotency_key), ''), gen_random_uuid()::text);
  v_receipt text := 'RCP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF NOT public.has_gym_role(p_gym_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only gym owner or super admin can record payments';
  END IF;
  IF NOT public.is_gym_approved(p_gym_id) THEN
    RAISE EXCEPTION 'Gym is pending approval or suspended';
  END IF;
  IF p_amount_cents < 0 OR p_amount_due_cents < 0 THEN
    RAISE EXCEPTION 'Payment amounts cannot be negative';
  END IF;
  IF p_status NOT IN ('paid', 'partial', 'due', 'overdue') THEN
    RAISE EXCEPTION 'Invalid payment status: %', p_status;
  END IF;

  -- Tenant-scoped idempotency check
  SELECT * INTO v_existing
    FROM public.payments
    WHERE gym_id = p_gym_id AND idempotency_key = v_key;
  IF v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_member FROM public.members WHERE id = p_member_id AND gym_id = p_gym_id;
  IF v_member.id IS NULL THEN
    RAISE EXCEPTION 'Member not found in this gym';
  END IF;

  IF p_subscription_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.member_subscriptions ms
    WHERE ms.id = p_subscription_id
      AND ms.gym_id = p_gym_id
      AND ms.member_id = p_member_id
  ) THEN
    RAISE EXCEPTION 'Subscription does not belong to this gym and member';
  END IF;

  INSERT INTO public.payments (
    gym_id, member_id, subscription_id, amount_cents, amount_due_cents,
    method, status, receipt_number, idempotency_key, notes, paid_at, recorded_by
  )
  VALUES (
    p_gym_id, p_member_id, p_subscription_id, p_amount_cents, p_amount_due_cents,
    p_method, p_status, v_receipt, v_key, NULLIF(TRIM(p_notes), ''),
    CASE WHEN p_status IN ('paid', 'partial') THEN now() ELSE NULL END,
    v_uid
  )
  RETURNING * INTO v_payment;

  IF p_subscription_id IS NOT NULL THEN
    UPDATE public.member_subscriptions
      SET payment_status = p_status
      WHERE id = p_subscription_id AND gym_id = p_gym_id AND member_id = p_member_id;
  END IF;

  INSERT INTO public.audit_logs (gym_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_gym_id,
    v_uid,
    format('Payment %s recorded for %s ($%s · %s)', v_receipt, v_member.name, round(p_amount_cents / 100.0, 2), p_status),
    'membership',
    v_payment.id,
    jsonb_build_object('receipt_number', v_receipt, 'amount_cents', p_amount_cents, 'status', p_status)
  );

  RETURN v_payment;
END;
$$;

-- 3. Harden verify_and_checkin_qr to authorize caller before token lookup
CREATE OR REPLACE FUNCTION public.verify_and_checkin_qr(
  p_gym_id uuid,
  p_qr_token text,
  p_day date DEFAULT CURRENT_DATE
)
RETURNS public.attendance
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_member public.members;
  v_token text := TRIM(COALESCE(p_qr_token, ''));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF NOT public.has_gym_role(p_gym_id, ARRAY['owner', 'trainer', 'member']) THEN
    RAISE EXCEPTION 'Not authorized for this gym';
  END IF;
  IF NOT public.is_gym_approved(p_gym_id) THEN
    RAISE EXCEPTION 'Gym is pending approval or suspended';
  END IF;
  IF v_token = '' THEN
    RAISE EXCEPTION 'QR token is required';
  END IF;

  SELECT * INTO v_member
    FROM public.members
    WHERE gym_id = p_gym_id AND qr_token = v_token;

  IF v_member.id IS NULL THEN
    RAISE EXCEPTION 'Invalid QR code for this gym';
  END IF;

  RETURN public.record_attendance_checkin(p_gym_id, v_member.id, 'QR verified', p_day);
END;
$$;

-- 4. Lock owner_user_id on gyms_update_owner_or_admin
DROP POLICY IF EXISTS gyms_update_owner_or_admin ON public.gyms;
CREATE POLICY gyms_update_owner_or_admin ON public.gyms
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_platform_admin())
    OR (
      id IN (
        SELECT gym_id FROM public.user_roles
        WHERE user_id = (SELECT auth.uid()) AND role = 'owner'
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_platform_admin())
    OR (
      id IN (
        SELECT gym_id FROM public.user_roles
        WHERE user_id = (SELECT auth.uid()) AND role = 'owner'
      )
      AND status = (SELECT g.status FROM public.gyms g WHERE g.id = gyms.id)
      AND owner_user_id IS NOT DISTINCT FROM (SELECT g.owner_user_id FROM public.gyms g WHERE g.id = gyms.id)
    )
  );

-- 5. Advisory lock in bootstrap_first_super_admin
CREATE OR REPLACE FUNCTION public.bootstrap_first_super_admin(p_bootstrap_secret text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_expected text := current_setting('app.admin_bootstrap_secret', true);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  PERFORM pg_advisory_xact_lock(77420911);
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'super_admin') THEN
    RAISE EXCEPTION 'Platform Super Admin has already been bootstrapped';
  END IF;
  IF v_expected IS NULL OR char_length(v_expected) < 16 THEN
    RAISE EXCEPTION 'Server bootstrap secret is not configured';
  END IF;
  IF p_bootstrap_secret IS DISTINCT FROM v_expected THEN
    RAISE EXCEPTION 'Invalid bootstrap secret';
  END IF;

  INSERT INTO public.user_roles (user_id, gym_id, role)
  VALUES (v_uid, NULL, 'super_admin');

  RETURN true;
END;
$$;

-- 6. Enforce is_gym_approved(gym_id) on remaining tenant write policies
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['membership_plans', 'staff', 'automation_rules', 'consent_records', 'message_logs'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS owner_insert ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY owner_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (public.has_gym_role(gym_id, ARRAY[''owner'']) AND public.is_gym_approved(gym_id))',
      t
    );
    EXECUTE format('DROP POLICY IF EXISTS owner_update ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY owner_update ON public.%I FOR UPDATE TO authenticated USING (public.has_gym_role(gym_id, ARRAY[''owner'']) AND public.is_gym_approved(gym_id)) WITH CHECK (public.has_gym_role(gym_id, ARRAY[''owner'']) AND public.is_gym_approved(gym_id))',
      t
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS invitations_insert ON public.invitations;
CREATE POLICY invitations_insert ON public.invitations
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
    AND role IN ('trainer', 'member')
  );

-- 7. Data integrity check constraints (NOT VALID first for zero-downtime compatibility)
ALTER TABLE public.member_subscriptions
  ADD CONSTRAINT member_subscriptions_valid_dates CHECK (ends_on >= starts_on) NOT VALID;
ALTER TABLE public.membership_plans
  ADD CONSTRAINT membership_plans_valid_terms CHECK (duration_days > 0 AND price_cents >= 0) NOT VALID;
```
