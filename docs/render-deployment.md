# GitHub Pages + Render Deployment

Current Supabase implementation and complete setup/test instructions: [Supabase Backend Phases 1-3](supabase-backend.md).

The previous setup was SQLite-only with an explicit Supabase startup block. The adapter now exists, but live staging verification and separately reviewed RPC installation are still required. No production deployment has been performed.

## Render web service

- Node 24.14+ (major 24), build: `npm ci`, start: `npm start`.
- Render provides PORT; production HOST defaults to 0.0.0.0.
- Health: `/api/health`. Startup checks the Supabase RPC version and fails if missing/unavailable.
- Set CRM_STORAGE_PROVIDER=supabase, NODE_ENV=production, CRM_APP_ORIGIN to the Render HTTPS origin, CRM_ALLOWED_ORIGINS=https://mphbc.github.io.
- Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and server-only SUPABASE_SECRET_KEY in Render secret environment variables.
- Keep CRM_SUPABASE_RPC_REVIEWED=false until SQL review/staging installation and live tests pass; then set true. Acknowledgement alone is not a test.
- Use .env.production.example as the key list; never commit actual secret values.

## Frontend

Set CRM_PUBLIC_CONFIG.apiBaseUrl in frontend-config.js to the Render HTTPS origin without /api or an application path. All JSON and download requests use api-config.js. GitHub Pages never silently falls back to localhost. Exact-origin CORS supports https://mphbc.github.io, not a URL containing /installment-crm/.

Supabase mode uses email/password Auth, verified JWT bearer tokens, memory-only access/refresh tokens and existing CSRF checks. Reload requires login again. No third-party cookie settings or Local Storage fallback are needed. The old SQLite provider and opaque-cookie/bearer sessions remain explicitly available for local use; they are not used when Supabase fails.

## Pre-deployment order

1. Review/install supabase/rpc/06_backend_adapter.sql manually in staging after the existing 01-05 schema; run 07 read-only checks. Do not rerun schema migration automatically.
2. Create a confirmed Supabase Auth administrator and matching active admin profile using the guide.
3. Test actual Auth/RLS roles, cost redaction, forbidden browser writes, expiry/logout, atomic receipts/audit, duplicate/concurrent requests, edits/voids/payoff and full financial replay.
4. Verify snapshots/document metadata and separately inspect private Storage policies before adding cloud binary storage.
5. Deploy backend only after passing staging tests; verify health and login from the Pages origin before updating the published frontend URL.

The API includes original catalog, payment, policy, terms, quote, overdue, users, audit and reporting endpoints, plus POST /api/refresh, POST /api/document-templates, GET/POST /api/settings. Financial writes are server-only and atomic. Supabase backup is a business JSON export, not a SQLite file or a complete Auth/Storage disaster-recovery backup.

No persistent SQLite disk is needed for Supabase mode. Preserve the old SQLite file/backups separately; no automatic data import is enabled. RPC shutdown instructions are in 08_disable_backend_rpc.sql and the Supabase guide.
