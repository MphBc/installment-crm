# Forgot Password and shared reset flow

Implemented 2026-12-23 in `installment-crm`. No Supabase Dashboard configuration, real email, user password, database migration or production deployment was changed by the agent.

## Files

New: `server/password-reset.js`, `forgot-password.js`, `forgot-password.html`, `auth-flow.css`, `tests/password-reset.test.cjs`, `tests/forgot-password-browser.cjs`, this document.

Changed: `server/app.js`, `server/supabase-auth.js`, `index.html`, `set-password.html`, `set-password.js`, `tests/invitation-browser.cjs`, requirements/architecture/changes and the existing invitation guide. No financial modules, tables or role definitions changed.

## Request and recovery

- Login has a small centered “ลืมรหัสผ่าน?” link below its existing submit button. It opens a form in the same overlay, prefills a syntactically valid email from Login and provides a return link. The email form is rendered by one shared controller, also used by `forgot-password.html` so expired-link users can request another link themselves.
- `POST /api/auth/forgot-password` is public but retains the backend's exact-origin/CORS/body-size checks. It accepts only an email. It never accepts an alternate redirect, role, profile ID or password.
- The Node Auth adapter reuses `sendPasswordRecovery()` and calls Supabase's `resetPasswordForEmail(email,{redirectTo})` with the environment-owned URL already used by invitations. It does not query account or profile existence. For every syntactically valid address, the public body is the same conditional message, including unknown addresses and provider account/delivery errors. No email list, account state or raw provider error is exposed. Delivery failures must be investigated in Supabase Auth/SMTP logs; the conditional message is not a promise of delivery.
- A server-side limiter allows one accepted attempt per normalized email per 60 seconds, shared across client IPs, and five accepted attempts per socket IP per 15 minutes. Both apply whether an account exists or not. Keys are hashes, stored only in a bounded process-memory map. Rate responses include `Retry-After`. The UI also disables the submit button while sending and during its cooldown. No request is saved to SQLite or used to create an account.
- This limiter is process-local and resets with the Node process; it is not a distributed abuse service. Supabase's actual Auth/email quotas still apply. Behind a reverse proxy, socket-IP limits may be shared by users: the app deliberately does not trust spoofable `X-Forwarded-For`. Configure appropriate gateway limits for multiple instances before production; no proxy/dashboard settings were changed automatically.
- The email opens the existing `set-password.html`. Invitation and recovery callback types remain distinct, including typed `verifyOtp` calls; both share verified session establishment, backend profile/readiness checks, email display, password validation and completion logic. The separate page has no Dashboard initialization or automatic CRM login.
- Recovery shows “ตั้งรหัสผ่านใหม่”, a matching confirmation input, accessible eye icons and “บันทึกรหัสผ่านใหม่”. The minimum is eight or the stricter configured value; Supabase remains responsible for its actual password policy. The browser sends the password directly to Auth's `updateUser`, never to Node or CRM tables.
- On success the page displays **“ตั้งรหัสผ่านใหม่สำเร็จ”**, calls the existing completion RPC/global Auth sign-out and local SDK sign-out, then redirects to Login. SQL 10's existing completion revokes registered CRM sessions and marks the setup session completed. The old setup session cannot enter CRM. Expired/invalid/used links expose a self-service “ขอลิงก์ตั้งรหัสผ่านใหม่” link and an optional Admin contact path.
- Neither a reset request nor reset completion changes `profiles.role` or `is_active`. Existing backend profile checks continue to deny disabled/missing/unmapped users. A disabled Auth user may receive a neutral recovery email, but that email does not grant CRM access.

## Supabase settings to review manually

Use the same setup documented in [User Invitation](user-invitation.md). No new migration is needed for Forgot Password. SQL 10 from the invitation task must already be installed for the shared setup guard; do not rerun earlier migrations just for this feature.

1. **Site URL**: set to the current environment's frontend base. Planned production is `https://mphbc.github.io/installment-crm/`. For local testing use the local Node frontend, not an unshipped GitHub Pages page.
2. **Redirect URLs**: add the exact callback URL for each environment you use:
   - `http://127.0.0.1:3000/set-password.html`
   - `http://localhost:3000/set-password.html` if that hostname is used
   - your exact staging HTTPS frontend callback, including its application subpath
   - planned production `https://mphbc.github.io/installment-crm/set-password.html`
