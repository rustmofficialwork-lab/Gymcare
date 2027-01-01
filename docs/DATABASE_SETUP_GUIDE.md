# GymCare AI — Database Setup & Migration Guide

> [!IMPORTANT]
> **Status: BLOCKED (Pending User Supabase Credentials)**  
> No `DATABASE_URL` or Supabase credentials are configured in this workspace or on Vercel. All 4 SQL migrations have been audited and verified in `drizzle/migrations/`, and are ready to apply to your Supabase PostgreSQL project using the steps below.

## Step 1: Create a Separate Staging/Test Project and Production Project
- Create a **Staging/Test** Supabase project for automated E2E auth/DB verification (never run automated tests against real customer data).
- Create a **Production** Supabase project (recommended region: `ap-south-1` Mumbai for India-based gyms).

## Step 2: Apply SQL Migrations in Exact Order
Run each migration in **Supabase Dashboard → SQL Editor** or via `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <file>`:

1. `drizzle/migrations/0000_gymcare_tenant_foundation.sql`  
   Creates `gyms`, `user_roles`, `members`, `membership_plans`, `member_subscriptions`, `attendance`, `staff`, `automation_rules`, `consent_records`, `message_logs`, `audit_logs`, `demo_workspaces`, baseline indexes, and tenant RLS.
2. `drizzle/migrations/0001_gymcare_auth_rls_operations.sql`  
   Creates `profiles`, `invitations` (SHA-256 token hashes), `gyms.status` (`pending`/`approved`/`suspended`), immutable `audit_logs` trigger, `register_gym()`, `accept_invitation()`, `bootstrap_first_super_admin()`, and strict scoped RLS policies.
3. `drizzle/migrations/0002_gymcare_v5_payments_qr_notifications.sql`  
   Creates `payments` (with idempotency key constraint), `notifications`, `automation_runs`, `members.qr_token`, `verify_and_checkin_qr()`, `record_payment_idempotent()`, and approved-gym write guards.
4. `drizzle/migrations/0003_gymcare_v8_analytics_retention_inventory.sql`  
   Creates `retention_followups`, `trainer_assignments`, `inventory_items`, `inventory_movements` (append-only), analytics indexes (`members_gym_joined_idx`), and approved-gym RLS policies.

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
