# GitHub Pages + Render Deployment

Current Supabase implementation and complete setup/test instructions: [Supabase Backend Phases 1-3](supabase-backend.md).

The previous setup was SQLite-only with an explicit Supabase startup block. The adapter now exists, but live staging verification and separately reviewed RPC installation are still required. No production deployment has been performed.

## Render web service

- Repository: `MphBc/installment-crm`. The Supabase implementation is on `feat/supabase-auth-password-recovery` (base commit `f196857`); remote `main` at `64c16af` is SQLite-only (verified 2026-12-23). Confirm the deployed commit in Render Events. Root Directory is empty when the repository root contains package.json and server.js.
- If startup asks for `init-admin`, inspect branch/commit and CRM_STORAGE_PROVIDER first. Do not create a SQLite admin for Supabase. Startup now validates hosting/provider settings before touching the SQLite directory. Render requires NODE_ENV=production; missing/invalid providers fail closed.
- Use `npm ci` / `npm start`; leave Pre-Deploy Command empty (no init-admin or migration). Keep automatic production deploys disabled during review/testing.

- Node 24.14+ (major 24), build: `npm ci`, start: `npm start`.
- Render provides PORT; production HOST defaults to 0.0.0.0.
- Health: `/api/health`. Startup checks the Supabase RPC version and fails if missing/unavailable.
- Set CRM_STORAGE_PROVIDER=supabase, NODE_ENV=production, CRM_APP_ORIGIN to the Render HTTPS origin, CRM_ALLOWED_ORIGINS=https://mphbc.github.io.
- Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and server-only SUPABASE_SECRET_KEY in Render secret environment variables.
- Keep CRM_SUPABASE_RPC_REVIEWED=false until SQL review/staging installation and live tests pass; then set true. Acknowledgement alone is not a test.
- Use .env.production.example as the key list; never commit actual secret values.

### Environment checklist

| Variable | Render value |
| --- | --- |
| NODE_ENV | production |
| HOST | 0.0.0.0 |
| PORT | Supplied by Render |
| CRM_STORAGE_PROVIDER | supabase |
| CRM_APP_ORIGIN | Actual https://SERVICE.onrender.com origin; can instead use Render's RENDER_EXTERNAL_URL |
| CRM_ALLOWED_ORIGINS | https://mphbc.github.io (origin only, no application path) |
| SUPABASE_URL | Existing Supabase HTTPS project URL |
| SUPABASE_PUBLISHABLE_KEY | Existing sb_publishable_ key |
| SUPABASE_SECRET_KEY | Server-only secret or legacy service_role key; enter only in Render secrets |
| CRM_SUPABASE_RPC_REVIEWED | true only after SQL review/staging verification; false intentionally blocks production startup |
| CRM_PASSWORD_REDIRECT_URL | https://mphbc.github.io/installment-crm/set-password.html |
| CRM_AUTH_MIN_PASSWORD_LENGTH | 8 |

Do not configure CRM_ADMIN_USERNAME/CRM_ADMIN_PASSWORD for Supabase mode. Existing Auth users and active profiles remain authoritative. Do not copy CRM_DATA_DIR/CRM_SQLITE_PERSISTENT_CONFIRMED from legacy SQLite production settings. NEXT_PUBLIC_ aliases do not configure this Node backend.

`tests/startup.test.cjs` starts real child processes in production mode, rejects missing environment/provider/review settings, blocks any SQLite import, checks an actual HTTP health response and CORS, and simulates only Supabase transport. Verify deployed /api/health independently: expect HTTP 200, storageProvider=supabase, database=ok, authProvider=supabase and rpcVersion=1. Local simulated tests do not establish live Render connectivity.

## Frontend

Configured GitHub Pages API origin: `https://future-ak-one.onrender.com`. Other hosts keep same-origin requests, including local development. Read-only live checks on 2026-12-23 returned HTTP 502 for /api/health and the Pages-origin login preflight; backend readiness and CORS remain unverified. Check Render Events/Logs and the environment/branch checklist above before publishing this frontend configuration.

Set CRM_PUBLIC_CONFIG.apiBaseUrl in frontend-config.js to the Render HTTPS origin without /api or an application path. All JSON and download requests use api-config.js. GitHub Pages never silently falls back to localhost. Exact-origin CORS supports https://mphbc.github.io, not a URL containing /installment-crm/.

Supabase mode uses email/password Auth and verified JWTs/CSRF. On same-origin Local/Render the refresh credential persists in an HttpOnly Strict cookie; the access token stays in memory. Requires manual review/staging installation of SQL 11 for seven-day/24-hour policy enforcement. GitHub Pages cross-origin mode remains memory-only; do not weaken cookies to support it. No third-party cookie or Local Storage fallback is used. The explicit legacy SQLite provider remains separate. See [session guide](session-management.md).

## Pre-deployment order

1. Review/install supabase/rpc/06_backend_adapter.sql manually in staging after the existing 01-05 schema; run 07 read-only checks. Do not rerun schema migration automatically.
2. Create a confirmed Supabase Auth administrator and matching active admin profile using the guide.
3. Test actual Auth/RLS roles, cost redaction, forbidden browser writes, expiry/logout, atomic receipts/audit, duplicate/concurrent requests, edits/voids/payoff and full financial replay.
4. Verify snapshots/document metadata and separately inspect private Storage policies before adding cloud binary storage.
5. Deploy backend only after passing staging tests; verify health and login from the Pages origin before updating the published frontend URL.

The API includes original catalog, payment, policy, terms, quote, overdue, users, audit and reporting endpoints, plus POST /api/refresh, POST /api/document-templates, GET/POST /api/settings. Financial writes are server-only and atomic. Supabase backup is a business JSON export, not a SQLite file or a complete Auth/Storage disaster-recovery backup.

No persistent SQLite disk is needed for Supabase mode. Preserve the old SQLite file/backups separately; no automatic data import is enabled. RPC shutdown instructions are in 08_disable_backend_rpc.sql and the Supabase guide.
