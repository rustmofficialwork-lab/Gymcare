# GymCare AI — Environment Variable Guide

> [!CAUTION]
> **NEVER** commit `.env`, `.env.local`, or `.env.production` to Git.  
> **NEVER** prefix `SUPABASE_SERVICE_ROLE_KEY` or `DATABASE_URL` with `VITE_` — any `VITE_*` variable is bundled into browser JavaScript and visible to end users.

## Required & Optional Variables

| Variable | Scope | Exposed to Browser? | Required for Live Mode? | Purpose |
| --- | --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Client (Vite build-time) | Yes (Public) | **Yes** | Your Supabase project URL (`https://<project-ref>.supabase.co`). |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Client (Vite build-time) | Yes (Public) | **Yes** | Supabase `anon` / publishable key. Safe for browser only when RLS is enabled on all tables. |
| `VITE_SUPABASE_PROJECT_ID` | Client (Vite build-time) | Yes (Public) | Optional | Supabase project reference ID. |
| `SUPABASE_URL` | Server (SSR / Nitro runtime) | **No** | **Yes** | Server-side Supabase URL used by TanStack Start SSR (`src/integrations/supabase/client.ts`). |
| `SUPABASE_PUBLISHABLE_KEY` | Server (SSR / Nitro runtime) | **No** | **Yes** | Server-side publishable key for SSR requests. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server Admin Only (`client.server.ts`) | **NEVER** | Admin/Cron only | Bypasses RLS. Only used if privileged server routes are explicitly invoked. Verified zero imports in client bundle. |
| `DATABASE_URL` | Operator CLI Only | **NEVER** | Migrations & Backups | Direct PostgreSQL connection string (`postgresql://postgres:...@db.<ref>.supabase.co:5432/postgres?sslmode=require`) used only by `psql` / `pg_dump` / `Supabase CLI`. |

## Configuring on Vercel (`gymcare-ai`)

1. Open **Vercel Dashboard → Project (`gymcare-ai`) → Settings → Environment Variables**.
2. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY` for **Production** and **Preview**.
3. Do **not** add `DATABASE_URL` to Vercel unless a server-side migration job needs it.
4. Trigger a fresh deployment (`vercel deploy --prod`) because `VITE_*` variables are inlined at build time.

## Current Environment Status

- **Local VM**: Not configured (`BLOCKED` — using Demo Sandbox Mode for local testing).
- **Vercel (`rustm/gymcare-ai`)**: Verified via `vercel env ls` — currently **0 environment variables configured**. Live Supabase auth & persistence will activate automatically once you add the 4 variables above and redeploy.
