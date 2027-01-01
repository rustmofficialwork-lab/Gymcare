# GymCare AI Roadmap

- [x] `0000_gymcare_tenant_foundation.sql` — Tenant-scoped core schema & demo sandbox.
- [x] `0001_gymcare_auth_rls_operations.sql` — Real Supabase Auth UI, profiles, pending gym approval, append-only audit logs, hashed invitations, and member-scoped RLS.
- [x] `0002_gymcare_v5_payments_qr_notifications.sql` — Idempotent payments & printable receipts, server-side QR attendance verification, in-app notifications, automation execution logs, suspended-gym write blocks, and performance indexes.
- [x] Strict live Supabase workspace loading (no silent fallback to demo data) & multi-gym switcher for authorized users.
- [x] Pagination & CSV exports across Members, Payments, Attendance, and Activity Log.
- [x] `0003_gymcare_v8_analytics_retention_inventory.sql` — Explainable retention follow-ups, trainer assignments, inventory & movements, and analytics indexes.
- [x] GymCare AI v9 security hardening, live-mode persistence fixes, timezone-aware analytics/charts, CSV formula-injection defense, and premium dark SaaS UI upgrade.
- [ ] Apply migrations `0000`–`0003` (and proposed `0004` security hardening in `docs/DATABASE_MIGRATION_PROPOSAL.md`) and configure Supabase Auth redirect URLs in the target production Supabase project.
- [ ] Configure external payment gateways, WhatsApp/SMS/email providers, AI calling, and NFC/RFID hardware in a future phase.
