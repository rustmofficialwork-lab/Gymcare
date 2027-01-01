-- Migration 0003: GymCare AI v8 — Explainable Retention Follow-Ups, Trainer Assignment History,
-- Inventory & Maintenance Management, Stock Movements, and Analytics Performance Indexes.
-- Additive migration built on top of 0000, 0001, and 0002.

-- ============================================================================
-- 1. RETENTION FOLLOW-UPS (staff task outcomes & campaign effectiveness)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.retention_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  member_id uuid NOT NULL,
  risk_level text NOT NULL CHECK (risk_level IN ('high', 'medium', 'low')),
  risk_reasons text[] NOT NULL DEFAULT '{}'::text[],
  suggested_action text NOT NULL,
  outcome text NOT NULL DEFAULT 'pending'
    CHECK (outcome IN ('pending', 'contacted', 'renewed', 'returned', 'no_response', 'dismissed')),
  notes text,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (gym_id, member_id) REFERENCES public.members(gym_id, id)
);

CREATE INDEX IF NOT EXISTS retention_followups_gym_idx ON public.retention_followups (gym_id, created_at DESC);
CREATE INDEX IF NOT EXISTS retention_followups_member_idx ON public.retention_followups (gym_id, member_id);

GRANT SELECT, INSERT, UPDATE ON public.retention_followups TO authenticated;
GRANT ALL ON public.retention_followups TO service_role;
ALTER TABLE public.retention_followups ENABLE ROW LEVEL SECURITY;

CREATE POLICY retention_followups_read ON public.retention_followups
  FOR SELECT TO authenticated
  USING (public.has_gym_role(gym_id, ARRAY['owner', 'trainer']));

CREATE POLICY retention_followups_insert ON public.retention_followups
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    AND public.is_gym_approved(gym_id)
  );

CREATE POLICY retention_followups_update ON public.retention_followups
  FOR UPDATE TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    AND public.is_gym_approved(gym_id)
  )
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    AND public.is_gym_approved(gym_id)
  );

-- ============================================================================
-- 2. TRAINER MEMBER ASSIGNMENT HISTORY
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.trainer_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES public.staff(id) ON DELETE CASCADE,
  member_id uuid NOT NULL,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  unassigned_at timestamptz,
  notes text,
  FOREIGN KEY (gym_id, member_id) REFERENCES public.members(gym_id, id)
);

CREATE INDEX IF NOT EXISTS trainer_assignments_gym_staff_idx
  ON public.trainer_assignments (gym_id, staff_id, unassigned_at);
CREATE INDEX IF NOT EXISTS trainer_assignments_gym_member_idx
  ON public.trainer_assignments (gym_id, member_id);

GRANT SELECT, INSERT, UPDATE ON public.trainer_assignments TO authenticated;
GRANT ALL ON public.trainer_assignments TO service_role;
ALTER TABLE public.trainer_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY trainer_assignments_read ON public.trainer_assignments
  FOR SELECT TO authenticated
  USING (public.has_gym_role(gym_id, ARRAY['owner', 'trainer']));

CREATE POLICY trainer_assignments_write ON public.trainer_assignments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

CREATE POLICY trainer_assignments_update ON public.trainer_assignments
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
-- 3. INVENTORY MANAGEMENT (separate from membership & payment logic)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Strength',
  item_type text NOT NULL DEFAULT 'equipment' CHECK (item_type IN ('equipment', 'consumable')),
  condition text NOT NULL DEFAULT 'good'
    CHECK (condition IN ('excellent', 'good', 'fair', 'needs_maintenance', 'out_of_service')),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  min_quantity integer NOT NULL DEFAULT 0 CHECK (min_quantity >= 0),
  purchase_date date,
  last_maintenance_date date,
  next_maintenance_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inventory_items_gym_idx ON public.inventory_items (gym_id, category);
CREATE INDEX IF NOT EXISTS inventory_items_maintenance_idx
  ON public.inventory_items (gym_id, next_maintenance_date)
  WHERE next_maintenance_date IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_items TO authenticated;
GRANT ALL ON public.inventory_items TO service_role;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY inventory_items_read ON public.inventory_items
  FOR SELECT TO authenticated
  USING (public.has_gym_role(gym_id, ARRAY['owner', 'trainer']));

CREATE POLICY inventory_items_insert ON public.inventory_items
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

CREATE POLICY inventory_items_update ON public.inventory_items
  FOR UPDATE TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  )
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

CREATE POLICY inventory_items_delete ON public.inventory_items
  FOR DELETE TO authenticated
  USING (
    public.has_gym_role(gym_id, ARRAY['owner'])
    AND public.is_gym_approved(gym_id)
  );

-- ============================================================================
-- 4. INVENTORY STOCK MOVEMENTS & MAINTENANCE HISTORY (append-only)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  movement_type text NOT NULL CHECK (movement_type IN ('restock', 'consume', 'maintenance', 'adjustment')),
  quantity_delta integer NOT NULL DEFAULT 0,
  notes text,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inventory_movements_gym_idx
  ON public.inventory_movements (gym_id, created_at DESC);
CREATE INDEX IF NOT EXISTS inventory_movements_item_idx
  ON public.inventory_movements (gym_id, item_id, created_at DESC);

GRANT SELECT, INSERT ON public.inventory_movements TO authenticated;
GRANT ALL ON public.inventory_movements TO service_role;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY inventory_movements_read ON public.inventory_movements
  FOR SELECT TO authenticated
  USING (public.has_gym_role(gym_id, ARRAY['owner', 'trainer']));

CREATE POLICY inventory_movements_insert ON public.inventory_movements
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_gym_role(gym_id, ARRAY['owner', 'trainer'])
    AND public.is_gym_approved(gym_id)
  );

-- ============================================================================
-- 5. ANALYTICS QUERY PERFORMANCE INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS members_gym_joined_idx ON public.members (gym_id, joined_on DESC);
CREATE INDEX IF NOT EXISTS payments_gym_paid_at_idx ON public.payments (gym_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS attendance_gym_member_day_idx
  ON public.attendance (gym_id, member_id, attendance_day DESC);
