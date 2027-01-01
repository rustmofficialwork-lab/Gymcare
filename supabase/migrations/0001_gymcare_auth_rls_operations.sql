-- Migration 0001: GymCare AI Auth, Profiles, Pending Gym Approval, Invitations,
-- Append-Only Audit Logs, Member-Scoped RLS, and Server-Side Operational RPCs.
-- Additive migration built on top of 0000_gymcare_tenant_foundation.sql.

-- ============================================================================
-- 1. USER PROFILES (created automatically on auth.users signup; no auto-roles)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text NOT NULL DEFAULT '',
  phone text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_read_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.is_platform_admin())
    OR EXISTS (
      SELECT 1
      FROM public.user_roles viewer
      JOIN public.user_roles target ON target.gym_id = viewer.gym_id
      WHERE viewer.user_id = (SELECT auth.uid())
        AND viewer.role IN ('owner', 'trainer')
        AND target.user_id = profiles.id
    )
  );

CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(COALESCE(NEW.email, 'User'), '@', 1))
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 2. PREVENT DUPLICATE GLOBAL SUPER ADMIN ASSIGNMENTS
--    In PostgreSQL UNIQUE(user_id, gym_id, role) treats NULL != NULL,
--    so a partial unique index is required when gym_id IS NULL.
-- ============================================================================
CREATE UNIQUE INDEX IF NOT EXISTS user_roles_unique_super_admin_idx
  ON public.user_roles (user_id)
  WHERE role = 'super_admin' AND gym_id IS NULL;

-- Ensure super_admin roles can also read all roles for admin management
DROP POLICY IF EXISTS own_roles ON public.user_roles;
CREATE POLICY roles_read_own_or_admin ON public.user_roles
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_platform_admin())
    OR (
      gym_id IS NOT NULL
      AND gym_id IN (
        SELECT ur.gym_id
        FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid()) AND ur.role = 'owner'
      )
    )
  );

-- ============================================================================
-- 3. HELPER AUTHORIZATION FUNCTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.has_gym_role(p_gym_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = (SELECT auth.uid())
      AND (
        role = 'super_admin'
        OR (gym_id = p_gym_id AND role = ANY (p_roles))
      )
  );
$$;

REVOKE EXECUTE ON FUNCTION public.has_gym_role(uuid, text[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_gym_role(uuid, text[]) TO authenticated, service_role;

-- ============================================================================
-- 4. GYM APPROVAL WORKFLOW & METADATA
--    (Defined before is_gym_approved() so LANGUAGE sql body compiles cleanly
--     on PostgreSQL 17+ with check_function_bodies = on.)
-- ============================================================================
ALTER TABLE public.gyms
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'suspended')),
  ADD COLUMN IF NOT EXISTS owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.is_gym_approved(p_gym_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.gyms WHERE id = p_gym_id AND status = 'approved'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_gym_approved(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_gym_approved(uuid) TO authenticated, service_role;

-- Mark the two fictional sample gyms as approved so existing references remain valid.
UPDATE public.gyms
  SET status = 'approved'
  WHERE id IN (
    '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000002'
  );

-- Prevent non-admins from changing gym status directly via UPDATE
DROP POLICY IF EXISTS gyms_update ON public.gyms;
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
    )
  );

-- ============================================================================
-- 5. ADDITIVE OPERATIONAL COLUMNS
-- ============================================================================
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS joined_on date NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.membership_plans
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.staff
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS schedule text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.automation_rules
  ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT 'Absence follow-up',
  ADD COLUMN IF NOT EXISTS schedule_label text NOT NULL DEFAULT 'Manual preview only',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS entity_type text,
  ADD COLUMN IF NOT EXISTS entity_id uuid,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

-- ============================================================================
-- 6. SECURE INVITATIONS FOR TRAINERS & MEMBERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('trainer', 'member')),
  token_hash text NOT NULL UNIQUE,
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS invitations_gym_idx ON public.invitations(gym_id);
CREATE INDEX IF NOT EXISTS invitations_email_idx ON public.invitations(lower(email));

GRANT SELECT, INSERT, DELETE ON public.invitations TO authenticated;
GRANT ALL ON public.invitations TO service_role;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY invitations_read ON public.invitations
  FOR SELECT TO authenticated
  USING (public.has_gym_role(gym_id, ARRAY['owner']));

CREATE POLICY invitations_insert ON public.invitations
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND role IN ('trainer', 'member')
  );

CREATE POLICY invitations_delete ON public.invitations
  FOR DELETE TO authenticated
  USING (public.has_gym_role(gym_id, ARRAY['owner']));

-- ============================================================================
-- 7. STRICTLY APPEND-ONLY AUDIT LOGS
-- ============================================================================
REVOKE UPDATE, DELETE ON public.audit_logs FROM authenticated, anon;
DROP POLICY IF EXISTS owner_update ON public.audit_logs;
DROP POLICY IF EXISTS owner_insert ON public.audit_logs;
DROP POLICY IF EXISTS tenant_read ON public.audit_logs;

