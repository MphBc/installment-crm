# User Invitation and Set Password

Forgot Password extension: users can now request recovery themselves from Login or `forgot-password.html`; expired-link help points there. The shared reset page has distinct recovery wording, eye icons and a reset success toast. See [current self-service flow and session limitation](forgot-password.md). Admin invitation and role checks are retained.

Implemented 2026-12-23 in `C:/Project/ระบบกรอกข้อมูล(ผ่อน)/installment-crm`. No production deployment, real email send, real account/password change or SQL execution was performed by the agent.

## What changed

The inspected repository still used `auth.admin.createUser` with an administrator-entered password, despite the reported invitation emails. The Supabase provider now uses `inviteUserByEmail` with an explicitly configured `redirectTo`; the existing SQLite provider retains its original user management.

New files: `set-password.html`, `set-password.js`, `set-password.css`, `server/invitation-config.js`, `supabase/rpc/10_password_setup_guard.sql`, `tests/invitation.test.cjs`, `tests/invitation-browser.cjs`, this guide.

Changed: `server/supabase-auth.js`, `server/supabase-runtime.js`, `server/app.js`, `backend-client.js`, `supabase-config.js`, environment examples, RPC readiness/shutdown scripts, existing mock transport test, and project documentation. Financial cores and data models are unchanged.

## Flow

1. Admin adds an email and existing role under Settings → Users. Supabase sends an invitation and the protected profile RPC stores the assigned role. No password is accepted by the CRM user-create/update endpoints in Supabase mode. If profile creation fails after an Auth invite was sent, the account remains unable to enter CRM until an administrator repairs its profile.
2. The email redirects to `set-password.html`. The page captures callback credentials into memory and removes query/fragment values from the address bar before loading other assets. It sets a no-referrer policy. No credentials go into Local Storage or Session Storage.
3. The public Supabase SDK establishes the invite/recovery session, verifies the user, and asks `POST /api/auth/password/context` for the verified email and password minimum. That endpoint verifies the access token and the actual active profile; it never hydrates CRM data.
4. User enters and confirms a password (minimum 8 characters, or a higher configured minimum). Show/hide buttons preserve accessible labels. The browser calls **`supabase.auth.updateUser({password})` directly** using the recipient's session. Passwords are never sent to Node, profiles, CRM settings or audit JSON.
5. `POST /api/auth/password/complete` accepts an empty JSON object and a verified bearer token only. The server-only RPC verifies Auth actually has a password and a confirmed email, records only completion status, and revokes registered CRM sessions. Node signs out Supabase sessions; the browser clears its SDK session and redirects to the existing login page. The user must sign in again with the new password.
6. Normal login/refresh and every protected backend request check password readiness. The SQL guard also checks readiness for backend RPCs and existing restrictive RLS reads. Client-controlled `user_metadata` never grants readiness or a role. An invited account with no password cannot enter CRM by skipping the form or calling the API directly.

The readiness check reads **only a boolean** from the existing Auth-managed password field; it returns/copies no hash or password. Existing confirmed accounts with passwords remain valid, including the administrator. Completion for recovery confirms the account is password-ready; it does not independently certify that a previously existing password changed. The UI calls completion only after Auth reports `updateUser` success, and Supabase enforces the actual password policy.

## Manual setup before restarting the updated backend

1. Review and run **`supabase/rpc/10_password_setup_guard.sql` in Staging**. It adds one server-only RPC and strengthens two existing authorization helpers; no new tables/fields, no RLS disable and no role changes. Do not rerun migrations 01–06. The updated backend fails closed if the new RPC is missing. After 10 there are **6** public `crm_backend_*` functions (previously 5), with no anon/authenticated EXECUTE and service_role EXECUTE on the public RPCs.
2. In Supabase Auth password settings set the minimum to **at least 8**, or the stricter value used by your project. The application cannot configure Supabase's actual password policy from a publishable key. `CRM_AUTH_MIN_PASSWORD_LENGTH` controls form validation; the Auth service remains the authority for length, complexity, reused or leaked passwords. Set both policies consistently.
3. Set the environment variables below; add the exact redirect URLs to Supabase Authentication → URL Configuration → Redirect URLs. Use the current environment's frontend URL, not a value from a request header or form field.
4. Keep Invite User and Reset Password email templates linked to `{{ .ConfirmationURL }}`. If an existing template hardcodes the Site URL or CRM home page, it must be corrected. Supabase's `redirectTo` can only work when the project allowlist and template agree.
5. Restart the local/staging backend. Test invitation and recovery with a dedicated staging email before publishing anything. For an offline UI smoke test, open the local page without callback credentials; it should show a clear invalid-link message.

## URLs and environment

```dotenv
# Local Node-hosted frontend
CRM_PASSWORD_REDIRECT_URL=http://127.0.0.1:3000/set-password.html
CRM_AUTH_MIN_PASSWORD_LENGTH=8
```

Add the URLs actually used to Supabase's redirect allowlist:

