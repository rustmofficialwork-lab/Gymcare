# GymCare AI — Cloudflare Pages / Workers Compatibility Evaluation

> [!NOTE]
> **Status: Evaluated & Compatible at Build Level — NOT Migrated**  
> Production remains on Vercel (`https://gymcare-ai.vercel.app/`) per instructions. No live Cloudflare deployment was executed.

## 1. Architecture & Dry-Run Build Verification
- **Current Stack**: TanStack Start (`@tanstack/react-start`) + Vite 8 + `@lovable.dev/vite-tanstack-config` + Nitro (`3.0.260603-beta`).
- **Dry-Run Test Executed**: `npm run build` (without `VERCEL=1`).
- **Result**: **PASS** (built in `1.19s`).
- **Generated Artifacts**:
  - `.output/server/index.mjs` (16.06 kB Worker entrypoint, ESM)
  - `.output/server/wrangler.json` (auto-generated Wrangler config)
  - `.output/public/_headers` (static asset cache headers)
  - `.wrangler/deploy/config.json`

## 2. Key Compatibility Findings

| Criterion | Status | Notes |
| --- | --- | --- |
| **TanStack Start + Nitro Worker Bundle** | **Compatible** | Nitro defaults to Cloudflare Workers target via `@lovable.dev/vite-tanstack-config` and bundles cleanly with `unenv` polyfills. |
| **Supabase JS Client (`fetch`-based)** | **Compatible** | `@supabase/supabase-js` uses standard Web `fetch` and works in Cloudflare Workers runtime without Node `net`/`tls` sockets. |
| **Node-only Dependencies (`postgres`, `drizzle-kit`)** | **CLI-only (Safe)** | `postgres` and `drizzle-kit` are in `devDependencies` and not imported by runtime SSR routes. |
| **Environment Variable Binding** | **Requires Attention** | `src/integrations/supabase/client.ts` reads `process.env["SUPABASE_URL"]` during SSR; on Cloudflare Workers, enable `nodejs_compat` compatibility flag in Wrangler (which Nitro sets) and bind `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` via `wrangler secret put` or Dashboard Variables. |
| **Cloudflare Pages vs. Workers** | **Prefer Workers (Static Assets)** | Cloudflare recommends **Workers with Static Assets** (`wrangler deploy` using `.output/server/wrangler.json`) rather than legacy Cloudflare Pages Functions for Nitro v3 apps. |

## 3. Recommendation
Do not migrate until live Supabase credentials are configured and verified in a staging environment. When ready to evaluate Cloudflare Workers in staging, deploy via `npx nitro deploy --prebuilt` or `npx wrangler deploy` against a staging Worker with staging Supabase secrets.
