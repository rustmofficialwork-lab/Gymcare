# GymCare AI (v10)

A responsive multi-tenant gym management SaaS web application (PWA-ready; not a native iOS/Android app) built with **React 19**, **TanStack Start**, **TypeScript (strict)**, **Tailwind CSS 4**, **Supabase**, **Drizzle**, and **Vitest**.

## V10 UI/UX Redesign Highlights

- **Token-Driven Dark SaaS Design System (`src/styles.css`)**: Deep charcoal surfaces (`#0B0D10` / `#13171D`), soft borders, Inter typography with tabular numerals, restrained semantic status badges, and subtle teal accents (`#2DD4BF`).
- **Grouped Sidebar Navigation & Mobile Drawer**: Organized into **Main** (Dashboard, Members, Memberships, Attendance), **Management** (Trainers, Inventory, Automations), **Insights** (Reports, Activity), and **System** (Settings) with a smooth collapsible drawer on tablet and mobile viewports (`360px`–`900px`).
- **Focused Dashboard (`/`)**: Welcome header with India-ready date & quick actions, 4 core KPI cards (Total Members, Active Memberships, Today's Attendance, Expiring Memberships), 7-day/30-day attendance bar chart, membership status & collections overview, follow-up watchlist, and recent member activity.
- **India-Ready Presentation**: INR (`₹`) currency formatting via `formatCurrency`, Indian date formatting (`en-IN` / `DD MMM YYYY`), and `Asia/Kolkata` (IST) timezone defaults in Demo Sandbox Mode while preserving stored database values.

## Key Features

- **Real-Data Dashboard (`/`)**: Total members, active memberships, today's attendance, expiring memberships, switchable 7-day and 30-day real attendance bar charts, membership status breakdown & collected revenue, follow-up watchlist, and recent activity — zero fabricated trends.
- **Members (`/members`)**: Complete live Supabase CRUD (`liveUpsertMember`, `liveSetMemberActive`), search, status filtering, pagination, safe deactivate/reactivate, notes, member profile with attendance & payment history, QR member card, and formula-injection-safe CSV export.
- **Memberships & Payments (`/memberships`)**: Live plan creation & archive/activate (`liveCreatePlan`, `liveTogglePlanActive`), renewals (`liveRenewMembership`), live payment status updates (`liveUpdateMemberPaymentStatus`), idempotent payment ledger (`Paid` / `Partial` / `Due` / `Overdue`) synced with `member_subscriptions`, printable receipts, and CSV export.
- **Attendance (`/attendance`)**: Manual staff check-in, server-verified QR workflow (`verify_and_checkin_qr`), duplicate prevention, gym-timezone timestamps, and CSV export.
- **Automations (`/automations`)**: Rule-based risk scoring (declining attendance, approaching expiry, overdue payments), staff follow-up outcome tracking (`retention_followups`), campaign effectiveness metrics, live-persisted rule templates/schedules (`liveSaveAutomationRule`), and live-persisted preview execution logs (`liveLogAutomationRun`).
- **Trainers (`/trainers`)**: Live trainer CRUD, workload overview, active member assignment list with assign & unassign history (`trainer_assignments`), and SHA-256 hashed staff/member invitations.
- **Inventory (`/inventory`)**: Equipment & consumables register (`inventory_items`), semantic condition badges, maintenance due reminders, low-stock alerts, and append-only stock/maintenance history (`inventory_movements`).
- **Reports (`/reports`)**: All 8 timezone-aware reports (Daily summary, Monthly financial, Member growth, Attendance, Renewals, Outstanding dues, Trainer activity, Inventory maintenance) with CSV export and printable summary view.
- **Activity (`/activity`)**: Searchable, paginated append-only audit trail in gym timezone with CSV export.
- **Settings (`/settings`)**: Live gym profile & validated IANA timezone management (`liveUpdateGymProfile`), pending gym registration, Platform Super Admin approval queue, one-time first-admin bootstrap, and clear integration status.

## Strict Live vs. Demo Separation

- **Authenticated Supabase Mode**: Loads live tenant-scoped data directly from Supabase (`loadLiveWorkspace`). **Never silently falls back to demo data** — if a live query fails, an explicit error and retry button are shown. Supports switching between multiple authorized gyms.
- **Demo Sandbox Mode**: Available only when signed out or explicitly exploring the fictional sandbox (`Apex Fitness` & `Forge Studio`). Clearly labelled as non-production demo mode.

## Local Setup Guide

### Prerequisites
- Node.js `>= 22.x` and `npm`
- A Supabase project (optional for Demo Sandbox mode; required for Live mode)

### Installation & Run
```bash
npm ci
cp .env.example .env
# Populate VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY
npm run dev
```

### Environment Variables Guide

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Client (browser) | Live mode | Supabase project URL (`https://<ref>.supabase.co`). |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Client (browser) | Live mode | Supabase anon / publishable key (never service-role). |
| `VITE_SUPABASE_PROJECT_ID` | Client (browser) | Optional | Supabase project reference ID. |
| `SUPABASE_URL` | Server (SSR) | Live mode | Server-side Supabase project URL. |
| `SUPABASE_PUBLISHABLE_KEY` | Server (SSR) | Live mode | Server-side publishable key for SSR requests. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only secret | Privileged ops only | **NEVER** prefix with `VITE_` or expose to the browser. |
| `DATABASE_URL` | Operator CLI only | Migrations / backups | PostgreSQL connection string for `Supabase CLI` / `psql` / `pg_dump`. |

### Verification Commands
```bash
npx tsc --noEmit  # Strict TypeScript checks
npm run lint      # ESLint + Prettier checks
npm test          # Vitest unit, routing, permission, payment, QR, and security tests
npm run build     # Production build (Vite + Nitro Cloudflare Worker into .output/)
# Note: Production build targets Cloudflare Workers via Nitro (.output/server/index.mjs);
# preview locally with `npm run dev` or `npx wrangler --cwd .output dev`.
```

## Database Migrations

Apply in order from `supabase/migrations/` using Supabase CLI (`npx supabase@3.8.0 db push --remote=csxntwssvxdkgfmmqeyc`):
1. `0000_gymcare_tenant_foundation.sql` — Multi-tenant core tables, `user_roles`, base RLS, and `demo_workspaces`.
2. `0001_gymcare_auth_rls_operations.sql` — `profiles`, `gyms.status` approval workflow, unique `super_admin` partial index, append-only `audit_logs`, member-scoped RLS, hashed `invitations`, and operational RPCs.
3. `0002_gymcare_v5_payments_qr_notifications.sql` — `members.qr_token`, `payments` table + idempotent `record_payment` RPC, `verify_and_checkin_qr` RPC, `notifications`, `automation_runs`, suspended-gym write blocks, and performance indexes.
4. `0003_gymcare_v8_analytics_retention_inventory.sql` — `retention_followups`, `trainer_assignments`, `inventory_items`, `inventory_movements`, approved-gym write guards, and analytics indexes.
5. `0004_gymcare_v10_production_security_hardening.sql` — Tenant-scoped payment idempotency, QR pre-auth check, composite tenant FKs, atomic `record_inventory_movement_tx` RPC, `owner_user_id` lock, non-recursive `user_roles` RLS, `SECURITY DEFINER` search paths/grants, and validated constraints.

## Documentation

- [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) — Production deployment, Supabase Auth redirects, and environment setup.
- [docs/BACKUP_AND_RECOVERY.md](docs/BACKUP_AND_RECOVERY.md) — Supabase backups, `pg_dump`, CSV exports, and recovery checklist.
- [docs/DATABASE_MIGRATION_PROPOSAL.md](docs/DATABASE_MIGRATION_PROPOSAL.md) — Proposed `0004` SQL security hardening migration.
- [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md) — Automated test, lint, typecheck, build, and browser verification report.

## Pending External Integrations (Not Connected)

- Online payment gateways (Stripe / Razorpay)
- WhatsApp, SMS, and outbound email delivery providers
- AI voice calling
- NFC / RFID hardware readers
- Third-party gym software sync