- Local: `http://127.0.0.1:3000/set-password.html`
- Local alternate host, if used: `http://localhost:3000/set-password.html`
- Staging: your exact HTTPS frontend URL ending in `/set-password.html` (including any application subpath)
- Planned production: `https://mphbc.github.io/installment-crm/set-password.html`

For staging/production set `CRM_PASSWORD_REDIRECT_URL` to that environment's frontend URL. Production requires it explicitly and requires HTTPS. The server rejects embedded credentials, query/hash redirects and non-loopback HTTP. It never accepts a redirect target from the browser. A separate staging deployment is supported by the same configuration; none was deployed in this task.

A localhost invitation must be opened on the computer running that local frontend/backend. For other staff computers, use an accessible HTTPS staging frontend/backend pair. The planned GitHub Pages URL will not serve this new page until a separate authorized frontend publication; do not use that unshipped page as the current test redirect.

Existing variables remain: server-only `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CRM_STORAGE_PROVIDER=supabase`, `CRM_APP_ORIGIN`, `CRM_ALLOWED_ORIGINS`. For a static frontend on a different origin, configure `frontend-config.js` `apiBaseUrl` to the staging backend and allow the frontend's exact origin in CORS. GitHub Pages assets now resolve under the application subpath, including the vendored SDK.

Never put a secret/service_role key into frontend config. The new page obtains only the publishable configuration from the backend. No `.env` secrets were changed or copied by this task.

## Existing invites, expired links and recovery

- In Settings → Manage users, an administrator can select **Send password link**. Unconfirmed users receive a new invite; already confirmed users receive a password recovery email. The email comes from the Auth user resolved by its ID; the browser cannot substitute another email or redirect.
- For a previously issued invite that points to the wrong page, **send a new link after configuring the URL**. Do not copy, reuse or paste old access tokens into another URL. No accounts, transaction history or existing profiles need deleting.
- If an Auth user has no profile, an administrator must attach the correct `profiles.id=auth.users.id`, existing role and active status first. Sending email alone cannot grant CRM access.
- Expired, missing, invalid and already completed links show a controlled error with a login link and instructions to contact Admin. No public signup/email-enumeration or arbitrary-role endpoint was added.
- Standard invite/recovery links with access/refresh fragments and custom `token_hash` callbacks are supported. Custom templates may use `{{ .RedirectTo }}#token_hash={{ .TokenHash }}&type=invite` (or `type=recovery`) so token hashes do not enter server request URLs. Query token hashes are also accepted for compatibility, then scrubbed immediately. A PKCE `code` is exchanged only if the SDK has the corresponding verifier; an email opened in another browser without that verifier must use the standard or token-hash link. The application never invents a verifier or bypasses Auth.
- If Auth accepts a stricter policy than the form, the page displays a validation error. If completion/logout fails after the password changed, the page offers a logout retry instead of setting the password again. Completion of the same setup session is idempotent and its CRM session remains revoked.

## Verification

- `node --test tests/invitation.test.cjs`: 8 cases pass. Local/staging/production URL validation; callback/length/mismatch parsing; invite redirect and role ownership; pending-password backend denial; profile/invalid-token denial; confirmed recovery; completion/reuse/logout retry; actual HTTP origin/bearer/body checks.
- Existing plus new Node suites passed: **192 tests, zero failures** in the final full regression run. Financial formulas, snapshots and transaction summary regression stayed covered.
- PostgreSQL/PLpgSQL parser passed for SQL 10 and the updated readiness/shutdown scripts; parse only, no SQL was executed. The parser was installed in a temporary directory, not as a project dependency.
- `node tests/invitation-browser.cjs`: actual local Chromium/Edge, two HTTP origins and `/installment-crm/` subpath, with **simulated Auth transport**. Passed: missing/expired/used links, readonly email, show/hide, mismatch, stricter password rejection, password-only SDK update, logout then login-path redirect, no storage/referrer tokens, recovery token hash, desktop 1440px and mobile 390px, no browser exceptions.
- `node tests/deployment-browser.cjs`: existing real HTTP login/session/logout/CORS regression passed using disposable SQLite. This does not certify live Supabase email delivery or Auth.
- Live SMTP/invitation delivery, Supabase password update, live RLS gate and applied SQL integration: **NOT TESTED by the agent**. The SQL was prepared for manual review; no production deploy or real user-password change occurred.

Staging acceptance: invite a new cashier; verify role/profile; try CRM API before password setup (must deny); set password; verify both old/reused and expired links fail; login fresh; verify cashier cannot change role; disable the user and retry; resend an unconfirmed invite; recover a confirmed account; test password minimum/complexity, mismatch, network/logout retry; verify no passwords/tokens in application logs or storage; then test production configuration without publishing.

References: [Supabase invitation API](https://supabase.com/docs/reference/javascript/auth-admin-inviteuserbyemail), [password update](https://supabase.com/docs/reference/javascript/auth-updateuser), [recovery API](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail), [email template variables](https://supabase.com/docs/guides/auth/auth-email-templates).
