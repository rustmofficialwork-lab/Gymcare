# GymCare AI — Production Supabase Integration (Phase 1 Audit & Migration Plan)

**Repository:** `https://github.com/rustmofficialwork-lab/Gymcare.git` (`main`)  
**Target Supabase Project:** `GymCare-AI` (Project Ref: `csxntwssvxdkgfmmqeyc`)  
**Status:** **STOPPED AT PHASE 3 GATE — NO DATABASE MIGRATIONS HAVE BEEN APPLIED YET**

---

## 1. Full Audit Findings (Migrations `0000`–`0003` + `DATABASE_MIGRATION_PROPOSAL.md` + `live-data.ts`)

| # | Severity | Issue Identified | Location | Resolution in Phase 1 |
| --- | --- | --- | --- | --- |
| 1 | **HIGH** | Fictional sample gyms (`00000000-...-0001`, `...-0002`) inserted directly into production `public.gyms` | `0000` line 30 | Removed fictional `public.gyms` inserts from `0000` while preserving `public.demo_workspaces` (`apex`, `forge`). No existing customer rows are deleted. |
| 2 | **HIGH** | Cross-tenant payment idempotency leak: `payments.idempotency_key` had a global `UNIQUE` constraint and `record_payment` queried `WHERE idempotency_key = v_key` without `gym_id = p_gym_id` | `0002` lines 33, 249 | Replaced with `UNIQUE INDEX payments_gym_idempotency_idx (gym_id, idempotency_key)`, scoped lookup to `(gym_id, idempotency_key)`, added concurrent `unique_violation` handling in `0004`. |
| 3 | **HIGH** | `record_payment` did not verify `p_subscription_id` belongs to `(p_gym_id, p_member_id)` and did not validate `p_method` | `0002` lines 244–275 | Added ownership check against `member_subscriptions(id, gym_id, member_id)` and `p_method` allowlist check in `0004`. |
| 4 | **HIGH** | QR token probing risk: `verify_and_checkin_qr` queried `members` before checking `auth.uid()`, `has_gym_role()`, or `is_gym_approved()`, AND allowed `member` role callers to probe other members' QR tokens in the same gym | `0002` lines 315–323 | Authorized caller & gym approval **before** querying `members`, and restricted `member` role callers to `AND user_id = v_uid` in `0004`. |
| 5 | **HIGH** | Missing composite tenant foreign keys (claimed in `DATABASE_MIGRATION_PROPOSAL.md` #7 but **omitted from its SQL**): `trainer_assignments(staff_id)`, `inventory_movements(item_id)`, `payments(subscription_id)`, `notifications(member_id)` could reference another gym's records | `0002`, `0003` | Added `UNIQUE (gym_id, id)` on `staff`, `inventory_items`, `member_subscriptions` and `NOT VALID` composite FKs on `trainer_assignments`, `inventory_movements`, `payments`, and `notifications` in `0004`. |
| 6 | **MEDIUM** | Non-atomic inventory movements + trainer RLS mismatch (claimed in `DATABASE_MIGRATION_PROPOSAL.md` #8 but **omitted from its SQL**): `liveRecordInventoryMovement` executed two separate client writes where trainers could insert movements but not update `inventory_items` | `0003` + `live-data.ts` | Implemented row-locked `SECURITY DEFINER` RPC `record_inventory_movement_tx(...)` in `0004` (rejects negative stock, updates item + inserts movement + logs audit atomically) and wired `liveRecordInventoryMovement` + `types.ts` to call it. |
| 7 | **MEDIUM** | Concurrency race in `bootstrap_first_super_admin` | `0001` line 489 | Added `pg_advisory_xact_lock(77420911)` before checking existing `super_admin` rows in `0004`. |
| 8 | **MEDIUM** | `accept_invitation` did not check `is_gym_approved(v_inv.gym_id)` (claimed in proposal #10 but **omitted from its SQL**) and did not lock the invitation row (`FOR UPDATE`) | `0001` lines 605–618 | Added `FOR UPDATE` row lock + `is_gym_approved(v_inv.gym_id)` guard in `0004`. |
| 9 | **MEDIUM** | Gym owner could overwrite `gyms.owner_user_id` via `UPDATE` | `0001` lines 169–178 | Locked `owner_user_id` in `gyms_update_owner_or_admin` `WITH CHECK` AND added defensive `BEFORE UPDATE` trigger `protect_gym_sensitive_columns()` in `0004`. |
| 10 | **MEDIUM** | Missing `is_gym_approved(gym_id)` on write/delete policies for `membership_plans`, `staff`, `automation_rules`, `consent_records`, `message_logs`, `invitations` (insert/delete), `member_subscriptions` (delete), `automation_runs` (update) | `0000`, `0001`, `0002` | Enforced `AND public.is_gym_approved(gym_id)` across all remaining INSERT/UPDATE/DELETE policies in `0004`. |
| 11 | **LOW/MED** | `SECURITY DEFINER` functions used `SET search_path = public` instead of `pg_catalog, public`; `prevent_audit_log_mutation()` lacked explicit `search_path` | `0000`–`0002` | Hardened `SET search_path = pg_catalog, public` and `REVOKE ALL FROM PUBLIC, anon` across all functions in `0004`. |
| 12 | **LOW** | Missing date/term CHECK constraints on `member_subscriptions` and `membership_plans` | `0000` | Added `ends_on >= starts_on` and `duration_days > 0 AND price_cents >= 0` (`NOT VALID`) in `0004`. |

---

## 2. Migration Execution Order (Pending Explicit Approval)

When approved, migrations will be verified against existing tables in `csxntwssvxdkgfmmqeyc` and applied strictly in order without dropping or truncating data:

1. `drizzle/migrations/0000_gymcare_tenant_foundation.sql` *(only if base tables are not yet created)*
2. `drizzle/migrations/0001_gymcare_auth_rls_operations.sql` *(only if not yet applied)*
3. `drizzle/migrations/0002_gymcare_v5_payments_qr_notifications.sql` *(only if not yet applied)*
4. `drizzle/migrations/0003_gymcare_v8_analytics_retention_inventory.sql` *(only if not yet applied)*
5. `drizzle/migrations/0004_gymcare_v10_production_security_hardening.sql` *(idempotent hardening migration — safe to apply on top of 0000–0003)*

*(Optional operator-only cleanup if fictional seed gyms `00000000-0000-0000-0000-000000000001`/`0002` already exist in `csxntwssvxdkgfmmqeyc` with zero real customer data — will ONLY be run if inspected and explicitly approved.)*

---

## 3. Required Credentials & Environment Variables (For Phase 2 Deployment)

To proceed with live database inspection, backup verification, migration execution, and Vercel wiring for `csxntwssvxdkgfmmqeyc`, the following credentials are required (supplied securely via environment/secret prompts — never committed to Git):

| Variable | Scope | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend (Vercel + local test) | `https://csxntwssvxdkgfmmqeyc.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend (Vercel + local test) | Public anon / publishable key for `csxntwssvxdkgfmmqeyc` |
| `SUPABASE_URL` | SSR Server (Vercel) | `https://csxntwssvxdkgfmmqeyc.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | SSR Server (Vercel) | Public publishable key for SSR |
| `DATABASE_URL` | Operator CLI only (never Vercel frontend) | Direct Postgres URI (`sslmode=require`) to inspect schema, take pre-migration `pg_dump` backup, and apply migrations |

---

## 4. Verification & Rollback Plan

### Pre-Migration Safety Gate
1. Confirm target host matches `csxntwssvxdkgfmmqeyc`.
2. Inspect existing tables (`pg_tables`), row counts, and migration history.
3. Take a verified `pg_dump --format=custom` backup (or confirm Supabase Pro PITR recovery point) **before** executing any DDL.

### Post-Migration Verification
1. Verify all `public.*` tables have `rowsecurity = true`.
2. Verify all 4 composite FKs + 2 CHECK constraints (`VALIDATE CONSTRAINT` after confirming zero orphan rows).
3. Test with two isolated test gym accounts (Gym A vs Gym B):
   - Cross-tenant read/write blocked on all tables.
   - Payment idempotency scoped per gym; cross-gym subscription rejected.
   - QR check-in rejects unauthorized callers & cross-member probing.
   - Atomic inventory movement rejects negative stock and succeeds for approved trainers/owners.

### Rollback Plan
- Because `0004` is purely additive (functions via `CREATE OR REPLACE`, constraints via `ADD CONSTRAINT ... NOT VALID`, policies replaced atomically), rollback consists of restoring the pre-migration `pg_dump` snapshot or reverting individual policies/functions from `0001`–`0003` without data loss.
