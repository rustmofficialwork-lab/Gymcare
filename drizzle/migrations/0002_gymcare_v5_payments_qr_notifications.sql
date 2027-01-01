-- Migration 0002: GymCare AI v5 — Payments, QR Attendance, In-App Notifications,
-- Automation Execution Logs, Suspended-Gym Enforcement & Performance Indexes.
-- Additive migration built on top of 0000 and 0001.

-- ============================================================================
-- 1. MEMBER QR IDENTIFIER (unique per gym; verified strictly server-side)
-- ============================================================================
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS qr_token text;

UPDATE public.members
  SET qr_token = 'GC-' || upper(substr(replace(id::text, '-', ''), 1, 12))
  WHERE qr_token IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS members_gym_qr_token_idx
  ON public.members (gym_id, qr_token)
  WHERE qr_token IS NOT NULL;

-- ============================================================================
-- 2. PAYMENTS TABLE (transaction-safe, idempotent, receipt-ready)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  member_id uuid NOT NULL,
  subscription_id uuid REFERENCES public.member_subscriptions(id) ON DELETE SET NULL,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  amount_due_cents integer NOT NULL DEFAULT 0 CHECK (amount_due_cents >= 0),
  currency text NOT NULL DEFAULT 'USD',
  method text NOT NULL DEFAULT 'cash' CHECK (method IN ('cash', 'bank_transfer', 'upi', 'card_manual', 'other')),
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'partial', 'due', 'overdue')),
  receipt_number text NOT NULL UNIQUE,
  idempotency_key text NOT NULL UNIQUE,
  notes text,
  paid_at timestamptz,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (gym_id, member_id) REFERENCES public.members(gym_id, id)
);

CREATE INDEX IF NOT EXISTS payments_gym_created_idx ON public.payments (gym_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payments_gym_member_idx ON public.payments (gym_id, member_id);
CREATE INDEX IF NOT EXISTS payments_gym_status_idx ON public.payments (gym_id, status);

GRANT SELECT, INSERT ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY payments_read_scoped ON public.payments
  FOR SELECT TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    OR EXISTS (
      SELECT 1 FROM public.members m
      WHERE m.gym_id = payments.gym_id
        AND m.id = payments.member_id
        AND m.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY payments_insert_owner ON public.payments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

-- ============================================================================
-- 3. IN-APP NOTIFICATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  member_id uuid,
  type text NOT NULL CHECK (type IN ('expiry', 'payment', 'absence', 'system')),
  title text NOT NULL,
  message text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_gym_unread_idx ON public.notifications (gym_id, read_at, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications (user_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY notifications_read_scoped ON public.notifications
  FOR SELECT TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    OR user_id = (SELECT auth.uid())
  );

CREATE POLICY notifications_insert_owner ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

CREATE POLICY notifications_update_read ON public.notifications
  FOR UPDATE TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    OR user_id = (SELECT auth.uid())
  )
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    OR user_id = (SELECT auth.uid())
  );

-- ============================================================================
-- 4. AUTOMATION EXECUTION LOGS (retry & failure tracking)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.automation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  rule_id uuid REFERENCES public.automation_rules(id) ON DELETE SET NULL,
  threshold_days integer,
  trigger_type text NOT NULL DEFAULT 'manual_preview' CHECK (trigger_type IN ('manual_preview', 'scheduled', 'retry')),
  status text NOT NULL DEFAULT 'preview' CHECK (status IN ('queued', 'preview', 'sent', 'failed', 'skipped')),
  target_count integer NOT NULL DEFAULT 0,
  retry_count integer NOT NULL DEFAULT 0,
  error_message text,
  executed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  executed_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS automation_runs_gym_idx ON public.automation_runs (gym_id, executed_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.automation_runs TO authenticated;
GRANT ALL ON public.automation_runs TO service_role;
ALTER TABLE public.automation_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY automation_runs_read ON public.automation_runs
  FOR SELECT TO authenticated
  USING (public.has_gym_role(gym_id, ARRAY['owner', 'trainer']));

CREATE POLICY automation_runs_insert_owner ON public.automation_runs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

CREATE POLICY automation_runs_update_owner ON public.automation_runs
  FOR UPDATE TO authenticated
  USING (public.has_gym_role(gym_id, ARRAY['owner']))
  WITH CHECK (public.has_gym_role(gym_id, ARRAY['owner']));

-- ============================================================================
-- 5. ADDITIONAL PERFORMANCE INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS attendance_gym_day_idx ON public.attendance (gym_id, attendance_day DESC);
CREATE INDEX IF NOT EXISTS subscriptions_gym_ends_idx ON public.member_subscriptions (gym_id, ends_on);
CREATE INDEX IF NOT EXISTS members_gym_active_idx ON public.members (gym_id, is_active);

-- ============================================================================
-- 6. ENFORCE SUSPENDED/PENDING GYM BLOCK ON WRITES (members & subscriptions)
-- ============================================================================
DROP POLICY IF EXISTS owner_insert ON public.members;
CREATE POLICY members_insert_approved_owner ON public.members
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

DROP POLICY IF EXISTS owner_update ON public.members;
CREATE POLICY members_update_approved_owner ON public.members
  FOR UPDATE TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  )
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

DROP POLICY IF EXISTS owner_insert ON public.member_subscriptions;
CREATE POLICY subscriptions_insert_approved_owner ON public.member_subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

DROP POLICY IF EXISTS owner_update ON public.member_subscriptions;
CREATE POLICY subscriptions_update_approved_owner ON public.member_subscriptions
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
-- 7. TRANSACTION-SAFE PAYMENT RECORDING RPC (idempotent + audit log)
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

  -- Idempotency check prevents duplicate submissions
  SELECT * INTO v_existing FROM public.payments WHERE idempotency_key = v_key;
  IF v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_member FROM public.members WHERE id = p_member_id AND gym_id = p_gym_id;
  IF v_member.id IS NULL THEN
    RAISE EXCEPTION 'Member not found in this gym';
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
      WHERE id = p_subscription_id AND gym_id = p_gym_id;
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

REVOKE EXECUTE ON FUNCTION public.record_payment(uuid, uuid, uuid, integer, integer, text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_payment(uuid, uuid, uuid, integer, integer, text, text, text, text) TO authenticated;

-- ============================================================================
-- 8. SERVER-SIDE QR ATTENDANCE VERIFICATION RPC
-- ============================================================================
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

REVOKE EXECUTE ON FUNCTION public.verify_and_checkin_qr(uuid, text, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.verify_and_checkin_qr(uuid, text, date) TO authenticated;
