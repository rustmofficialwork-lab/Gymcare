-- Migration 0004: GymCare AI v10 — Production Security Hardening, Composite Tenant FKs,
-- Tenant-Scoped Payment Idempotency, Hardened QR Verification, Atomic Inventory RPC,
-- Concurrency-Safe Bootstrap, Approved-Gym Write Guards, and SECURITY DEFINER Hygiene.
-- Non-destructive additive migration built on top of 0000, 0001, 0002, and 0003.
-- NOTE: Does NOT delete any existing customer rows from public.gyms or tenant tables.

-- ============================================================================
-- 1. TENANT-SCOPED PAYMENT IDEMPOTENCY & COMPOSITE TENANT FOREIGN KEYS
-- ============================================================================
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_idempotency_key_key;
CREATE UNIQUE INDEX IF NOT EXISTS payments_gym_idempotency_idx
  ON public.payments (gym_id, idempotency_key);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'staff_gym_id_id_key' AND conrelid = 'public.staff'::regclass
  ) THEN
    ALTER TABLE public.staff ADD CONSTRAINT staff_gym_id_id_key UNIQUE (gym_id, id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'inventory_items_gym_id_id_key' AND conrelid = 'public.inventory_items'::regclass
  ) THEN
    ALTER TABLE public.inventory_items ADD CONSTRAINT inventory_items_gym_id_id_key UNIQUE (gym_id, id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'member_subscriptions_gym_id_id_key' AND conrelid = 'public.member_subscriptions'::regclass
  ) THEN
    ALTER TABLE public.member_subscriptions ADD CONSTRAINT member_subscriptions_gym_id_id_key UNIQUE (gym_id, id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'trainer_assignments_gym_staff_fkey' AND conrelid = 'public.trainer_assignments'::regclass
  ) THEN
    ALTER TABLE public.trainer_assignments
      ADD CONSTRAINT trainer_assignments_gym_staff_fkey
      FOREIGN KEY (gym_id, staff_id) REFERENCES public.staff(gym_id, id) ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'inventory_movements_gym_item_fkey' AND conrelid = 'public.inventory_movements'::regclass
  ) THEN
    ALTER TABLE public.inventory_movements
      ADD CONSTRAINT inventory_movements_gym_item_fkey
      FOREIGN KEY (gym_id, item_id) REFERENCES public.inventory_items(gym_id, id) ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payments_gym_subscription_fkey' AND conrelid = 'public.payments'::regclass
  ) THEN
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_gym_subscription_fkey
      FOREIGN KEY (gym_id, subscription_id) REFERENCES public.member_subscriptions(gym_id, id) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'notifications_gym_member_fkey' AND conrelid = 'public.notifications'::regclass
  ) THEN
    ALTER TABLE public.notifications
      ADD CONSTRAINT notifications_gym_member_fkey
      FOREIGN KEY (gym_id, member_id) REFERENCES public.members(gym_id, id) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'automation_rules_gym_id_id_key' AND conrelid = 'public.automation_rules'::regclass
  ) THEN
    ALTER TABLE public.automation_rules ADD CONSTRAINT automation_rules_gym_id_id_key UNIQUE (gym_id, id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'automation_runs_gym_rule_fkey' AND conrelid = 'public.automation_runs'::regclass
  ) THEN
    ALTER TABLE public.automation_runs
      ADD CONSTRAINT automation_runs_gym_rule_fkey
      FOREIGN KEY (gym_id, rule_id) REFERENCES public.automation_rules(gym_id, id) NOT VALID;
  END IF;
END $$;

