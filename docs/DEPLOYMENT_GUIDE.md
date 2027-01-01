# GymCare AI — Deployment Guide

## 1. Prerequisites
- Supabase project (PostgreSQL + Auth)
- Node.js 22+
- Target edge/SSR host (Cloudflare Workers via Nitro, or any Nitro-compatible Node/edge runtime)

## 2. Database Setup (Supabase)
1. Take a verified backup before applying migrations to any existing database.
2. Apply migrations in order from `drizzle/migrations/`:
   - `0000_gymcare_tenant_foundation.sql`
   - `0001_gymcare_auth_rls_operations.sql`
   - `0002_gymcare_v5_payments_qr_notifications.sql`
   - `0003_gymcare_v8_analytics_retention_inventory.sql`
3. Review and apply the proposed `0004` security hardening SQL in `docs/DATABASE_MIGRATION_PROPOSAL.md` via Lovable or your Supabase migration workflow.

## 3. Supabase Auth Configuration
In **Supabase Dashboard → Authentication → URL Configuration**:
- Set **Site URL** to your production domain (e.g., `https://app.yourgymcare.com`).
- Add **Redirect URLs**:
  - `https://app.yourgymcare.com/auth`
  - `https://app.yourgymcare.com/reset-password`
- Enable **Confirm email** for production security.

## 4. First Platform Super Admin Bootstrap (One-Time)
1. Sign up and verify your primary admin account in the app.
2. In Supabase SQL Editor, set a strong temporary secret (≥ 16 chars):
   ```sql
   ALTER DATABASE postgres SET app.admin_bootstrap_secret = '<strong-random-32-char-secret>';
   ```
3. Sign in, open **Settings → One-time first-admin bootstrap**, submit the secret.
4. Immediately clear the database parameter:
   ```sql
   ALTER DATABASE postgres RESET app.admin_bootstrap_secret;
   ```

## 5. Build & Deploy
Configure environment variables in your hosting provider (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and server-only `SUPABASE_SERVICE_ROLE_KEY` if needed).

```bash
npm ci
npx tsc --noEmit
npm test
npm run build
# Deploy prebuilt Nitro bundle (e.g. Cloudflare Workers):
npx nitro deploy --prebuilt
```

## 6. Post-Deployment Verification Checklist
- Confirm `/auth` loads and signs in without console errors.
- Confirm an unapproved (`pending`) gym cannot write restricted records.
- Confirm a `member` user only sees their own profile and attendance rows.
- Confirm a `suspended` gym cannot insert members, payments, or check-ins.
- Confirm `SUPABASE_SERVICE_ROLE_KEY` does not appear anywhere in client bundles.
