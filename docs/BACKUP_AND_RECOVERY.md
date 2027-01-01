# GymCare AI — Backup & Data Recovery Guide

> [!IMPORTANT]
> Automated backups are **not** active until you configure them in your Supabase project or external PostgreSQL host. Never commit database credentials, `.env` files, or production SQL dumps into source control.

## 1. Supported Supabase Backup Options

| Tier | Backup Method | Recovery Point Objective (RPO) | Notes |
| --- | --- | --- | --- |
| **Supabase Free** | Manual logical exports (`pg_dump` / CSV exports) | On-demand | No automated daily backups included on Free tier. |
| **Supabase Pro** | Automated daily PostgreSQL backups (7-day retention) | ~24 hours | Managed via Supabase Dashboard → **Database → Backups**. |
| **Supabase Pro + PITR Add-on** | Point-in-Time Recovery (WAL archiving) | Seconds | Recommended for production multi-gym deployments. |

## 2. Application-Level CSV Exports (Built-In)

Gym owners and authorized staff can export tenant-scoped CSV snapshots directly from the GymCare AI UI:

- **Members** (`/members` → **Export CSV**): member directory, plans, dates, payment status, contact consent, last visit.
- **Payments** (`/memberships` → **Export CSV**): receipt numbers, paid/due amounts, methods, statuses, idempotency keys.
- **Attendance** (`/attendance` → **Export CSV**): check-in timestamps, days, and verification methods.
- **Activity / Audit Log** (`/activity` → **Export CSV**): append-only operational audit trail.

## 3. Manual Logical Backup (PostgreSQL `pg_dump`)

Run from a secure operator machine with `DATABASE_URL` exported in your shell environment (never hardcoded in scripts or `.env` committed to git):

```bash
export PGSSLMODE=require
pg_dump "$DATABASE_URL" \
  --schema=public \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="gymcare-backup-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

Store backup files in encrypted cloud storage (e.g., S3/GCS with SSE-KMS and lifecycle retention), never inside the application repository.

## 4. Recovery Procedure

1. **Provision or select a clean target database** (recommended: test recovery on a staging project before touching production).
2. **Apply schema migrations in order** from `drizzle/migrations/`:
   - `0000_gymcare_tenant_foundation.sql`
   - `0001_gymcare_auth_rls_operations.sql`
   - `0002_gymcare_v5_payments_qr_notifications.sql`
   - `0003_gymcare_v8_analytics_retention_inventory.sql`
   - *(Optional/Recommended)* Proposed `0004` security hardening from `docs/DATABASE_MIGRATION_PROPOSAL.md`
3. **Restore data**:
   - If using **Supabase Pro / PITR**: restore directly from **Database → Backups** in the Supabase Dashboard.
   - If using a **manual `pg_dump` archive**:
     ```bash
     pg_restore --dbname="$TARGET_DATABASE_URL" --data-only --disable-triggers gymcare-backup-YYYYMMDDTHHMMSSZ.dump
     ```
4. **Verify tenant integrity post-restore**:
   - Confirm `audit_logs_immutable_trigger` is enabled.
   - Confirm RLS is enabled on all `public.*` tenant tables.
   - Verify a non-admin user cannot read another gym's rows.
   - Confirm `gyms.status` values match expected `approved` / `pending` / `suspended` states.