-- ============================================================================
-- 2. HARDEN SECURITY DEFINER HELPER SEARCH PATHS & TRIGGER FUNCTION GRANTS
-- ============================================================================
ALTER FUNCTION public.is_platform_admin() SET search_path = pg_catalog, public;
ALTER FUNCTION public.has_gym_role(uuid, text[]) SET search_path = pg_catalog, public;
ALTER FUNCTION public.is_gym_approved(uuid) SET search_path = pg_catalog, public;
ALTER FUNCTION public.handle_new_user() SET search_path = pg_catalog, public;
ALTER FUNCTION public.prevent_audit_log_mutation() SET search_path = pg_catalog, public;
ALTER FUNCTION public.register_gym(text, text, text, text) SET search_path = pg_catalog, public;
ALTER FUNCTION public.approve_gym(uuid, text) SET search_path = pg_catalog, public;
ALTER FUNCTION public.record_attendance_checkin(uuid, uuid, text, date) SET search_path = pg_catalog, public;

-- Trigger functions must never be directly callable via PostgREST RPC
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_audit_log_mutation() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 3. HARDENED PAYMENT RECORDING RPC (tenant-scoped idempotency + ownership)
-- ============================================================================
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
SET search_path = pg_catalog, public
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
  IF p_method NOT IN ('cash', 'bank_transfer', 'upi', 'card_manual', 'other') THEN
    RAISE EXCEPTION 'Invalid payment method: %', p_method;
  END IF;
  IF p_status NOT IN ('paid', 'partial', 'due', 'overdue') THEN
    RAISE EXCEPTION 'Invalid payment status: %', p_status;
  END IF;

  -- Tenant-scoped idempotency lookup (never leaks payments across gyms)
  SELECT * INTO v_existing
    FROM public.payments
    WHERE gym_id = p_gym_id AND idempotency_key = v_key;
  IF v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  -- Validate member belongs to target gym
  SELECT * INTO v_member
    FROM public.members
    WHERE id = p_member_id AND gym_id = p_gym_id;
  IF v_member.id IS NULL THEN
    RAISE EXCEPTION 'Member not found in this gym';
  END IF;

  -- Validate subscription belongs to target gym AND member
  IF p_subscription_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.member_subscriptions ms
    WHERE ms.id = p_subscription_id
      AND ms.gym_id = p_gym_id
      AND ms.member_id = p_member_id
  ) THEN
    RAISE EXCEPTION 'Subscription does not belong to this gym and member';
  END IF;

  BEGIN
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
  EXCEPTION WHEN unique_violation THEN
    SELECT * INTO v_existing
      FROM public.payments
      WHERE gym_id = p_gym_id AND idempotency_key = v_key;
    IF v_existing.id IS NOT NULL THEN
      RETURN v_existing;
    END IF;
    RAISE;
  END;

  IF p_subscription_id IS NOT NULL THEN
    UPDATE public.member_subscriptions
      SET payment_status = p_status
      WHERE id = p_subscription_id
        AND gym_id = p_gym_id
        AND member_id = p_member_id;
  END IF;

  INSERT INTO public.audit_logs (gym_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_gym_id,
    v_uid,
    format('Payment %s recorded for %s (%s · %s)', v_receipt, v_member.name, round(p_amount_cents / 100.0, 2), p_status),
    'membership',
    v_payment.id,
    jsonb_build_object('receipt_number', v_receipt, 'amount_cents', p_amount_cents, 'status', p_status)
  );

  RETURN v_payment;
END;
$$;