3. **Reset Password email template**: use `{{ .ConfirmationURL }}` so the validated `redirectTo` reaches the shared page. A custom template may use `{{ .RedirectTo }}#token_hash={{ .TokenHash }}&type=recovery`; fragment tokens avoid server request URLs. Do not hardcode the Dashboard or home page. Keep the Invite User template's type as `invite`. See [Supabase template variables](https://supabase.com/docs/guides/auth/auth-email-templates).
4. **Password policy**: set Supabase's actual minimum to at least eight and align the form minimum with it. Stronger Auth complexity/leaked-password checks may reject a form-valid value, and the page reports that validation safely.
5. **SMTP**: review host, port, credentials, sender address/domain verification and deliverability in Supabase, not the frontend. Supabase's built-in sender currently restricts delivery to project-team addresses and two messages per hour; use custom SMTP for staff outside that set and check the resulting email quota. These limits can change. [Supabase SMTP documentation](https://supabase.com/docs/guides/auth/auth-smtp).
6. **Rate limits**: review Auth's `/recover` and email quotas; its per-user reset interval is currently 60 seconds. The app's limiter does not override Auth's quotas. [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits).

Existing environment keys, no new secret:

```dotenv
CRM_STORAGE_PROVIDER=supabase
CRM_PASSWORD_REDIRECT_URL=http://127.0.0.1:3000/set-password.html
CRM_AUTH_MIN_PASSWORD_LENGTH=8
```

For staging/production change the redirect to that frontend's exact callback. Continue to configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, server-only `SUPABASE_SECRET_KEY`, `CRM_APP_ORIGIN` and `CRM_ALLOWED_ORIGINS` as before. On GitHub Pages set `frontend-config.js` `apiBaseUrl` to the HTTPS backend origin and allow `https://mphbc.github.io` in CORS. Never expose a service key. No `.env` values were edited by this task.

Local links must be opened on the machine hosting that local frontend. GitHub Pages needs an explicitly authorized publication before the new pages are reachable; this task did not publish them.

## Session persistence decision

Source inspection found normal Supabase access/refresh tokens are memory-only: refresh is supported during an open page, but a full page reload requires another login. The user explicitly chose **finish Forgot Password and report this existing limitation**, deferring Session Persistence. This task preserves that behavior and adds no credential storage. Therefore the original acceptance item “Refresh หน้าเว็บไซต์แล้ว Session ปกติไม่หลุด” remains **an existing limitation, not a passing acceptance claim**. The SQLite provider's existing cookie/session behavior is preserved separately.

## Test report and live checklist

Final local results: **197 Node tests passed, zero failures** (including five new Forgot Password cases and the existing invitation/financial regression). Both new Forgot Password browser checks and shared Invite/Recovery browser checks passed, plus the existing cross-origin/SQLite authentication browser regression. JavaScript syntax and `git diff --check` passed. These are local/mock results, not live Supabase certification.

Automated cases: email syntax/normalization; bounded per-email/per-IP limit and expiry; identical known/unknown/provider-error responses; configured redirect; actual HTTP public endpoint without CRM session, origin/body restrictions, repeated-request 429; separate invite/recovery purpose and shared validation. The actual Auth SDK transport is simulated for these checks.

Browser tests use a real local Edge/Chromium browser and two HTTP origins under an `/installment-crm/` path. They check the Login link's center/below-button geometry at 1440px and 390px, prefilled email, back navigation, loading/double-submit guard, generic known/unknown result, backend cooldown after opening a fresh page, no credential storage, and the existing shared invite/recovery flow with success toast/logout/login redirect. Mock Auth delivery is explicit; no real email or password is used.

Live Supabase delivery, changing a real account password, login with the new password, rejection of the old password and the installed RLS/completion guard remain **NOT TESTED by the agent**. Test these with a dedicated staging account after the manual Dashboard setup. Also test a disabled profile, unknown email, expired/used link, invitation regression, SMTP/rate failure and logout retry. No production account or data should be needed.

Commands:

```text
node --test tests/*.test.js tests/*.test.cjs
node tests/forgot-password-browser.cjs
node tests/invitation-browser.cjs
node tests/deployment-browser.cjs
```
