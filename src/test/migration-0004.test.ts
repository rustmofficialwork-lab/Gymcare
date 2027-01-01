import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const migDir = path.resolve(process.cwd(), "supabase/migrations");
const sql0000 = fs.readFileSync(path.join(migDir, "0000_gymcare_tenant_foundation.sql"), "utf8");
const sql0004 = fs.readFileSync(
  path.join(migDir, "0004_gymcare_v10_production_security_hardening.sql"),
  "utf8",
);
const supabaseConfig = fs.readFileSync(path.resolve(process.cwd(), "supabase/config.toml"), "utf8");

describe("Phase 1 Production Security Migrations (0000 & 0004)", () => {
  it("removes fictional gym inserts from production public.gyms while preserving demo_workspaces", () => {
    expect(sql0000).toContain(
      "INSERT INTO public.demo_workspaces(gym_id) VALUES ('apex'),('forge')",
    );
    expect(sql0000).not.toContain("INSERT INTO public.gyms");
  });

  it("uses supabase/migrations as the single canonical migration directory for GymCare-AI", () => {
    const files = fs
      .readdirSync(migDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    expect(files).toEqual([
      "0000_gymcare_tenant_foundation.sql",
      "0001_gymcare_auth_rls_operations.sql",
      "0002_gymcare_v5_payments_qr_notifications.sql",
      "0003_gymcare_v8_analytics_retention_inventory.sql",
      "0004_gymcare_v10_production_security_hardening.sql",
    ]);
    expect(supabaseConfig).toContain('project_id = "csxntwssvxdkgfmmqeyc"');
  });

  it("enforces tenant-scoped payment idempotency and subscription ownership", () => {
    expect(sql0004).toContain("DROP CONSTRAINT IF EXISTS payments_idempotency_key_key");
    expect(sql0004).toContain("ON public.payments (gym_id, idempotency_key)");
    expect(sql0004).toContain("WHERE gym_id = p_gym_id AND idempotency_key = v_key");
    expect(sql0004).toContain("Subscription does not belong to this gym and member");
  });

  it("authorizes caller and gym approval BEFORE QR token lookup and restricts members to own token", () => {
    const fnStart = sql0004.indexOf("CREATE OR REPLACE FUNCTION public.verify_and_checkin_qr");
    const fnEnd = sql0004.indexOf("REVOKE ALL ON FUNCTION public.verify_and_checkin_qr");
    const qrFn = sql0004.slice(fnStart, fnEnd);

    const authIdx = qrFn.indexOf("has_gym_role(p_gym_id");
    const approvedIdx = qrFn.indexOf("is_gym_approved(p_gym_id)");
    const memberLookupIdx = qrFn.indexOf("FROM public.members");
    expect(authIdx).toBeGreaterThan(-1);
    expect(approvedIdx).toBeGreaterThan(-1);
    expect(memberLookupIdx).toBeGreaterThan(authIdx);
    expect(memberLookupIdx).toBeGreaterThan(approvedIdx);
    expect(qrFn).toContain("AND user_id = v_uid");
  });

  it("adds composite tenant foreign keys for trainer_assignments, inventory_movements, payments, and notifications", () => {
    expect(sql0004).toContain("FOREIGN KEY (gym_id, staff_id) REFERENCES public.staff(gym_id, id)");
    expect(sql0004).toContain(
      "FOREIGN KEY (gym_id, item_id) REFERENCES public.inventory_items(gym_id, id)",
    );
    expect(sql0004).toContain(
      "FOREIGN KEY (gym_id, subscription_id) REFERENCES public.member_subscriptions(gym_id, id)",
    );
    expect(sql0004).toContain(
      "FOREIGN KEY (gym_id, member_id) REFERENCES public.members(gym_id, id)",
    );
  });

  it("provides atomic row-locked record_inventory_movement_tx RPC preventing negative stock", () => {
    expect(sql0004).toContain("CREATE OR REPLACE FUNCTION public.record_inventory_movement_tx");
    expect(sql0004).toContain("FOR UPDATE");
    expect(sql0004).toContain("resulting quantity cannot be negative");
    expect(sql0004).toContain("REVOKE ALL ON FUNCTION public.record_inventory_movement_tx");
  });

  it("prevents bootstrap race condition, protects owner_user_id, and checks gym approval on invitations & deletes", () => {
    expect(sql0004).toContain("pg_advisory_xact_lock");
    expect(sql0004).toContain("protect_gym_sensitive_columns");
    expect(sql0004).toContain("owner_user_id IS NOT DISTINCT FROM");
    expect(sql0004).toContain("IF NOT public.is_gym_approved(v_inv.gym_id)");
    expect(sql0004).toContain("SET search_path = pg_catalog, public");
  });

  it("adds composite FK for automation_runs, fixes user_roles RLS recursion, revokes trigger RPC grants, and guards attendance/notifications updates", () => {
    expect(sql0004).toContain(
      "FOREIGN KEY (gym_id, rule_id) REFERENCES public.automation_rules(gym_id, id)",
    );
    expect(sql0004).toContain(
      "REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated",
    );
    expect(sql0004).toContain(
      "REVOKE ALL ON FUNCTION public.prevent_audit_log_mutation() FROM PUBLIC, anon, authenticated",
    );
    expect(sql0004).toContain(
      "REVOKE ALL ON FUNCTION public.protect_gym_sensitive_columns() FROM PUBLIC, anon, authenticated",
    );
    expect(sql0004).toContain("CREATE POLICY roles_read_own_or_admin ON public.user_roles");
    expect(sql0004).toContain("public.has_gym_role(gym_id, ARRAY['owner'])");
    expect(sql0004).toContain("CREATE POLICY owner_update ON public.attendance");
    expect(sql0004).toContain("CREATE POLICY notifications_update_read ON public.notifications");
  });

  it("ensures all migrations 0000-0004 are transaction-safe (no CONCURRENTLY, VACUUM, or ALTER SYSTEM)", () => {
    const files = [
      "0000_gymcare_tenant_foundation.sql",
      "0001_gymcare_auth_rls_operations.sql",
      "0002_gymcare_v5_payments_qr_notifications.sql",
      "0003_gymcare_v8_analytics_retention_inventory.sql",
      "0004_gymcare_v10_production_security_hardening.sql",
    ];
    for (const file of files) {
      const content = fs.readFileSync(path.join(migDir, file), "utf8");
      expect(content).not.toMatch(/\bCONCURRENTLY\b/i);
      expect(content).not.toMatch(/\bVACUUM\b/i);
      expect(content).not.toMatch(/\bALTER\s+SYSTEM\b/i);
      expect(content).not.toMatch(/\bCREATE\s+DATABASE\b/i);
    }
  });
});
