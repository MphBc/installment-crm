# Customer Attachments — 2026-12-27

Updated 2026-12-28: uploads are now **inline and automatic**. A purple dashed 112px Cloud Upload zone above the existing table replaces the old upload button/popup. Clicking or using Enter/Space opens the multiple file picker; dropping/selecting valid files starts the original upload flow immediately. Each pending file has progress, and failed files have Retry/Remove. Successful files update the table/count immediately and no longer duplicate rows in the progress list. Notes can be edited afterward through the existing More menu.

Queues are held per customer, accept new files while busy and retain the same UUID/checksum for retry. Switching customers does not change the upload destination or mix counts/files. Completed File references are released; queue metadata is not persistent business storage. File drops outside the zone are cancelled only while Customer Detail is active; text drag and other pages are unaffected. The hidden multiple picker allows supported document/image types. A mobile-only camera icon activates a separate native image input with capture="environment" and passes its result through the same queue/validation/upload functions; actual camera behavior still depends on the OS/browser.

Current UI change needs **no additional SQL, backend or bucket configuration** beyond the existing reviewed attachment setup. Verified with 81 Node regression tests and the real Edge original/attachment workflows using mocked Supabase/Storage, including the 112px zone at 1440/768/390 widths, partial retry, duplicates, customer switching while an XHR response is pending, unchanged financial ledger, file actions and refresh restoration. Real Supabase writes and physical camera/OS dialogs were not tested in this update. No production deploy.

Customer Detail now shares its history card between default History and Attachments (count) tabs. The existing customer/product financial cards, behavior/statement buttons, transaction actions and pagination remain unchanged. Tabs retain scroll and loaded metadata in memory for convenience; persistent records/files use Supabase only.

The attachment table has filename/type/optional thumbnail/size, date and view/download/More actions. Rename, note and confirmed soft deletion reuse existing role permissions. Upload supports multi-select, drag/drop, removing a queued/failed file, actual XHR progress, duplicate-submit prevention and retry of only failed files using the original UUID/checksum. Images have zoom; PDF uses the native browser viewer; Word/Excel download. Revocable Blob URLs keep private signed URLs out of the browser.

Count/config is a separate lightweight request on customer open. Metadata loads on the first attachment-tab visit in pages of 20; thumbnails load only when image rows become visible. No attachment query is added to Customer List or the financial snapshot, and initial History does not download files. Original snapshot/history pagination architecture is unchanged.

## Files changed

| Files | Purpose |
| --- | --- |
| `customer-attachments.js` | Tabs, lazy table, uploads, previews, edits, deletion, scroll and Blob lifecycle |
| `server/customer-attachments.js` | Content/size validation, RPC and private Storage adapter |
| `server/app.js` | Original Auth/origin/CSRF routing, new asset and Blob PDF frames |
| `backend-client.js` | Optional Blob response through existing session refresh/error handling |
| `index.html`, `ui-theme.css` | Original Edit/Preview modals and scoped compact tabs/table/menu/inline drop zone |
| `.env.example` | Optional `CRM_ATTACHMENT_MAX_BYTES` (default 10485760) |
| `supabase/customer-attachments/01_pre_migration_check.sql` | Actual schema/policy inspection |
| `supabase/customer-attachments/02_schema_and_rpc.sql` | New metadata table, constraints/indexes/RLS and server-only RPC |
| `supabase/customer-attachments/03_private_storage.sql` | Private bucket and restrictive browser-denial Storage policy |
| `supabase/customer-attachments/04_post_migration_check.sql` | ACL, relationship/object consistency and cleanup review queue |
| `supabase/customer-attachments/05_disable_feature.sql` | Logical rollback preserving metadata/files/audit |
| `tests/customer-attachments.test.cjs`, `tests/customer-attachments-fixture.cjs` | Validation and real HTTP tests with mocked Supabase/Storage |
| `tests/customer-attachments-sql.test.cjs` | Isolated PostgreSQL/WASM enforcement checks |
| `tests/customer-attachments-browser.cjs`, `tests/interest-browser.cjs` | Real Edge UI/XHR/download/refresh regression with mocked Storage |
| Requirements / architecture / changes documents and this guide | Current behavior, evidence, setup and limitations |

## Database / API

Requested attachment fields are preserved: UUIDs/FKs, file name/path/MIME/size/note, creator/deleter and timestamps. Additional checksum, lifecycle state and two-minute upload lease fields are needed to track Storage/DB partial failures and serialize same-UUID uploads across instances. The original generated `contract_documents` snapshots and all financial tables/functions remain unchanged.

`/api/customers/{customer_code}/attachments` resolves the actual database customer UUID through RPC. GET `?count=1` returns only count/config, GET `?offset=0` returns metadata, POST `/{uuid}` reserves, POST `/{uuid}/upload` validates/transfers/finalizes, GET `/{uuid}/content` reads authorized bytes (`thumbnail=1` / `download=1` variants), PATCH `/{uuid}` changes display metadata with stale-update protection, and DELETE `/{uuid}` audits intent and retries exact-object cleanup. No binary or signed URL is stored in the DB/audit.

**Manual setup is still required:** [SQL order, actual inspection evidence, private bucket policies, fields/roles, environment and failure handling](../supabase/customer-attachments/README.md). Run only this new pack after review, in staging first; no older migration rerun. SQL is not executed at server startup. Restart Node after installing reviewed configuration/source.

## Verification

- **PASS, local/mock:** 246 tests in the full Node suite, including validation, CSRF/anonymous/disabled/role rejection, customer isolation, Storage-success/DB-failure retry, replay, rename conflicts and retryable soft deletion. Positive signature/container checks cover the accepted image/PDF/Office families; this is not a full document parser or antivirus scan.
- **PASS, isolated PostgreSQL/WASM:** proposed SQL compiles; UUID paths, contract ownership, role grants, no direct browser/server table mutation, RLS denial with a broad old Storage policy, upload lease, single upload audit, soft deletion and logical rollback.
- **PASS, real local Edge with mocked Storage:** default History, lazy empty state, multi-select/removal, HTTP/XHR multi-upload/partial retry, PDF Blob frame, PNG preview/zoom, native download, rename/note, count/scroll, viewer controls and persistence across refresh/restored login. Responsive 1440×900, 768×1024, 390×844. Full original financial/history/statement regression also passed without console errors.
- **NOT TESTED on live Supabase writes:** no SQL/bucket creation, live upload/read/delete, actual Storage RLS impersonation or multi-instance outage test. Only the read-only presence/permission checks documented in the setup guide were performed against the configured project.
- **NOT TESTED on physical phones:** camera/OS picker options, Safari PDF rendering and slow mobile connections. Device picker/native PDF support varies; download remains available.

No new dependency, financial formula, permission matrix or fallback storage. No shop data reset, live financial write, automatic Git push or production deploy. Pending/deleting rows remain an operational review queue; there is no automatic cleanup worker. Review file scanning/retention requirements before production.

Local runtime: restarted only the verified workspace Node process on 127.0.0.1:3000 after updating the static allowlist/routes. Health returns 200 with `storageProvider=supabase`, `database=ok`; the new script returns 200; anonymous attachment count returns 401. These are health/static/anonymous checks, not an authenticated live Storage test or SQL installation.