CREATE POLICY audit_logs_read ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
  );

CREATE POLICY audit_logs_append_only_insert ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = (SELECT auth.uid())
    AND public.has_gym_role(gym_id, ARRAY['owner', 'trainer', 'member'])
  );

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; % operations are forbidden', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS audit_logs_immutable_trigger ON public.audit_logs;
CREATE TRIGGER audit_logs_immutable_trigger
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- ============================================================================
-- 8. TIGHTEN MEMBER-SCOPED & TRAINER-SCOPED RLS POLICIES
-- ============================================================================
-- Members: members read only their own row; trainers/owners read gym; owner writes
DROP POLICY IF EXISTS tenant_read ON public.members;
CREATE POLICY members_read_scoped ON public.members
  FOR SELECT TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    OR user_id = (SELECT auth.uid())
  );

-- Membership plans: all gym users can read active plans in their gym
DROP POLICY IF EXISTS tenant_read ON public.membership_plans;
CREATE POLICY membership_plans_read_scoped ON public.membership_plans
  FOR SELECT TO authenticated
  USING (public.has_gym_role(gym_id, ARRAY['owner', 'trainer', 'member']));

-- Member subscriptions: members read only their own
DROP POLICY IF EXISTS tenant_read ON public.member_subscriptions;
CREATE POLICY member_subscriptions_read_scoped ON public.member_subscriptions
  FOR SELECT TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    OR EXISTS (
      SELECT 1 FROM public.members m
      WHERE m.gym_id = member_subscriptions.gym_id
        AND m.id = member_subscriptions.member_id
        AND m.user_id = (SELECT auth.uid())
    )
  );

-- Attendance: members read only their own; trainers & owners can insert check-ins
DROP POLICY IF EXISTS tenant_read ON public.attendance;
CREATE POLICY attendance_read_scoped ON public.attendance
  FOR SELECT TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    OR EXISTS (
      SELECT 1 FROM public.members m
      WHERE m.gym_id = attendance.gym_id
        AND m.id = attendance.member_id
        AND m.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS owner_insert ON public.attendance;
CREATE POLICY attendance_insert_staff_or_owner ON public.attendance
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    AND public.is_gym_approved(gym_id)
  );

-- Staff: all gym users can read active staff directory
DROP POLICY IF EXISTS tenant_read ON public.staff;
CREATE POLICY staff_read_scoped ON public.staff
  FOR SELECT TO authenticated
  USING (public.has_gym_role(gym_id, ARRAY['owner', 'trainer', 'member']));

-- Consent records: members read only their own
DROP POLICY IF EXISTS tenant_read ON public.consent_records;
CREATE POLICY consent_records_read_scoped ON public.consent_records
  FOR SELECT TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    OR EXISTS (
      SELECT 1 FROM public.members m
      WHERE m.gym_id = consent_records.gym_id
        AND m.id = consent_records.member_id
        AND m.user_id = (SELECT auth.uid())
    )
  );

-- Message logs: members read only their own preview logs
DROP POLICY IF EXISTS tenant_read ON public.message_logs;
CREATE POLICY message_logs_read_scoped ON public.message_logs
  FOR SELECT TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    OR EXISTS (
      SELECT 1 FROM public.members m
      WHERE m.gym_id = message_logs.gym_id
        AND m.id = message_logs.member_id
        AND m.user_id = (SELECT auth.uid())
    )
  );

-- Owners may delete records in membership_plans, staff, automation_rules (never audit_logs)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['membership_plans', 'staff', 'automation_rules', 'member_subscriptions'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS owner_delete ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY owner_delete ON public.%I FOR DELETE TO authenticated USING (public.has_gym_role(gym_id, ARRAY[''owner'']))',
      t
    );
  END LOOP;
END $$;

-- ============================================================================
-- 9. SECURE SERVER-SIDE RPC FUNCTIONS
-- ============================================================================

