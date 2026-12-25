# Supabase Backend — Phases 1–3

Implementation date: 2026-12-11. Code and isolated tests are complete; **live Supabase connection, Auth/RLS and PostgreSQL execution have not been tested**. No SQL was executed against Supabase, no SQLite records were migrated, and nothing was deployed.

Update 2026-12-12: the user installed 06; an agent read-only live probe now confirms health version 1/database ok. Direct Auth-support table reads fail with `42501`; the separate 09 grant fix is prepared but has not been executed by the agent. End-to-end login, financial writes and RLS role tests remain unverified on the live project.

## Architecture and trust boundary

`GitHub Pages → Node API → Supabase Auth + server-only PostgreSQL RPC`.

The existing HTML/CSS, payment handlers, financial cores, payment-gap calculation and PNG generator remain in use. `CRM_STORAGE_PROVIDER=supabase` selects the new adapter; `sqlite` explicitly selects the existing local provider. Supabase startup never creates a SQLite database or lock file and never falls back to SQLite on errors.

- `server/supabase-auth.js` checks the access token with `auth.getUser(token)` before decoding its verified claims. It reads `profiles.role`/`is_active` on **every request**. Existing roles remain `admin`, `manager`, `cashier`, `viewer`; legacy `staff` is denied.
- `server/supabase-runtime.js` owns two long-lived SDK clients: one public Auth client and one server-secret data client. They have different credentials and purposes; neither persists tokens. `AsyncLocalStorage` isolates each request's business state.
- `server/request-store.js` implements the old synchronous repository interface in memory **only while a request is evaluated**. It is not persistent storage or an offline fallback. The only successful Supabase write is the PostgreSQL commit RPC.
- `server/supabase-mapping.js` maps legacy application IDs to UUIDs and maps all 13 tables. Canonical amounts/relationships remain relational. Existing JSONB metadata preserves the complete source model, calculation/approval snapshots and unknown legacy fields; conflicting canonical financial values cause an error rather than guessing.
- `server/app.js` uses the same financial validation, replay and permission checks as SQLite. Before returning write success it awaits one commit RPC. That RPC stores changed rows, soft voids, audit events, auxiliary histories and idempotency result in one database transaction.
- `backend-client.js` holds access/refresh tokens **only in memory**, refreshes expiry with a single shared refresh request, reuses the same idempotency key on a retry, and clears the session on failure. Reload requires login again; this deliberately avoids cross-site cookies and browser token storage.

The server secret can bypass RLS, so it is **not** proof of user authorization. Node verifies the user's JWT first; each RPC independently checks the actor's fresh profile and registered session, and commit checks role permissions again. All RPCs deny EXECUTE to `PUBLIC`, `anon`, and `authenticated`; the private helper denies these roles too. Existing table RLS and browser write restrictions stay enabled. This is the current one-shop permission model, not tenant isolation.

## Files and module mapping

| Module | Persistence |
|---|---|
| Login, refresh, logout, users | Supabase Auth + `profiles`; server-only session registry in `app_settings` |
| Customers | `customers` (`customer_code` preserves application ID) |
| Products and price tiers | `products`, `product_prices`; historical contract snapshots unchanged |
| Contracts and calendars | `contracts`, including product/price/cost/calendar snapshots |
| Payment, discount, interest waiver, adjustments | `transactions`; approved noncash debt in `interest_records` |
| Overdue overrides | `payment_gap_overrides`, stable source/contract references |
| Payment channels | `payment_methods`; source ID map in reserved runtime settings |
| Document templates and generated snapshots | `contract_templates`, `contract_documents`; export still uses the existing local PDF/DOCX/PNG functions |
| Settings and policy histories | `app_settings`; dedicated `/api/settings` accepts nonfinancial `app.*` keys only; financial policies still use existing policy routes |
| Audit and revisions | Append-only `audit_logs`; source revision/assessment history in reserved runtime settings |

New files: `server/{supabase-auth,supabase-runtime,supabase-mapping,request-store,store-repository}.js`, `tests/supabase-backend.test.cjs`, this guide, `supabase/rpc/06_backend_adapter.sql`, `07_backend_readiness_check.sql`, `08_disable_backend_rpc.sql`.

Changed in this phase: `server.js`, `server/{app,database,policies,overdue-overrides,deployment-config}.js`, `backend-client.js`, `contract-documents.js`, `package.json`, environment examples, `tests/deployment.test.cjs`, requirements/architecture/changes and the Render guide. Earlier uncommitted deployment/schema files remain intact.

