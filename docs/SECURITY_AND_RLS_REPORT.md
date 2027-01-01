# GymCare AI — Security & Multi-Tenant RLS Audit Report

## 1. Multi-Tenant Architecture & Row Level Security (RLS) Audit
Audited all 4 SQL migrations (`0000`–`0003`) and all live query modules (`src/lib/live-data.ts`, `src/lib/auth.tsx`, `src/components/gymcare/workspace.tsx`):

| Table | RLS Enabled | Tenant Scoping (`gym_id`) | Write Protection | Notes |
| --- | --- | --- | --- | --- |
| `public.gyms` | Yes | `user_roles` membership or `is_platform_admin()` | Owner / Super Admin | Newly registered gyms start `pending` |
| `public.profiles` | Yes | `id = auth.uid()` or admin | Own profile only | No cross-user profile leakage |
| `public.user_roles` | Yes | `user_id = auth.uid()` or admin | Managed via SECURITY DEFINER RPCs | Unique global `super_admin` guard |
| `public.members` | Yes | `gym_id` + `has_gym_role()` | Owner + `is_gym_approved(gym_id)` | Member role sees own record only |
| `public.membership_plans` | Yes | `gym_id` | Owner + `is_gym_approved(gym_id)` | Isolated per gym |
| `public.member_subscriptions` | Yes | `gym_id` | Owner + `is_gym_approved(gym_id)` | Isolated per gym |
| `public.payments` | Yes | `gym_id` | Owner + idempotency key | Append-focused payment ledger |
| `public.attendance` | Yes | `gym_id` | Owner/Trainer + `verify_and_checkin_qr` | Duplicate same-day check-in blocked |
| `public.staff` | Yes | `gym_id` | Owner | Isolated per gym |
| `public.trainer_assignments` | Yes | `gym_id` | Owner + `is_gym_approved(gym_id)` | Assignment history preserved |
| `public.inventory_items` | Yes | `gym_id` | Owner + `is_gym_approved(gym_id)` | Separate from billing tables |
| `public.inventory_movements` | Yes | `gym_id` | `SELECT, INSERT` only (append-only) | Tamper-resistant stock history |
| `public.retention_followups` | Yes | `gym_id` | Owner/Trainer + `is_gym_approved(gym_id)` | Outcome tracking per gym |
| `public.automation_rules` & `automation_runs` | Yes | `gym_id` | Owner | Preview/log only; no external sends |
| `public.invitations` | Yes | `gym_id` | Owner | Only SHA-256 hash stored in DB |
| `public.notifications` | Yes | `gym_id` | Scoped read/mark-read | Per-gym alerts |
| `public.audit_logs` | Yes | `gym_id` | Append-only (`INSERT` only, immutable trigger) | Updates & deletes blocked by trigger |

## 2. Production Hardening Fixes Applied in This Release
1. **Eliminated Live-Mode Demo Fallback Leakage**:
   - Updated `getPlans(state, gym, isLive)` and `getTrainers(state, gym, isLive)` in `src/lib/gymcare.ts` so empty live PostgreSQL tables return `[]` instead of silently injecting fictional demo plans/trainers.
   - Updated `AuthProvider` (`src/lib/auth.tsx`) to default `demoMode` to `!configured` when Supabase env vars are present.
   - Added explicit `auth.loading`, unauthenticated production prompt, and signed-in-no-gym onboarding screens in `WorkspaceShell` so newly registered live accounts NEVER fall back to `Apex Fitness` demo data.
2. **Server Secret Isolation Verified**:
   - `SUPABASE_SERVICE_ROLE_KEY` is referenced **only** in `src/integrations/supabase/client.server.ts`, which has **zero** client-side imports.
   - Service Worker (`public/sw.js`) explicitly bypasses caching for `/rest/`, `/auth/`, `/storage/`, `/functions/`, `/_serverFn`, and all cross-origin requests so authenticated tenant data is never cached in SW storage.

## 3. Verification Status
- **Static & Unit Security Tests (`src/test/gymcare.test.ts`, `src/test/analytics.test.ts`)**: **PASS** (62/62 tests including tenant isolation, CSV formula-injection protection, SHA-256 invite hashing, idempotent payments, and SQL RLS migration assertions).
- **Live Cross-Tenant PostgreSQL Penetration Test**: **BLOCKED** — requires live staging Supabase credentials (`VITE_SUPABASE_URL` & `VITE_SUPABASE_PUBLISHABLE_KEY`). Do not treat live database security as end-to-end verified until cross-tenant tests are executed against your real Supabase project.
