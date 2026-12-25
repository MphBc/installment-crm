# Login and persistent Supabase sessions

Implemented 2026-12-25. No production deployment or live SQL execution was performed.

## Root cause

Normal Supabase tokens were held only in crmBackend memory. Refresh/F5/new tabs had no refresh credential, and /api/session could restore only SQLite cookies or an existing bearer token. Startup displayed Login before checking the session; refresh errors always cleared authentication, including temporary network failures. The old CRM registry used the JWT expiry and did not retain absolute age or activity timestamps. No Login-success toast exists in the inspected source; the new Login path also emits none.

## Current flow

- Local and Render use the same frontend/API origin. Login retains access JWT/CSRF only in memory and puts the rotating Supabase refresh credential in a host-only HttpOnly cookie named crm_refresh, Path=/api, SameSite=Strict, Max-Age=604800. HTTPS adds Secure; Local HTTP does not. Passwords/refresh credentials are never persisted in JavaScript storage. No new secret environment variable is required.
- Cookie restore calls GET /api/session through the existing Supabase Auth refresh method and verifies the actual user, active profile, role, password readiness and CRM registry before hydrating the application. Startup shows a checking/retry panel rather than Login until verification finishes. Existing Invite/Recovery SDK clients stay memory-only and separate.
- Automatic refresh runs before access expiry; a normal API 401 retries refresh once. 401/disabled/setup-required responses clear the UI session. Network/429/5xx errors retain credentials and offer retry. Concurrent refreshes share a per-process in-flight refresh call; Supabase still owns refresh-token rotation. Cookie updates are not cached (existing no-store JSON responses).
- Successful Login opens Dashboard, with a loading/duplicate-submit guard. F5 restores an allowlisted main page from sessionStorage (page ID only; no tokens/business data). Detail pages map to their parent list. Logout revokes the CRM registry and Supabase session and clears the cookie; valid old access JWTs are rejected by the registry immediately.
- Cross-origin GitHub Pages retains the existing memory-bearer path; persistent cookie restore is supported on the requested same-origin Local and Render deployments. Do not weaken SameSite or enable third-party cookies to make Pages persistence work.

## Required database function review

Review [11_session_policy.sql](../supabase/rpc/11_session_policy.sql), then run it manually in staging after the existing 06/09/10 functions. It replaces only crm_backend_session, using the existing app_settings JSON registry. No tables/columns, RLS or permissions are expanded; only service_role may execute it. Do not rerun the earlier migration pack.

- Absolute lifetime: seven days from immutable started_at; refresh/register cannot reset the timestamp of the same Auth session ID.
- Inactivity: 24 hours since last authorized CRM request. Token refresh alone does not count as activity. Touch/check/refresh reject expired or revoked sessions atomically under the existing advisory lock. expires_at is bounded by both deadlines and consumed by the existing RPC/RLS actor guards. Supabase JWT expiration is unchanged.
- Existing registries without policy_version=2/timestamps require a fresh Login; no invented backfill. Backend fails closed with SESSION_POLICY_REQUIRED if an old registration function returns no version acknowledgement. JavaScript also validates registry deadlines before accepting bearer requests. Small future timestamp skew is tolerated in the Node check; the database clock still enforces the actual deadlines.
- The SQL includes read-only privilege checks and rollback guidance. Rollback removes the new timeout guarantee: pause app access, restore only the original session function from 06 and deploy matching old backend code. Do not drop registry/business data or rerun SQL 06 in full.

## Environment / rollout

Keep CRM_STORAGE_PROVIDER=supabase, existing Supabase server credentials, and existing RPC-review gate. Local CRM_APP_ORIGIN must match http://127.0.0.1:3000; production must match https://future-ak-one.onrender.com with NODE_ENV=production. Do not mix localhost and 127.0.0.1 cookies. No Domain cookie and no JWT-expiry change is needed. Password redirect configuration remains independent and unchanged.

Review SQL 11, install manually in staging, then restart the matching Node backend and load the matching frontend. Test with a dedicated account before production. SQL permission postchecks alone do not establish timeout/rotation correctness. No Supabase Dashboard configuration was modified by the agent.

## Verification

Automated tests separate real local HTTP/Edge behavior from simulated Supabase Auth/RPC. tests/session-browser.cjs covers password toggle/value, duplicate Login, absence of a success toast, F5/current page, another tab, full browser-process restart, transient refresh/startup failures, retry, logout and disabled users. On Windows the browser persistence test may require normal OS cookie encryption access; its successful run used an approved unsandboxed test process with a temporary profile and simulated Auth only.

tests/session-policy.test.cjs checks exact seven-day/24-hour boundaries, revoked/legacy/invalid registries and Local/HTTPS cookie attributes. tests/supabase-backend.test.cjs checks actual HTTP cookie restore/logout through the real adapter with simulated Supabase transport. Live PostgreSQL execution, real Supabase refresh-token rotation and Render HTTPS remain NOT TESTED. No production accounts/passwords/financial records were modified.
