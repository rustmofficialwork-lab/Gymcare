# GymCare AI — Database Setup & Migration Guide

> [!IMPORTANT]
> **Status: BLOCKED (Pending User Supabase Credentials)**  
> All 5 SQL migrations (`0000`–`0004`) have been audited and verified in `supabase/migrations/`, and are applied via Supabase CLI (`npx supabase@3.8.0 db push`).

## Step 1: Create a Separate Staging/Test Project and Production Project
- Create a **Staging/Test** Supabase project for automated E2E auth/DB verification (never run automated tests against real customer data).
- Create a **Production** Supabase project (recommended region: `ap-south-1` Mumbai for India-based gyms).

## Step 2: Apply SQL Migrations in Exact Order
Run `npx supabase@3.8.0 db push --remote=csxntwssvxdkgfmmqeyc` (dry-run first with `--dry-run`) to apply all canonical migrations in `supabase/migrations/`:

1. `supabase/migrations/0000_gymcare_tenant_foundation.sql`  
   Creates `gyms`, `user_roles`, `members`, `membership_plans`, `member_subscriptions`, `attendance`, `staff`, `automation_rules`, `consent_records`, `message_logs`, `audit_logs`, `demo_workspaces`, baseline indexes, and tenant RLS.
2. `supabase/migrations/0001_gymcare_auth_rls_operations.sql`  
   Creates `profiles`, `invitations` (SHA-256 token hashes), `gyms.status` (`pending`/`approved`/`suspended`), immutable `audit_logs` trigger, `register_gym()`, `accept_invitation()`, `bootstrap_first_super_admin()`, and strict scoped RLS policies.
3. `supabase/migrations/0002_gymcare_v5_payments_qr_notifications.sql`  
   Creates `payments` (with idempotency key constraint), `notifications`, `automation_runs`, `members.qr_token`, `verify_and_checkin_qr()`, `record_payment()`, and approved-gym write guards.
4. `supabase/migrations/0003_gymcare_v8_analytics_retention_inventory.sql`  
   Creates `retention_followups`, `trainer_assignments`, `inventory_items`, `inventory_movements` (append-only), analytics indexes (`members_gym_joined_idx`), and approved-gym RLS policies.
5. `supabase/migrations/0004_gymcare_v10_production_security_hardening.sql`  
   Applies tenant-scoped payment idempotency, QR pre-auth verification, composite tenant FKs, atomic `record_inventory_movement_tx()`, concurrency-safe bootstrap lock, `owner_user_id` protection, non-recursive `user_roles` RLS, `SECURITY DEFINER` search paths/grants, and `VALIDATE CONSTRAINT`.

## Step 3: Configure Supabase Auth URLs
In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL**: `https://gymcare-ai.vercel.app`
- **Redirect URLs**:
  - `https://gymcare-ai.vercel.app/auth`
  - `https://gymcare-ai.vercel.app/reset-password`

## Step 4: Bootstrap the First Platform Super Admin (One-Time)
1. In Supabase SQL Editor, set a temporary one-time secret:
   ```sql
   ALTER DATABASE postgres SET app.admin_bootstrap_secret = '<strong-random-secret>';
   ```
2. Sign up your admin account at `/auth` and verify your email.
3. Open `/settings` → **One-time first-admin bootstrap**, enter the secret, and submit.
4. Immediately clear the secret in SQL Editor:
   ```sql
   ALTER DATABASE postgres RESET app.admin_bootstrap_secret;
   ```

## Step 5: Verify Tenant Isolation Post-Migration
Run in SQL Editor to confirm every public table has RLS enabled:
```sql
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;
```
Every tenant table must return `rowsecurity = true`.