## Environment

Set these in **Node/Render**, not GitHub Pages:

```dotenv
NODE_ENV=production
CRM_STORAGE_PROVIDER=supabase
CRM_APP_ORIGIN=https://YOUR-SERVICE.onrender.com
CRM_ALLOWED_ORIGINS=https://mphbc.github.io
SUPABASE_URL=https://zbbnpcrelkdtkhkadche.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY=YOUR_SERVER_SECRET
CRM_SUPABASE_RPC_REVIEWED=false
```

Render supplies `PORT`; the server binds `0.0.0.0` in production. Use `sb_secret_...` or the legacy **service_role** JWT for the server secret, never an anon JWT. Set `CRM_SUPABASE_RPC_REVIEWED=true` only after reviewing the RPC, installing it in staging and passing the live tests below. Startup also calls the health RPC; a missing/mismatched RPC prevents startup. Do not paste secret values in chat, source files, screenshots, frontend config or Git.

Local staging: put the corresponding non-production values in ignored `.env`, then `npm ci` and `npm start`. Do not overwrite the existing SQLite `.env` without keeping its provider/settings. No data import runs automatically.

## Create the first administrator

1. Supabase Dashboard → Authentication → Users → Add user. Create an account with your email and a strong password, and ensure the email is confirmed. Supabase Auth replaces the old SQLite `admin/admin` account; login now uses email.
2. Copy the new user's UUID. In SQL Editor run the following **manually**, replacing both placeholders after checking the selected project:

```sql
-- Bootstrap one approved administrator; never expose this as a public endpoint.
INSERT INTO public.profiles(id,display_name,role,is_active,created_at)
SELECT id,'REPLACE_ADMIN_DISPLAY_NAME','admin',true,now()
FROM auth.users WHERE id='REPLACE_WITH_AUTH_USER_UUID'::uuid
ON CONFLICT(id) DO NOTHING;

SELECT p.id,p.display_name,p.role,p.is_active,
       u.email_confirmed_at IS NOT NULL AS email_confirmed
FROM public.profiles p JOIN auth.users u ON u.id=p.id
WHERE p.id='REPLACE_WITH_AUTH_USER_UUID'::uuid;
```

3. Confirm exactly one expected profile, role `admin`, active and confirmed email. `ON CONFLICT DO NOTHING` does not promote an existing profile silently; review any existing role separately.
4. Login through Node with the email/password. Additional user creation uses Supabase Auth Admin plus the protected profile RPC. Auth and public-schema updates cannot share one DB transaction: if profile creation fails, the account remains denied and the API reports `USER_PROFILE_PENDING`; reconcile it before retrying creation. New users must have their email confirmed in Supabase before login.
5. Profile changes revoke registered sessions and prevent removing the last active administrator. Password changes also use Supabase's Auth audit trail; `PASSWORD_UPDATE_PENDING` means the profile/session update succeeded but the Auth password update did not. No passwords are written to application audit JSON.

## SQL review and execution order

The existing 01–05 migrations were supplied earlier. **Do not rerun them for this phase.**

Auth read permission fix (2026-12-12): a live read-only probe confirmed health succeeds but direct server reads of `profiles` and `app_settings` fail with PostgreSQL `42501 permission denied`. Function EXECUTE privileges do not imply table SELECT privileges. After installing 06, review and manually run `supabase/rpc/09_backend_auth_read_permissions.sql`; it grants only the profile columns and session-registry key/value needed by the existing server to `service_role`. It grants no browser or financial-write permissions and does not disable RLS. Updated 07 separately checks both column grants. The agent did not execute this fix against Supabase or test a user's password.

1. Review `supabase/rpc/06_backend_adapter.sql`, then have an administrator run it in a separate staging project with the same reviewed schema. It adds six functions (five public RPCs and one private helper), not tables or fields. SQL/PLpgSQL syntax was parsed locally; no SQL was executed by the agent.
2. Run `07_backend_readiness_check.sql` manually. Expect five public functions, browser EXECUTE false, server EXECUTE true, and no unresolved ledger/snapshot checks. This is structural verification, not financial certification.
3. Test the entire live matrix below before using a real-data project. Inspect actual constraints/triggers/RLS and Storage policies separately.
4. `08_disable_backend_rpc.sql` revokes server RPC execution for shutdown without deleting financial/audit/session/idempotency history. Stop Node first. Reinstall reviewed 06 to re-enable; this is **not** a reversal of real payments. Correct actual payments through existing audited edit/void workflows.