-- 9a. Register a new gym (ALWAYS starts as 'pending' until super_admin approves)
CREATE OR REPLACE FUNCTION public.register_gym(
  p_name text,
  p_timezone text DEFAULT 'UTC',
  p_phone text DEFAULT NULL,
  p_address text DEFAULT NULL
)
RETURNS public.gyms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_gym public.gyms;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to register a gym';
  END IF;
  IF char_length(TRIM(COALESCE(p_name, ''))) < 2 THEN
    RAISE EXCEPTION 'Gym name must be at least 2 characters';
  END IF;

  INSERT INTO public.gyms (name, timezone, status, owner_user_id, phone, address)
  VALUES (TRIM(p_name), COALESCE(NULLIF(TRIM(p_timezone), ''), 'UTC'), 'pending', v_uid, NULLIF(TRIM(p_phone), ''), NULLIF(TRIM(p_address), ''))
  RETURNING * INTO v_gym;

  INSERT INTO public.user_roles (user_id, gym_id, role)
  VALUES (v_uid, v_gym.id, 'owner')
  ON CONFLICT (user_id, gym_id, role) DO NOTHING;

  INSERT INTO public.audit_logs (gym_id, actor_id, action, entity_type, entity_id)
  VALUES (v_gym.id, v_uid, 'Gym registered (pending approval)', 'gym', v_gym.id);

  RETURN v_gym;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.register_gym(text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.register_gym(text, text, text, text) TO authenticated;

-- 9b. Approve or suspend a gym (Platform Super Admin only)
CREATE OR REPLACE FUNCTION public.approve_gym(
  p_gym_id uuid,
  p_status text
)
RETURNS public.gyms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_gym public.gyms;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Only Platform Super Admin can update gym approval status';
  END IF;
  IF p_status NOT IN ('pending', 'approved', 'suspended') THEN
    RAISE EXCEPTION 'Invalid gym status: %', p_status;
  END IF;

  UPDATE public.gyms
    SET status = p_status, updated_at = now()
    WHERE id = p_gym_id
    RETURNING * INTO v_gym;

  IF v_gym.id IS NULL THEN
    RAISE EXCEPTION 'Gym not found';
  END IF;

  INSERT INTO public.audit_logs (gym_id, actor_id, action, entity_type, entity_id)
  VALUES (v_gym.id, v_uid, 'Gym status changed to ' || p_status, 'gym', v_gym.id);

  RETURN v_gym;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.approve_gym(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.approve_gym(uuid, text) TO authenticated;

-- 9c. One-time first Platform Super Admin bootstrap (NO hardcoded credentials)
-- Configure once in Postgres before calling:
--   ALTER DATABASE postgres SET app.admin_bootstrap_secret = '<strong-random-token>';
-- Then clear it immediately after bootstrapping:
--   ALTER DATABASE postgres RESET app.admin_bootstrap_secret;
CREATE OR REPLACE FUNCTION public.bootstrap_first_super_admin(
  p_bootstrap_secret text
)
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

REVOKE EXECUTE ON FUNCTION public.bootstrap_first_super_admin(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.bootstrap_first_super_admin(text) TO authenticated;

-- 9d. Server-side attendance check-in with eligibility & duplicate prevention
CREATE OR REPLACE FUNCTION public.record_attendance_checkin(
  p_gym_id uuid,
  p_member_id uuid,
  p_method text DEFAULT 'manual',
  p_day date DEFAULT CURRENT_DATE
)
RETURNS public.attendance
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_member public.members;
  v_record public.attendance;
  v_is_staff boolean;
  v_is_self boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF NOT public.is_gym_approved(p_gym_id) THEN
    RAISE EXCEPTION 'Gym is pending approval or suspended';
  END IF;

  SELECT * INTO v_member
    FROM public.members
    WHERE id = p_member_id AND gym_id = p_gym_id;

  IF v_member.id IS NULL THEN
    RAISE EXCEPTION 'Member not found in this gym';
  END IF;
  IF NOT v_member.is_active THEN
    RAISE EXCEPTION 'Member profile is deactivated';
  END IF;

  v_is_staff := public.has_gym_role(p_gym_id, ARRAY['owner', 'trainer']);
  v_is_self := (v_member.user_id = v_uid);
  IF NOT v_is_staff AND NOT v_is_self THEN
    RAISE EXCEPTION 'Not authorized to check in this member';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.member_subscriptions ms
    WHERE ms.gym_id = p_gym_id
      AND ms.member_id = p_member_id
      AND ms.starts_on <= p_day
      AND ms.ends_on >= p_day
  ) THEN
    RAISE EXCEPTION 'Check-in declined: no active membership covers %', p_day;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.attendance a
    WHERE a.gym_id = p_gym_id
      AND a.member_id = p_member_id
      AND a.attendance_day = p_day
  ) THEN
    RAISE EXCEPTION 'Already checked in on % (duplicate prevented)', p_day;
  END IF;

  INSERT INTO public.attendance (gym_id, member_id, attendance_day, method)
  VALUES (p_gym_id, p_member_id, p_day, COALESCE(NULLIF(TRIM(p_method), ''), 'manual'))
  RETURNING * INTO v_record;

  INSERT INTO public.audit_logs (gym_id, actor_id, action, entity_type, entity_id)
  VALUES (p_gym_id, v_uid, v_member.name || ' checked in (' || v_record.method || ')', 'attendance', v_record.id);

  RETURN v_record;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_attendance_checkin(uuid, uuid, text, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_attendance_checkin(uuid, uuid, text, date) TO authenticated;

-- 9e. Accept a trainer or member invitation safely (token hashed before storage)
CREATE OR REPLACE FUNCTION public.accept_invitation(
  p_token_hash text
)
RETURNS public.invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
      AND expires_at > now();

  IF v_inv.id IS NULL THEN
    RAISE EXCEPTION 'Invitation is invalid or expired';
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

REVOKE EXECUTE ON FUNCTION public.accept_invitation(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_invitation(text) TO authenticated;