REVOKE ALL ON FUNCTION public.record_payment(uuid, uuid, uuid, integer, integer, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_payment(uuid, uuid, uuid, integer, integer, text, text, text, text) TO authenticated;

-- ============================================================================
-- 4. HARDENED QR ATTENDANCE VERIFICATION RPC (authorizes BEFORE token lookup)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.verify_and_checkin_qr(
  p_gym_id uuid,
  p_qr_token text,
  p_day date DEFAULT CURRENT_DATE
)
RETURNS public.attendance
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_staff boolean;
  v_member public.members;
  v_token text := TRIM(COALESCE(p_qr_token, ''));
BEGIN
  IF v_uid IS NULL THEN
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

  v_is_staff := public.has_gym_role(p_gym_id, ARRAY['owner', 'trainer']);

  -- Staff can verify any member in their gym; members can ONLY verify their own QR token
  IF v_is_staff THEN
    SELECT * INTO v_member
      FROM public.members
      WHERE gym_id = p_gym_id AND qr_token = v_token;
  ELSE
    SELECT * INTO v_member
      FROM public.members
      WHERE gym_id = p_gym_id AND qr_token = v_token AND user_id = v_uid;
  END IF;

  IF v_member.id IS NULL THEN
    RAISE EXCEPTION 'Invalid QR code for this gym';
  END IF;

  RETURN public.record_attendance_checkin(p_gym_id, v_member.id, 'QR verified', p_day);
END;
$$;

REVOKE ALL ON FUNCTION public.verify_and_checkin_qr(uuid, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_and_checkin_qr(uuid, text, date) TO authenticated;

-- ============================================================================
-- 5. ATOMIC INVENTORY MOVEMENT RPC (row-locked, tenant-validated, negative-safe)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_inventory_movement_tx(
  p_gym_id uuid,
  p_item_id uuid,
  p_movement_type text,
  p_quantity_delta integer DEFAULT 0,
  p_next_maintenance_date date DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_active_day date DEFAULT CURRENT_DATE
)
RETURNS public.inventory_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_item public.inventory_items;
  v_delta integer;
  v_next_qty integer;
  v_movement public.inventory_movements;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF NOT public.has_gym_role(p_gym_id, ARRAY['owner', 'trainer']) THEN
    RAISE EXCEPTION 'Only authorized gym owners or trainers can record inventory movements';
  END IF;
  IF NOT public.is_gym_approved(p_gym_id) THEN
    RAISE EXCEPTION 'Gym is pending approval or suspended';
  END IF;
  IF p_movement_type NOT IN ('restock', 'consume', 'maintenance', 'adjustment') THEN
    RAISE EXCEPTION 'Invalid inventory movement type: %', p_movement_type;
  END IF;

  -- Lock target inventory item row and validate gym ownership
  SELECT * INTO v_item
    FROM public.inventory_items
    WHERE id = p_item_id AND gym_id = p_gym_id
    FOR UPDATE;

  IF v_item.id IS NULL THEN
    RAISE EXCEPTION 'Inventory item not found in this gym';
  END IF;

  v_delta := CASE
    WHEN p_movement_type = 'consume' THEN -abs(COALESCE(p_quantity_delta, 0))
    WHEN p_movement_type = 'restock' THEN abs(COALESCE(p_quantity_delta, 0))
    WHEN p_movement_type = 'maintenance' THEN 0
    ELSE COALESCE(p_quantity_delta, 0)
  END;

  v_next_qty := v_item.quantity + v_delta;
  IF v_next_qty < 0 THEN
    RAISE EXCEPTION 'Insufficient stock: resulting quantity cannot be negative (current: %, delta: %)', v_item.quantity, v_delta;
  END IF;

  INSERT INTO public.inventory_movements (
    gym_id, item_id, movement_type, quantity_delta, notes, recorded_by
  )
  VALUES (
    p_gym_id, p_item_id, p_movement_type, v_delta, NULLIF(TRIM(p_notes), ''), v_uid
  )
  RETURNING * INTO v_movement;

  UPDATE public.inventory_items
    SET quantity = v_next_qty,
        last_maintenance_date = CASE
          WHEN p_movement_type = 'maintenance' THEN COALESCE(p_active_day, CURRENT_DATE)
          ELSE last_maintenance_date
        END,
        next_maintenance_date = CASE
          WHEN p_movement_type = 'maintenance' AND p_next_maintenance_date IS NOT NULL THEN p_next_maintenance_date
          ELSE next_maintenance_date
        END,
        condition = CASE
          WHEN p_movement_type = 'maintenance' THEN 'good'
          ELSE condition
        END,
        updated_at = now()
    WHERE id = p_item_id AND gym_id = p_gym_id;

  INSERT INTO public.audit_logs (gym_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_gym_id,
    v_uid,
    format('Inventory %s on "%s" (%s%s)', p_movement_type, v_item.name, CASE WHEN v_delta >= 0 THEN '+' ELSE '' END, v_delta),
    'inventory',
    p_item_id,
    jsonb_build_object('movement_id', v_movement.id, 'movement_type', p_movement_type, 'delta', v_delta, 'new_quantity', v_next_qty)
  );

  RETURN v_movement;
END;
$$;

REVOKE ALL ON FUNCTION public.record_inventory_movement_tx(uuid, uuid, text, integer, date, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_inventory_movement_tx(uuid, uuid, text, integer, date, text, date) TO authenticated;

-- ============================================================================
-- 6. CONCURRENCY-SAFE FIRST SUPER-ADMIN BOOTSTRAP (advisory lock)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.bootstrap_first_super_admin(
  p_bootstrap_secret text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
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

REVOKE ALL ON FUNCTION public.bootstrap_first_super_admin(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bootstrap_first_super_admin(text) TO authenticated;

-- ============================================================================
-- 7. HARDENED INVITATION ACCEPTANCE (approved-gym check + row lock)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.accept_invitation(
  p_token_hash text
)
RETURNS public.invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_inv public.invitations;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;

  SELECT * INTO v_inv
    FROM public.invitations
    WHERE token_hash = p_token_hash
      AND accepted_at IS NULL
      AND expires_at > now()
    FOR UPDATE;

  IF v_inv.id IS NULL THEN
    RAISE EXCEPTION 'Invitation is invalid or expired';
  END IF;

  IF NOT public.is_gym_approved(v_inv.gym_id) THEN
    RAISE EXCEPTION 'Gym is pending approval or suspended';
  END IF;

  IF lower(COALESCE(v_email, '')) <> lower(v_inv.email) THEN
    RAISE EXCEPTION 'Invitation email does not match your signed-in account';
  END IF;

  INSERT INTO public.user_roles (user_id, gym_id, role)
  VALUES (v_uid, v_inv.gym_id, v_inv.role)
  ON CONFLICT (user_id, gym_id, role) DO NOTHING;

  IF v_inv.role = 'member' THEN
    UPDATE public.members
      SET user_id = v_uid
      WHERE gym_id = v_inv.gym_id
        AND lower(COALESCE(email, '')) = lower(v_inv.email)
        AND user_id IS NULL;
  ELSIF v_inv.role = 'trainer' THEN
    UPDATE public.staff
      SET user_id = v_uid
      WHERE gym_id = v_inv.gym_id
        AND lower(COALESCE(email, '')) = lower(v_inv.email)
        AND user_id IS NULL;
  END IF;

  UPDATE public.invitations
    SET accepted_at = now()
    WHERE id = v_inv.id
    RETURNING * INTO v_inv;

  INSERT INTO public.audit_logs (gym_id, actor_id, action, entity_type, entity_id)
  VALUES (v_inv.gym_id, v_uid, 'Invitation accepted as ' || v_inv.role, 'invitation', v_inv.id);

  RETURN v_inv;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_invitation(text) TO authenticated;

-- ============================================================================
-- 8. PROTECT GYM owner_user_id & status FROM OWNER REASSIGNMENT
-- ============================================================================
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

CREATE OR REPLACE FUNCTION public.protect_gym_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF (NEW.status IS DISTINCT FROM OLD.status OR NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id)
     AND auth.uid() IS NOT NULL
     AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Only Platform Super Admin can modify gym status or owner_user_id';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS gyms_protect_sensitive_columns_trigger ON public.gyms;
CREATE TRIGGER gyms_protect_sensitive_columns_trigger
  BEFORE UPDATE ON public.gyms
  FOR EACH ROW EXECUTE FUNCTION public.protect_gym_sensitive_columns();

REVOKE ALL ON FUNCTION public.protect_gym_sensitive_columns() FROM PUBLIC, anon, authenticated;

-- Fix potential PostgreSQL 42P17 infinite RLS recursion on public.user_roles
-- by replacing the self-referencing subquery from 0001 with SECURITY DEFINER has_gym_role().
DROP POLICY IF EXISTS roles_read_own_or_admin ON public.user_roles;
CREATE POLICY roles_read_own_or_admin ON public.user_roles
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_platform_admin())
    OR (gym_id IS NOT NULL AND public.has_gym_role(gym_id, ARRAY['owner']))
  );

-- ============================================================================
-- 9. ENFORCE is_gym_approved(gym_id) ON ALL REMAINING WRITE & DELETE POLICIES
-- ============================================================================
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

  FOREACH t IN ARRAY ARRAY['membership_plans', 'staff', 'automation_rules', 'member_subscriptions'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS owner_delete ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY owner_delete ON public.%I FOR DELETE TO authenticated USING (public.has_gym_role(gym_id, ARRAY[''owner'']) AND public.is_gym_approved(gym_id))',
      t
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS owner_update ON public.attendance;
CREATE POLICY owner_update ON public.attendance
  FOR UPDATE TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  )
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

DROP POLICY IF EXISTS notifications_update_read ON public.notifications;
CREATE POLICY notifications_update_read ON public.notifications
  FOR UPDATE TO authenticated
  USING (
    public.is_gym_approved(gym_id)
    AND (
      public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
      OR user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    public.is_gym_approved(gym_id)
    AND (
      public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
      OR user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS invitations_insert ON public.invitations;
CREATE POLICY invitations_insert ON public.invitations
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
    AND role IN ('trainer', 'member')
  );

DROP POLICY IF EXISTS invitations_delete ON public.invitations;
CREATE POLICY invitations_delete ON public.invitations
  FOR DELETE TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

DROP POLICY IF EXISTS automation_runs_update_owner ON public.automation_runs;
CREATE POLICY automation_runs_update_owner ON public.automation_runs
  FOR UPDATE TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  )
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

-- ============================================================================
-- 10. DATA INTEGRITY CHECK CONSTRAINTS (NOT VALID for zero-downtime safety)
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'member_subscriptions_valid_dates' AND conrelid = 'public.member_subscriptions'::regclass
  ) THEN
    ALTER TABLE public.member_subscriptions
      ADD CONSTRAINT member_subscriptions_valid_dates CHECK (ends_on >= starts_on) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'membership_plans_valid_terms' AND conrelid = 'public.membership_plans'::regclass
  ) THEN
    ALTER TABLE public.membership_plans
      ADD CONSTRAINT membership_plans_valid_terms CHECK (duration_days > 0 AND price_cents >= 0) NOT VALID;
  END IF;
END $$;

-- ============================================================================
-- 11. VALIDATE ALL NOT VALID CONSTRAINTS (non-blocking SHARE UPDATE EXCLUSIVE)
-- ============================================================================
ALTER TABLE public.trainer_assignments VALIDATE CONSTRAINT trainer_assignments_gym_staff_fkey;
ALTER TABLE public.inventory_movements VALIDATE CONSTRAINT inventory_movements_gym_item_fkey;
ALTER TABLE public.payments VALIDATE CONSTRAINT payments_gym_subscription_fkey;
ALTER TABLE public.notifications VALIDATE CONSTRAINT notifications_gym_member_fkey;
ALTER TABLE public.automation_runs VALIDATE CONSTRAINT automation_runs_gym_rule_fkey;
ALTER TABLE public.member_subscriptions VALIDATE CONSTRAINT member_subscriptions_valid_dates;
ALTER TABLE public.membership_plans VALIDATE CONSTRAINT membership_plans_valid_terms;