Commit uses a transaction-wide advisory lock and expected global revision to prevent stale concurrent writes. Repeating the same actor/key/hash returns the stored result; different content under the same key is rejected. A failed commit rolls back all rows including audit/idempotency. Conflict responses require a refreshed state and review; the API does not blindly retry a new payment. Session revocation and all business commits use the same lock ordering.

Application revisions, assessments and settings use reserved JSONB keys `crm.internal/runtime`; idempotency uses `crm.request/...`; sessions use `crm.internal/session/...`. Existing restrictive RLS excludes these keys from browser reads. No new public fields are proposed.

Noncash `interest_adjustment` keeps its signed delta/source in existing `interest_delta` and metadata; its canonical cash `amount` is **0**, as required by the applied ledger constraint. The original source object remains intact for the existing financial core/display. This maps a noncash adjustment without changing the calculation or recording estimated interest as income.

## Test report

| Check | Result | Scope |
|---|---|---|
| Existing + new Node suites | PASS — 184 tests | Shared business cores, SQLite regression and fake-Supabase HTTP adapter tests |
| New Supabase adapter tests | PASS — 11 cases | Verified-user/profile/expiry checks, refresh/logout, no fallback, mapping, failures, idempotency/concurrency, confirmed interest, discount/waiver, edit/void, roles/redaction, templates/settings/documents/overrides |
| Existing real-browser tests | PASS | Cross-origin login/state/logout/CSRF without token persistence, plus payment/interest/history, responsive UI, summary PNG/download/clipboard; use disposable SQLite, **not live Supabase** |
| PostgreSQL/PLpgSQL syntax | PASS | Parser only: six function definitions; no DB execution |
| Supabase Auth login/refresh/logout | NOT TESTED live | Needs server secret, reviewed installed RPC and confirmed staging accounts |
| RLS/anonymous/disabled/two roles/direct writes | NOT TESTED live | SQL + actual JWT identities required; mocked transport is insufficient |
| PostgreSQL atomic rollback/concurrency/idempotency | NOT TESTED live | Must validate applied constraints/triggers and RPC together |
| Full historical replay/PNG against actual Supabase rows | NOT TESTED live | No automatic legacy reconciliation or data import |
| Private Supabase Storage | NOT TESTED | This phase persists document metadata/snapshots only; no bucket/public URL or binary-upload changes |
| Production deploy | NOT PERFORMED | Explicitly gated on staging verification |

Live matrix: anonymous denied; active/disabled users; admin/manager/cashier/viewer permissions; cost/metadata redaction; token expiry/refresh/revocation after restart; direct browser financial writes denied; ordinary cash; confirmed interest first; zero interest; manual interest; discount; waiver; partial/full payoff; backdated edit; fee-only edit/void; receipt-only void with retained fee; identical concurrent request; different concurrent payments; server/network failure before/after commit; same-key retry after unknown outcome; audit matches once; persisted snapshots and statement/history balances match the shared core.

## Before Render deployment

- Build command: `npm ci`. Start command: `npm start`. Node 24.14+ (major 24), health path `/api/health`.
- Review/install/test RPC in staging, create confirmed Auth admin/profile, verify all financial/RLS tests, then acknowledge the production gate. No SQLite disk is needed in Supabase mode; keep old SQLite backup offline.
- Configure Render secrets and exact GitHub Pages origin. Set `frontend-config.js` `CRM_PUBLIC_CONFIG.apiBaseUrl` to `https://YOUR-SERVICE.onrender.com` (no `/api`, path or trailing application name), then publish frontend only after backend tests pass.
- The adapter intentionally uses full business snapshots and a global commit lock to preserve the current calculation model. This is suitable for correctness-first integration; load-test realistic histories before production. It is not per-contract parallel processing. Review retention/volume for audits, request registry and runtime histories.
- Existing actual-schema rows without complete source metadata are rejected if they cannot be mapped losslessly; zero unresolved counts from 04 alone do not certify every adapter mapping. Reconcile explicitly, never infer historical costs/dates/interest approvals.

References: [Supabase server-side Auth](https://supabase.com/docs/guides/auth/server-side), [Database functions and function privileges](https://supabase.com/docs/guides/database/functions).
