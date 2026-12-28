# บันทึกการเปลี่ยนแปลง Installment CRM

### Imported reviewed basic product catalog from Shopiphone_kad.xlsx (2026-12-28)

- Read the provided workbook as data with the installed openpyxl, with external links disabled and no formula execution; found 26 models / 51 distinct option-price rows and no color/cost/SKU/image data. User explicitly selected only name/model/capacity/base price. Preserved original model names/prices and connection/watch size in option details; price label is ราคาพื้นฐาน. No inferred colors, brand, costs, images, warranty/gift or contract conditions were applied; costs remain unknown/null.
- Added private server operator importer using existing variant/financial validation, RequestStore/Mapping and atomic catalog RPC. Explicit active Admin/Auth UUID and project are checked; the operator job uses its own isolated registry context, revokes it finally, never takes a browser session/password/JWT, changes no Role/RLS and creates no HTTP credentials. Idempotency/source hash, duplicate-name blocking, unchanged non-catalog tables and exact readback are checked. No new dependency, API, schema, RPC or migration; app UI/business formulas unchanged. Preview/receipt contain business data and stay in ignored data/import-previews.
- LIVE import completed and verified on the configured Supabase project: 26 Products, 51 Variants, 51 base prices; Revision 25 → 26. A second identical request verified every name/option/price/cost again and returned replay without another catalog write or revision increase. Existing customer/contract/transaction/interest/document tables were unchanged. Both operator contexts were revoked after completion. No production code deployment.
- Files: scripts/import-basic-products.cjs, tests/import-basic-products.test.cjs, docs/basic-product-import.md and architecture/changelog; ignored local preview/receipt artifacts. Tests PASS (2) cover basic mapping, unknown costs, no-dimension items, collision/invalid money rejection, failed commit, Admin check, atomic catalog/audit, repeat safety and context revocation. Actual Supabase persistence/readback PASS; app-browser rendering of this live catalog was not automated, and no general Excel upload UI was added.

### Revoked sessions return to Login after business reset (2026-12-28)

- Read-only diagnostics after the operator reset found healthy Local/Supabase connectivity, runtime revision 25 and all 21 inspected CRM session records revoked. SQL 10 rejects such a session in password-state validation before the later session-policy check. Its explicit 42501/Session revoked response was mapped to a generic 403 Supabase error, so the existing Brand Loading guard offered retry instead of Login.
- Narrowly classify the known SQL session-rejection messages as HTTP 401/SESSION_INVALID in server/supabase-auth.js. Existing frontend/session handling then clears the stale HttpOnly refresh cookie and returns to Login; fresh password login creates a new session. Revoked sessions stay revoked. Network/provider failures remain retryable 503 and unrelated permission/setup failures are not converted to session expiry. No SQL, Auth policy, RLS, role, financial, business-data or frontend-runtime change.
- Files: server/supabase-auth.js; tests/session-policy.test.cjs, tests/supabase-backend.test.cjs and tests/session-browser.cjs. Unit/real local HTTP regression PASS: 33 tests covering reset-revoked restoration/cookie clearing, fresh login, session policy, unrelated permission/network errors, Supabase adapter and invitation flows. Focused Edge run (CRM_TEST_RESET_SESSION_ONLY=true) PASS: revoked-session 401 leaves Brand Loading for Login, ordinary F5/new-tab restoration, network/timeout retry and login UI. Actual configured Supabase RPC read also returned 42501/Session revoked and mapped to 401 without using a user password/token or changing any session.
- Broader session-browser run FAIL at full browser-process restart: the persistent HttpOnly cookie was present before shutdown but absent after Headless Edge relaunched; the new page correctly showed Login with HTTP 401 rather than a stuck loader. Cold-restart persistence and the later browser cases remain unverified in this environment; no production cookie/session policy was changed to bypass that failure. No revoked database session was restored and no production deployment was performed.

### Manual full business-data reset SQL, not executed (2026-12-28)

- Added supabase/maintenance/business-reset/01_preview.sql and 02_clear_business_data.sql plus README for the requested full business-data cleanup. Targets ten explicit business tables (catalog/SKU/prices, customers/contracts, transactions/interest/overrides, generated document and attachment metadata). Preserves Auth/profiles/roles, configuration, methods/templates/global policies, the configured customer running number, migration journal, audit and database schema/security. This is a permanent maintenance deletion, not normal transaction voiding or an automatic migration.
- Preview returns one JSON result. Destructive SQL defaults to REVIEW_ONLY, requires an active Admin UUID and explicit confirmation, rejects unexpected external FK references and existing CRM Storage objects, then clears the explicit table list without CASCADE. Temporarily pauses only the two existing financial TRUNCATE statement guards inside the transaction and re-enables them; RLS/FK/row guards/audit guards are preserved. Runtime revision increments, contract-scoped auxiliary data/idempotency cache are removed, old CRM sessions are revoked and a business.reset audit is appended. Storage binary removal remains a separate, prior Dashboard/API action; no SQL deletes storage.objects.
- Verification PASS: isolated PostgreSQL test covers preview/default refusal, Storage and external-FK refusal, late audit failure restoring all transaction changes/financial guard states, successful explicit cleanup, retained Auth/config/audit/templates/methods/running number/global policy, session revocation and active truncate/audit guards after completion. Node syntax and whitespace checks passed. Application/business logic source unchanged for this request. No live SQL, Storage deletion, data reset, migration or production deployment was performed; no live backup is claimed.

### Working product/price editor for unpaid contracts (2026-12-28)

- Root cause: the historical editor had no editable product/price controls; its terms-only drafts and catalog API rejected snapshot changes. The deployed variant design also has an immutable snapshot trigger. Added visible shared searchable Product/SKU and Price fields in the same editor, current contract/custom-sale defaults, dependent active tiers, shared image/options/brand/model/SKU/base/cost preview and central financial figures. Selection/reason/delivery confirmation drafts are contract-scoped. Preserve deletion/footer actions and body-only responsive scrolling.
- Added authoritative product eligibility and narrow catalog product-change commands. Reject all historical transaction types including hidden voids, interest records, archived customers, known delivered states and approved legal terms. Require an explicit undelivered attestation and reason; retain IDs/terms/documents, derive master snapshots/costs on the server, append before/after revision and Auth UUID/time audit atomically. Preserve original generic snapshot rejection. Existing-history product replacement/carryover/refund remains unsupported rather than overwriting a ledger.
- Supabase Mapping/RequestStore use a reviewed snapshot capability, canonical new Product/Variant/Price FK mapping and existing JSON metadata for revisions. Separate manual supabase/contract-product-edit SQL backs up and patches only Guard/Snapshot/Commit functions, verifies actor/evidence/no-history in PostgreSQL, preserves Auth/CAS/idempotency/RLS and offers hash-checked function rollback. No table/column was added and no SQL ran on the shop database. Actual REST OpenAPI schema metadata was read successfully without customer rows; saved docs/contract-product-actual-schema.json. Deployed Function/RLS review still requires SQL 01.
- Reused the shared image loader and switch lazy images to eager only after IntersectionObserver selects them, preventing hidden preview images from waiting indefinitely for lazy visibility. Cost redaction now includes nested revision snapshots, and failed/stale saves preserve entered values, refresh state on stale errors and require reopening to review fresh quotes. No financial formula, Payment Gap, interest, permission-matrix, dependency or production-deploy change.
- Main files: index.html, ui-theme.css, crm.js, customer-payments.js, backend-client.js, product-images.js, searchable-dropdown.js, server/app.js, server/contract-products.js, server/request-store.js, server/supabase-mapping.js; new contract product SQL/unit/browser tests, Supabase/browser regression hooks and documentation. No old uncommitted work was reset.
- Final verification PASS: all 256 Node tests with no skips, including actual existing commit RPC plus new trigger/capability/rollback in isolated PostgreSQL; full local Edge regression with variants enabled and no browser console errors. Actual local HTTP saves cover defaults/custom sale, shared searchable SKU/price filtering, private image loading, cost/financial preview, delivery/reason validation, duplicate-save prevention, unchanged terms/ledger, reload/reopen and no-contract saves after cancelling a dirty product. Product/editor layouts pass 1920×1080, 1366×768, 1024×768, 768×1024, 560×800, 390×844 and 320×640 without horizontal scroll; body-only vertical scroll is allowed. Mocked Supabase covers canonical Product/Price/Variant IDs, stable Contract UUID, higher/lower price tiers, snapshot/audit persistence, failed-commit rollback and cost redaction. Actual Supabase writes and execution of the new SQL remain NOT TESTED / NOT RUN; the old database capability stays blocked until manual review and installation. No production deployment.

### Archive/restore every customer status; product replacement policy pending (2026-12-28)

- Supersedes the earlier active-contract/history deletion block: Admin may soft-delete active, overdue, paid-off or other customers without cancelling contracts, removing debt or deleting historical transactions/files. The existing editor switches to a compact confirmation view showing customer/code, contract count, central ledger debt, all transaction history including voids, and ready attachment count from the existing private RPC. One reasoned confirmation, busy guard, retained errors and CAS/idempotency/atomic audit remain. Success returns to Customer List with ลบลูกค้าสำเร็จ.
- Added Customer List → ลูกค้าที่ลบ for Admin, with reasoned restore, duplicate/stale request protection and customer.restore audit. Existing customer JSON stores restoration actor/time/reason; codes/UUIDs/references remain reserved. Generic catalog updates cannot forge archive/restore fields. Normal new payment pickers/direct entry block archived customers; backend new-contract/receipt guards remain authoritative. Financial reports still include their original contracts/cash/debt; no report formula/filter was changed.
- Product replacement is not enabled: only percentage-based handover eligibility exists, with no actual device-delivery status or contract replacement/revision workflow. Asked whether to limit initial implementation to contracts with no historical transactions. Pending that answer and a reviewed post-receipt policy, no selector, snapshot replacement, carryover/overpayment/refund or financial preview logic was introduced. Existing terms edits/new-customer product selection remain unchanged.
- Files: server/customer-deletion.js, server/app.js, customer-payments.js, crm.js, index.html, ui-theme.css; customer-deletion, supabase-backend and wide-customer-edit tests; requirements/architecture/customer-edit-and-deletion documentation. Uses existing JSON metadata and catalog commit/attachment count RPCs; no new SQL/schema/RPC/RLS, migration, live data mutation or production deployment.
- Verification PASS: all 250 Node tests (including isolated SQL regression), full local Edge suite with variants enabled, and seven-width archive/editor checks. Disposable API and mocked Supabase tests cover active/closed/void-history customers, reason/role checks, stale writes, duplicate request replay, failed commit rollback, persistent restore, canonical product/cost snapshots and unchanged cash/debt/report KPI totals. Browser tests cover confirmation/cancel, immediate list refresh, restore reason/duplicate guard and restored editor. Live Supabase archive/restore, real file changes, physical mobile devices and product replacement scenarios remain NOT TESTED; product replacement is deliberately not enabled pending the requested policy clarification.

### Customer editor responsive overflow correction and product-edit history review (2026-12-28)

- Fixed the actual horizontal-overflow source in the customer editor: the visually hidden native nationality select retained its static position after the searchable input, extending the wrapper when narrower tracks or vertical scrollbars were present. Anchor that select at its wrapper origin, constrain descendants and native controls, use an explicit minmax(0,1fr) body track and allow footer wrapping. No overflow-x:hidden workaround was added. Responsive fields use four desktop columns, three below 1200px, two at 1000px and below, and one at 600px and below. Preserve scrolling only in the body, visible header/footer, normal font/input sizes and existing Admin deletion.
- Checked all three customer-payments.js revisions available in Git history (64c16af, 135620d, ef485c2), earlier index markup and current backend catalog validation. Product/price inputs were already read-only in those revisions; collectEditedContract only stored installment terms. The current backend rejects changes to existing contract product/price/sale/cost/options snapshots, even without receipts. No prior product-replacement workflow was found to restore. Searchable product/price selection remains in the new-customer flow. Adding replacement to existing contracts requires a separate reviewed business workflow; none was added or enabled in this UI task.
- Files: ui-theme.css and tests/wide-customer-edit-browser.cjs; updated requirements/architecture and customer-edit-and-deletion documentation. No backend, financial, schema, RPC, RLS or permission change. Targeted local Edge tests PASS at 1920×1080, 1366×768, 1024×768, 768×1024, 560×800, 390×844 and 320×640, including long unbroken product text, long contract labels, expected grid counts, input/button bounds and persistent Admin deletion. Live Supabase writes and physical devices were not tested; no production deployment.
- Final regression PASS: 80 Node transaction/customer-deletion tests and the full existing local Edge suite with product variants enabled, including original customer/contract edits, role restrictions, searchable new-customer product/price selection, payment/summary, Admin deletion and all seven responsive widths. No browser console errors in the passing run; syntax and git diff whitespace checks passed.

### Wide compact customer editor and Admin soft deletion (2026-12-28)

- Reused the original customer/contract editor in a 1,200px-wide, 95vw-capped modal with responsive fields, compact read-only product/options/price/financial summaries, retained contract drafts and fixed visible header/footer. Only its body scrolls when needed; original financial calculations and snapshot values are unchanged.
- Added an Admin-only footer delete action with eligibility loading, required reason and one inline confirmation. Backend rechecks active contracts and all financial history (including voids), preserves records/references, writes actor/time/reason audit and reuses catalog revision/idempotency/atomic commit. Deleted customers disappear from follow-up/list/profile entry while their codes remain reserved; generic updates cannot forge deletion flags, and new contracts/receipts cannot target them.
- Files: index.html, ui-theme.css, customer-payments.js, customer-attachments.js, crm.js, server/app.js and new server/customer-deletion.js; tests/customer-deletion.test.cjs, tests/wide-customer-edit-browser.cjs, tests/supabase-backend.test.cjs and tests/interest-browser.cjs. Updated requirements/architecture and added customer-edit-and-deletion.md. No schema/RPC/RLS, dependency, financial formula or production deployment change.
- Verification PASS: all 249 Node tests, including isolated PostgreSQL SQL regression; full local Edge regression with variants enabled, existing payment/history/summary/role flows and new deletion workflow. Desktop 1366×768 and 1920×1080 measured 1,200px width and body 462/462px (no vertical scroll). Tablet 768×1024 measured 728px and body 552/552px. Mobile 390×844 measured 370px with body-only scroll (717px content / 591px viewport), visible header/footer and no page horizontal overflow. Real local disposable API tests cover Admin restrictions, financial-history blocks, audit, stale concurrent edits and idempotent retry; mocked Supabase covers failed atomic commit and persistent metadata without changing ledger arrays.
- Limits: live Supabase deletion and physical mobile devices were not tested; no SQL was run and no production deployment was performed. Edge left a disposable browser-test directory locked during cleanup; its passing run had no browser console errors.

### Centered attachment upload prompt (2026-12-28)

- Centered the cloud icon, upload text and supported-file/size hint in the existing drop zone. Retained its 112px minimum height and moved the mobile camera control to the upper-left to avoid the centered text. CSS-only change in ui-theme.css; upload/validation/Storage logic is unchanged.
- Verification PASS: existing local Edge attachment workflow at 1440/768/390px, no page overflow or console errors. Measured zone height 112px on desktop/tablet and 113.3px on mobile; live Supabase writes and physical camera were not tested. No deployment.

### Inline automatic customer attachment uploads (2026-12-28)

- Replaced the old + แนบเอกสาร button and upload modal with a customer-scoped purple dashed Cloud Upload area above the existing table. Click or Enter/Space activates the same multiple file picker; supported extensions and configured per-file limit are visible. A mobile-only camera icon invokes a native image capture input through the same upload queue. Drag enter/over highlights the zone, and selected/dropped valid files begin uploading immediately. Measured zone height is 112px at 1440×900, 768×1024 and 390×844 without content/page overflow.
- Reused the existing UUID/hash reservation, authenticated XHR progress and private Storage upload/finalization. Per-customer queues accept files while busy, prevent duplicate picker/drop requests, retain stable IDs for retry and allow queued/failed item removal. Each success refreshes only the owning metadata/count and releases the File reference; completed files show in the table without a duplicate progress-list row. Existing file notes remain editable through More → แก้ไขหมายเหตุ.
- Document-level file-drop cancellation is scoped to active Customer Detail to prevent accidental file navigation outside the upload zone while preserving ordinary text drag and other modules. Original preview/zoom/download/rename/note/delete, role guards, table pagination and History tab/scroll remain. No backend, SQL/schema/RPC/RLS, bucket policy, dependency or financial change; no new SQL run is required for this UI update.
- Files: customer-attachments.js, index.html, ui-theme.css and tests/customer-attachments-browser.cjs, plus requirements/architecture/customer-attachments documentation and this changelog.
- Verification PASS: 81 Node transaction/attachment/isolated PostgreSQL checks, complete existing Edge financial/history/statement regression, and attachment Edge workflow with real local HTTP/XHR against mocked Supabase/Storage. Covered multi-drop/picker/keyboard, actual transfer progress, invalid extension/oversize rejection before API, duplicate suppression, partial failure/retry/removal, stale counts, files queued while busy, customer switching with a held upload response, unchanged ledger, old file actions, downloads and refresh/login restoration. No browser console errors in passing runs. Native mobile camera/OS dialogs and real Supabase uploads remain NOT TESTED. No live data reset, migration, Git push or production deploy.

### One customer-detail edit entry (2026-12-27)

- Retained one text/pencil button in the customer identity card. Removed the header More menu after confirming its only command was edit, and removed the duplicate installment-card pencil. The original contract selector/drafts and customer/contract edit form remain, with the existing immediate hydrated profile refresh after save.
- Deleted unused customer-menu DOM/state/listeners/navigation-close calls and product-card editor adapter/delegation. Scoped button/icon alignment uses the existing theme; status badges and the Header Back button remain. Customer List, transaction/attachment actions and Contract Detail are unchanged.
- Button visibility and direct editor entry follow the existing payments permission used by the original catalog save route: Admin/Manager/Cashier remain allowed, Viewer is denied. No server permission, API, schema/RPC/RLS, financial formula or snapshot rule changed.
- Files: customer-payments.js, contract-financial-ui.js, crm.js, index.html and ui-theme.css; tests/customer-detail-edit-browser.cjs, tests/interest-browser.cjs, tests/navigation-browser.cjs and tests/transactions.test.js; requirements/architecture/compact-customer-detail documentation and this changelog.
- Verification PASS: 78 transaction/financial/display Node tests plus the complete real local Edge regression with product variants enabled and no console errors. Added actual local customer/terms save, immediate refresh, unchanged ledger/snapshots, multiple-contract draft selection, keyboard/focus and 1440/768/390 layouts. Real local role sessions verify allowed editor access and denied Viewer UI/API. Tests use disposable data, not live customer/Supabase writes; no production deploy.

### Customer attachments in the shared customer history area (2026-12-27)

- Added default History / Attachments (count) tabs within the original customer history card, preserving customer/product card layout and original behavior/statement/edit/void/paging functions. Compact three-column file table has type/thumbnail/name/size, actual date and view/download/More actions; tabs preserve scroll and lazily cache metadata.
- Reused modals, icons/theme and toast for multi-file select/drop, optional note, removable draft rows, actual XHR progress, guarded submit and stable-UUID retry only for failed files. Added image zoom, verified PDF Blob viewer, Office download, rename/note with stale-update check and confirmed soft deletion. Binary bytes are never loaded for a count or added to financial state.
- Added independent server Storage/RPC adapter using the existing server SDK/Auth/session/role/origin/CSRF checks. Backend validates configured size (10 MiB default), checksum and accepted file signature/container. Per-UUID database upload lease blocks concurrent conflicting transfer/deletion; pending metadata tracks Storage success when DB finalization fails. Repeat upload verifies the existing object; failed deletion remains inaccessible/retryable. Reads use 60-second signed URLs inside Node only, returning authenticated no-store bytes to the browser. No document bytes or signed URLs enter audit.
- Added review-only SQL under supabase/customer-attachments: precheck, dedicated metadata/RPC/identity constraints and indexes, private bucket with restrictive browser denial, postcheck/cleanup queue and logical rollback. Extra checksum/state/lease fields are explained. Existing generated contract_documents, schema data, financial RPC/formulas and permission matrix remain unchanged. No SQL or bucket write was performed on the configured project.
- Verification PASS: 246 full Node tests, actual proposed SQL in isolated PostgreSQL/WASM, full existing Edge financial/history/summary regression, plus attachment-specific Edge tests at 1440/768/390 with real local HTTP/XHR, private PDF/image flow, native download, partial retry, metadata edits/deletion, count/scroll and refresh/login restoration against mocked Supabase/Storage. No browser console errors in passing runs. Read-only actual project checks found attachment metadata not exposed in Data API and direct existing-table SELECT denied; full actual DDL/private bucket state still requires SQL 01 review.
- Limits: live Supabase writes/RLS/Storage and physical phone/Safari/camera behavior remain NOT TESTED. Native PDF support varies, Office remains download-only, signature checks are not antivirus and stale pending/deleting records require operational review (no cleanup cron). No production deploy, automatic push, data reset or old migration rerun. [Files, test scopes and setup](customer-attachments.md).

### Compact Customer Detail and prominent payment history (2026-12-27)

- Customer-only product card now has a 44px thumbnail, product-first header and secondary options/contract link. Status, contract-specific pencil and original Milestone button remain. Primary financial figures stay 28px; progress is 6px, inline with Milestone.
- Primary and secondary metrics share equal four-column widths/gaps/left alignment, switching to two columns at <=900px. Removed the gray secondary panel in favor of a thin divider. Next due date, including original overdue days/periods, is always visible in secondary column four. The other five installment fields use a default-closed native disclosure with keyboard support and no new API request or duplicated due date.
- Smaller product/history gaps and scoped history row padding prioritize transaction history. Original behavior/statement/edit/void actions, notes and 20/50/100 pagination are retained; no new vertical scroll trap or fixed-height card. Existing snapshot loading/pagination architecture is unchanged. Financial calculations, Payment Popup, Contract Detail, Summary image, schema/RPC/RLS and permissions were not changed by this layout task.
- Measured in real local Edge with an identical one-contract/30-receipt fixture: desktop card 498.1→326.4px (-34.5%), mobile 727→504.5px (-30.6%). At 1440×900 fully visible rows increased 0→2; at 1366×768 they remain 0, with the history table moving up 202.8px. Tablet now uses two readable columns and decreases only 7.5%; small screens/multiple contracts still require scrolling. Full measurements and reproducible checks: [Compact Customer Detail](compact-customer-detail.md).
- Verification PASS: 243 Node tests (including isolated PostgreSQL/WASM checks), full real Edge regression with product variants enabled, and focused 1440×900 / 1366×768 / 768×1024 / 390×844 layout measurement. Checked financial column alignment, inline progress, thumbnail size, disclosure pointer/keyboard/no-request behavior, unchanged financial/ledger snapshots, pagination, correct contract editor, weekly/monthly overdue display and Milestone. No browser console errors in the test runs. These use disposable fixtures/simulated services, not financial writes to the live shop Supabase. No production deploy, Git push or migration.

### Principal-based installment progress and consistent labels (2026-12-27)

- Root cause of the reported 300: displayed net used actual cash minus discount plus booked net interest, so 400 cash and 100 discount yielded 300. ContractFinancialCore now derives sending/progress from principal-paid receipts plus principal discounts/promotions once. The same netAmount/netProgress/progressWidth properties drive Customer List, profile/contract cards, Quick Payment, Milestone, Behavior and relevant financial-report cumulative series. Renamed labels to ส่งยอด / ยอดคงเหลือ / เปอร์เซ็นต์ผ่อน / รับเงินจริง. Sending is not accounting net sale or cash revenue; sale snapshots, principal/interest ledger debt and all cash/cost/profit/recovery formulas remain unchanged.
- Principal totals ignore paid interest, waivers, estimates, duplicate IDs and void/cancelled/deleted transactions. Card secondary Interest shows actual interest received, while detailed booked/outstanding interest remains separate. Existing transaction/statement rows retain actual receipts and independent discount/charge rows and full-ledger balances; no synthetic money or history rewrite was introduced.
- Milestones now have three columns: target, additional sending/payment, debt after payment. Raw cent thresholds decide attainment before display rounding; additional fractional cents round upward. Only the highest reached target is purple. Reused the original receipt allocation selector via InterestBookingCore.receiptOrder (also used by the server) so an interest-first estimate includes existing interest without counting it toward principal progress. No allocation formula or policy change.
- Delivery policy review remains outstanding: the previous operational handover test subtracted discounts through the old net formula. A separate derived deliveryProgress preserves that previous test for configured 30% eligibility in Overview/Behavior; the new installment percentage must not automatically grant release of a device. No contract handover setting was changed or inferred. See [rules, formulas and review item](installment-progress.md).
- Verification PASS: 243 full Node tests, including isolated PostgreSQL/WASM guard checks, plus real local Edge regression for payment/interest/discount/edit/void, Summary PNG/download/Clipboard, reports/permissions/session and 1440/768/390 layouts. Added exact 400+100=500 / 19500 / 2.5% coverage, zero/payment/discount/promotion/interest/waiver/void/backdate cases, precision, 30/100%, interest-first targets and highest-reached highlight. Browser verifies matching totals across list/card/payment/three-column targets, unchanged statement ledger and real-cash/cost/gross-profit reports. Tests use disposable data and simulated Supabase, not shop writes. No migration or production deploy.
- Restarted only the verified workspace Local Server on 127.0.0.1:3000 so the API and browser share the updated core. Health reports persistent Supabase/database ok, financial/wizard assets return 200 and anonymous /api/state remains 401. No live financial transaction or account login was used for that runtime check.

### Lean customer wizard with single SKU selection (2026-12-27)

- Customer Step 2 now selects an active SKU UUID once (or the original Product ID for legacy records), followed by that SKU's active price tier. Removed separate capacity/color selectors from the workflow and replaced duplicated detail/base-price display with a compact 60px thumbnail/name/options/SKU/base-price summary. Retained hidden source controls/values for existing validation/save helpers. Product/price, sale/difference and installment/date remain paired on desktop; mobile is one column. Master Product/Variant/Price editing is unchanged.
- Reused Searchable Dropdown, ProductImages and the four-step Wizard. A shared customerProductSelection resolves IDs for tier filtering, summary, image and contract creation. One tier autofills; multiple tiers require selection; an unpriced SKU blocks the next step. No SKU creation or extra catalog query occurs while selecting or changing steps. Manual sale-price replacement requires confirmation; cancellation preserves selection and amounts.
- Existing customer-save revision retry now detects changed product/price/visible-cost quotes, stops before writing and returns to Step 2 for review. Updated references are visible while the previously entered sale and installment/customer fields remain intact; no sale price is silently substituted. Server price mismatch reports CONTRACT_PRICE_CHANGED and remains authoritative for availability, tier binding, cost and immutable snapshots. Role matrix, catalog atomic mutation, idempotency and duplicate-submit guards remain intact.
- Added brand_snapshot/model_snapshot only to new contract metadata, set from server product data and immutable through customer edits. No schema/RPC/RLS or historical backfill. Real Edge tests cover SKU isolation, single/multiple/no tier, custom-price cancellation, concurrent master-price change before submit with no partial write, explicit second confirmation, correct snapshots, unchanged terms and 1440/768/390 layouts. See [workflow, files and data model](lean-customer-workflow.md).

### Searchable customer selections and reusable product/color images (2026-12-27)

- Added searchable-dropdown.js around the existing native customer Product/Price/Capacity/Color selects and add/edit Nationality fields. Kept original IDs/onchange/validation and wizard values; options cannot be created from search text. Search supports Thai/English case-insensitive multiword partial matches, actual product/SKU metadata, keyboard/clear/empty states, disabled options and local 50-option pagination. Product lookup uses a prebuilt Map and thumbnails render only for visible results. Nationality uses platform Intl.DisplayNames plus existing values, preserving old stored text; no province/district/subdistrict module existed or was added. Existing contract SKU/price snapshots remain immutable in Edit Customer.
- Added product-images.js for reusable fixed-size lazy placeholders/thumbnails and optional shared-by-color image drafts. Product List keeps one name-column thumbnail (48px); search options use 36px; the selected product and each customer contract card show the appropriate product/color image. No images added to Customer List, Payment, Summary, Transactions, Reports or generated contract documents. Reused existing uploads, file conversion, gallery/remove/large-view flows; cancelled blob drafts and cached URLs are revoked, async original-view results cannot reopen a closed viewer.
- Confirmed actual image persistence is Data URL in existing product images/metadata through the Supabase adapter, not a Storage bucket. Added optional color_images JSON metadata without schema/RPC/RLS/Storage changes. Public state sends opaque private image references; the original catalog mutation resolves them against that product's stored originals before saving, preventing reference URLs from overwriting real image data. Existing images require no reupload. Audit, revision CAS, snapshots and financial formulas are unchanged.
- Added server/product-images.js and authenticated media routes. Server-only Sharp 0.35.6 produces <=96px WebP thumbnails and validates new image signatures/MIME/5 MB size/16MP input bounds; no image library is shipped to the browser. Catalog image cache is bounded at 64 MB and thumbnail generation is shared; fresh Auth/session/profile checks remain mandatory and a cache hit avoids another Supabase catalog snapshot. Client requests include the original auth flow, deduplicate visible image fetches and keep failed images as placeholders. No external URL fetching, public file endpoint, new bucket or SQLite fallback.
- Verification PASS: all 240 Node tests with the optional isolated PostgreSQL/WASM guard test enabled (0 failures/skips); updated JavaScript syntax and whitespace checks. New image tests cover original-byte preservation, reference roundtrip, thumbnail bounds/cache, malformed/spoofed/oversized files, wrong product/color references, fresh disabled/anonymous denial and Supabase simulated persistence without another catalog snapshot for cached media.
- Real Edge PASS: full payment/interest/discount/edit/void/Summary PNG/download/Clipboard/financial reports/role navigation/focus/session regression plus searchable product/SKU/multiple words/keyboard/clear/no creation, nationality create/edit retention, disabled options, pagination, variant price binding, shared color upload, thumbnails, unchanged snapshots, F5 image restoration and popup placement at 1440/768/390. Browser uses disposable SQLite; Supabase transport tests are mocks, not live shop writes. No production deployment or migration performed.
- See [screens before/after, storage, files, deployment setup and limits](searchable-product-images.md). Install dependencies with npm ci on other machines. No extra SQL or environment variable is required for this task. The preexisting full-catalog/JSON-original architecture still limits very large catalog performance; Storage migration/server catalog pagination remains separate work.
- Local runtime: verified port 3000 still served the workspace index but returned 404 for both new scripts. Restarted only the verified workspace Node process. New scripts now return 200; health reports persistent Supabase/database ok; anonymous media and /api/state both remain 401. No real account login, image upload or business write was used for this check.

### Product variant trigger CASE parsing fix (2026-12-27)

- Reproduced the reported 42601 error with the extracted guard_product_variant CREATE FUNCTION on isolated PostgreSQL/WASM (PGlite 0.3.14 installed in a temporary tools directory, not the application dependencies). Wrapped the SKU CASE expression in parentheses inside IF so PL/pgSQL does not terminate the condition at the CASE branch's THEN. SKU formatting, counters and business rules are unchanged.
- All four extracted trigger functions now compile on PostgreSQL/WASM. Added an optional executable regression in tests/product-variants-sql.test.cjs, enabled by CRM_PGLITE_MODULE pointing to that temporary tool. It also reproduces the broken expression, exercises valid sequence 1/10, blocks mutated identities/deletion/decreasing counters/excess allocation/moved prices/incorrect contract snapshots/retired selections, and permits legacy-contract UPSERT. Both SQL tests passed with the tool enabled; syntax and whitespace checks passed.
- This supersedes the earlier static-only validation of these four guards. The complete migration, live Supabase ACL/RLS and deployment remain unexecuted by this agent; no shop data was accessed or changed. Review/run the latest entire 02 with the real Admin UUID, then 03. No rollback/table deletion is required for a whole-file transactional syntax failure.

### Product variant migration nested SQL quoting fix (2026-12-27)

- Fixed all four dynamic CREATE FUNCTION statements in supabase/product-variants/02_schema_migration.sql. The adjacent `$body$ddl$` shared a dollar sign, so the outer `$ddl$` terminator consumed the inner function body's final dollar sign and PostgreSQL rejected EXECUTE with an unterminated dollar quote. Inner `$body$` and outer `$ddl$` now end on separate lines. No schema design, financial formula, permission or migration actor setting changed.
- Added a static Node regression that extracts all four dynamic SQL strings, requires a complete inner delimiter and rejects the original broken form. This check does not replace PostgreSQL execution; no remote SQL, migration or deploy was performed. After a whole-file transactional failure, use the corrected full 02 file with the reviewed Admin UUID and then 03; do not run 04 or recreate tables manually for this syntax failure.

### Product variants and independent SKU price tiers (2026-12-27)

- Extended the existing Product form with creatable capacity/color chips and actual-data suggestions, case-insensitive trimmed deduplication, explicit no-dimension options, UUID-based draft combinations and per-combination activation. One parent row remains; search includes SKU/capacity/color and the row summarizes active options. No brand-specific list, shared-price inheritance, copying or inventory was added.
- Reused the existing Price modal and cost/profit/margin calculations. Added the required/auto-selected SKU field, retained draft creation before parent save, and extended the existing common price table to eight columns with stacked product/capacity/color. Stored prices cannot move to another SKU; edits to one price leave other SKU prices unchanged.
- Added a shared ProductVariantCore and validation inside the original audited catalog mutation. SKU sequence is monotonic and allocated from persisted state under the existing revision CAS/atomic commit; UUID/SKU/options remain stable on reorder, retirement or later additions. Browser submit guard prevents duplicate product submissions. Customer/contract selection follows parent/capacity/color/price; snapshots retain selected SKU/name/capacity/color/sale/cost without changing old contracts or any financial/payment/gap/interest formulas.
- Inspected actual Supabase column metadata read-only: the existing 13-table schema has no Variant table/fields. The backend adapter therefore remains compatible with old RPC snapshots and enables variants only after a reviewed catalog capability marker and complete 14-table snapshot. Added optional canonical mapping, consistency checks and unchanged-metadata preservation so an ordinary cashier payment cannot cause catalog writes. No database fallback, automatic SQL or production deploy.
- Added the separate supabase/product-variants SQL review package: pre-check, atomic migration, post-check and conservative data-preserving rollback. It seeds one stable variant per old product, keeps existing product/price UUIDs and old contract snapshots, adds unique/composite relationships and immutable identity guards, and narrowly extends the existing server-only RPCs. Operator UUID is explicit for Audit. The scripts fail on unexpected schema/RPC anchors and must be reviewed/tested on staging; they have NOT been executed against PostgreSQL here.
- Verification PASS: 234 Node tests in total (183 .test.cjs/transaction tests plus 51 remaining .test.js tests), JavaScript syntax and git diff whitespace checks. New tests cover UUID/SKU stability, duplicates, independent cost/tier binding, safe retirement, missing-schema rejection, atomic conflict/failure, idempotency/audit, new contract canonical mapping and role/cost redaction. Supabase transport tests are simulated, not live database constraint/RLS tests.
- Real local Edge PASS: full existing regression in legacy mode and again with an explicitly enabled disposable variant fixture; added actual UI tests for chips/draft tiers/eight-column table/SKU search/single submission/customer-contract selection/immutable old snapshots/reorder/new colors/retired options/no-dimension products and 1440/768/390 layouts/keyboard labels. Payment, Summary PNG/download/Clipboard, editing/void, reports, role navigation and session refresh regression passed. Tests use temporary SQLite and inert Supabase configuration, never shop credentials/data.
- Usage, actual-schema evidence, rollout prerequisites, review SQL order and remaining PostgreSQL staging tests are documented in [Product variants](product-variants.md). Legacy bulk import rejects variant-bearing payloads explicitly; no new variant import format was added.
- Local runtime check found the verified workspace server still returned 404 for the two new scripts. Restarted only that Node server on 127.0.0.1:3000; both scripts now return 200, health reports persistent Supabase/database ok, and anonymous /api/state remains 401. No shop login or business write was used. Variant capability remains disabled until the separate migration is reviewed and installed.

### Compact navigation and Settings information architecture (2026-12-26)

- Renamed Dashboard/Payments/Reports to ภาพรวม/ธุรกรรม/รายงานการเงิน, including aria labels and document/page titles. Kept all seven original data-page values and main page IDs. Grouped Products, Customers and Contracts under จัดการข้อมูล; Transactions and Financial Reports under การเงิน. Overview/Settings remain direct entries; collapsed tooltips, active state and mobile drawer reuse the original Sidebar.
- Settings now starts with two compact lists and permission-checked subviews/breadcrumb/back focus inside the existing settings page. Reparented the original user form/list, audit list, import controls and existing code/template forms without duplicating IDs/listeners. Preserved backup/import access. Users/Audit were already in Settings in actual source; no standalone Sidebar pages were removed. No separate permission editor existed: the original user-creation Role selector remains, with no nonfunctional Permissions menu.
- Wired the existing company-name field to the existing settings API/app_settings public_settings JSON key app.company_name, with validation, revision conflict checks, merged unrelated settings, single in-flight read and the original audit/atomic mutation. Removed unbound default-frequency/minimum UI examples; actual contract defaults/calculation remain unchanged. Settings payment methods reuse addPaymentMethod and the original catalog route; method-only saves no longer include unchanged products and accidentally require catalog privilege.
- Public session user metadata now includes permissions derived from the unchanged server matrix. The existing frontend backendCan helper consumes that metadata; navigation and Settings guards hide/deny unavailable entries, including finance/users/audit, and refresh restores only authorized main/subpages. Server endpoint permission checks remain authoritative; no grant, role matrix, schema, RPC, RLS or session policy change.
- Overview is operational: cash today, due/overdue customers, active contracts, configured handover targets and follow-up lists. Removed duplicate financial chart/lifetime/profit grids. Reused the existing handover target rule through a small shared helper; absent policy stays unknown. Transactions remain table-led, using the existing central display/actions for payments, independently booked interest, discounts/promotions and waivers. No stored receipt, financial formula or Summary image change.
- Verification passed: 225 full Node regression tests; local Edge integration including actual disposable Admin/Manager/Cashier/Viewer sessions, settings persistence/revision, direct route denial, refreshed settings subsection, independent interest rows, Sidebar collapse/mobile drawer and 1440/768/390 layouts. Full payment/summary/edit/void/behavior regression and Session F5/new-tab/browser-restart/logout/disabled tests passed. Tests use disposable data/simulated Supabase; no production deploy or migration. See [navigation structure and permissions](navigation-settings.md).
- Restarted only the verified local workspace server on 127.0.0.1:3000 to load the updated session metadata/API. Post-start checks: Supabase health/database ok, navigation/report scripts 200, anonymous Settings/Users/Audit 401. No live customer account or business data was changed for verification.

### Report asset load diagnostics (2026-12-26)

- Confirmed the actual local runtime cause: port 3000 served the current workspace index.html but returned 404 for financial-dashboard.js from an older still-running Node process. Verified process/port/workspace ownership and restarted only that local server from installment-crm. After restart the script returns 200 JavaScript, /api/health reports Supabase database ok, and unauthenticated report access remains 401. No customer login, financial write, SQL or production deploy was performed; the user's existing page needs a hard refresh.
- Added a script-load error state to the existing Reports error panel. If financial-dashboard.js is missing/blocked (for example a still-running old Node static allowlist), Reports now offers page reload and disables actions that depend on that script, instead of silently showing empty chart shells. Corrected the inactive-role status text encoding. No calculation/API/schema/permission change.
- Added a real browser regression that blocks the report script, checks the visible error/disabled actions, then restores the asset and reloads to verify real KPI/chart rendering. Full local browser integration passed. Keyboard focus checks now explicitly foreground/focus the controlled test page after reloads so background-window focus does not cause intermittent false failures.

### Compact Financial Dashboard (2026-12-26)

- Replaced Reports' duplicate lifetime KPI grids/static monthly chart with six scoped KPIs and six responsive analytics panels. One Thai date selector drives period cash/paid interest/discounts and end-date debt/net/status; product ranking supports opening count, period cash or opening-cohort gross profit. Header includes refresh, last update and Excel/CSV export. Local skeleton/retry, stale-response protection, keyboard/touch tooltips and reduced-motion handling do not invoke fullscreen loading. Sidebar, operational Dashboard/Payments and payment/summary layouts are unchanged.
- Owner explicitly approved gross profit = contract sale snapshot minus contract cost snapshot, for contracts opened in the selected interval. Cost uses that same opening cohort; these figures are not realized cash profit. Missing costs remain unknown, not zero. Existing net/progress, principal/interest allocation, recorded receivable and Payment Gap cores remain unchanged.
- Added server/financial-dashboard.js and authenticated GET /api/reports/financial[.xlsx|.csv]. They aggregate inside the existing request-scoped Supabase snapshot adapter, with financials permission (Admin/Manager), fresh active-profile checks and no write/fallback. Each main report request uses one existing snapshot RPC, with no per-contract database queries. Browser receives aggregates, not another raw ledger. Exports reuse the same aggregation, enforce displayed revision and neutralize CSV formulas. Reused the existing native XLSX writer; no chart dependency, SQL, index, RPC or RLS change.
- Retained the old per-device profit detail/export, collapsed below analytics; removed its duplicate date controls and switched its on-demand rows to the existing backend report endpoint with explicit as_of. Updated legacy renderers so they no longer overwrite Reports with lifetime numbers.
- Verification: new money/as-of/discount/interest/void/dedup/cost/calendar/status/export/role tests passed; 223-test full Node regression passed, including the new Supabase report transport test; the final shared as-of helper/export changes also passed all 30 targeted financial/adapter tests and the eight dashboard tests. Full local Edge payment/summary integration passed, including Reports at 1440/1280/768/390, shared presets, local skeleton, tooltip, empty/error/retry, stale request and CSV/XLSX checks. Session restore/new-tab/browser-restart, Forgot Password and Invite/Recovery browser regressions also passed. Test backends/remote transport are disposable/simulated; no live Supabase write, migration, push or deployment. See [Financial Dashboard](financial-dashboard.md) for formulas, scope and operational limits.

### Minimal purple Brand Loading (2026-12-25)

- Replaced the existing session-restore panel with fullscreen white Brand Loading: purple F, Future AK One, an indeterminate purple bar and loading status. Initial HTML keeps the app inert and Login hidden until the existing session check finishes. No artificial delay, percentage, library or fullscreen loader for ordinary CRUD.
- Added reusable BrandLoading presentation in backend-client.js and brandLogoUrl in frontend-config.js. Same-origin PNG/SVG/WebP under assets/brand retain a 64px contain box and fall back to F. Logo loading does not delay readiness; the server allows only these brand image extensions in that directory.
- Bootstrap/refresh requests have a 20-second network deadline. Temporary failures stop animation and offer Retry without clearing the session. Existing invalid-session/profile guards, persistence, page restoration and Invite/Reset remain. Duplicate initialization is prevented; no financial, schema, RLS or permission change.
- PASS: 214 Node tests; local Edge at 1440x900, 768x1024 and 390x844 for centered loading, no overflow/Login flash, PNG/SVG/WebP/fallback, reduced motion, network/timeout retry and no fullscreen loading on ordinary requests. Session refresh/new-tab/browser-restart/logout/disabled tests use simulated Supabase transport. Forgot Password, Invite/Recovery and full payment/summary browser regressions passed. Live Supabase/Render is NOT TESTED for this change; no push/deployment or production write.
- See [Brand Loading configuration](brand-loading.md).

### Consistent green focus throughout the UI (2026-12-25)

- Extended the inward text-control focus rule from Modal-only to shared inputs/selects/textareas, including Login, search and Settings. Keyboard outlines now use the existing success-green token and negative offset. Updated specific customer actions, history rows, chart points, Summary regions and switch focus overrides to the same token; brand/active-state purple and financial/chart data colors are unchanged. Error states stay danger red; forced-colors keeps an inward system highlight.
- Reused the existing browser focus checks and added main-page/Login fields plus keyboard checks on navigation, customer actions and the Forgot Password link. No application JavaScript, dependency, business logic, overflow, data or deployment changes.
- Verification passed: full local Edge integration, green input/error/keyboard focus checks at 1366x768 and 390x844, forced-colors, Forgot Password and Invite/Recovery browser regressions. Test JavaScript syntax and diff checks passed. Live/production deployment was not performed.

### Modal input focus ring clipping (2026-12-25)

- Found a global 2px outline with 3px positive offset extending outside controls while Payment's scroll body has only 2px horizontal padding. CSS overflow-y:auto also constrains the other axis; changing overflow would compromise the existing scrolling/footer. Existing global border-box sizing is already correct.
- Scoped text/number/date/time/select/textarea focus in .modal to the existing success-green border plus 1px inset ring, with no external outline or border-width change. Error aria-invalid/user-invalid states retain danger-red border/inset. Forced-colors mode uses an inward outline so keyboard focus remains visible when shadows are suppressed. Normal button/general-page focus, Auto Focus, modal overflow and business handlers are unchanged.
- Added tests/focus-ring-layout.cjs to the existing real Edge integration runner to check all four border colors, inset/outline behavior, unchanged dimensions, Payment autofocus/scroll-edge fields, red errors, Customer/Price/Interest modals, Desktop/Mobile and high-contrast mode. No source JavaScript/business logic, schema, data, push or deployment changed.
- Final verification: full Edge integration exited successfully, including the new focus checks at 1366x768 / 390x844 and forced-colors, original payment/edit/void/summary flows, keyboard/pointer confirmation, and customer-code concurrent creation. JavaScript test syntax and diff whitespace checks passed. Disposable local backend only; no production financial write or deployment.

### Configurable customer code running number (2026-12-25)

- Replaced the hardcoded 2500-based suggestion and static 2512/form/Settings examples with a shared exact-integer helper and live configuration. Zero is explicitly valid; empty/fractional/negative/scientific/unsafe-number inputs are rejected. The existing 30-digit ID bound is retained. An empty store starts at zero; existing stored pointers are never reset; old populated stores infer max+1 when no pointer exists. Reading settings does not write/backfill data.
- Settings shows next free suggestion, editable pointer and Save; only an authenticated Admin may change it. Backend checks role/revision and records customer_code.update. UI edits the requested customer code before save. Manual codes skip occupied numbers but do not advance the pointer; inferred legacy pointers are frozen before a manual create can raise the maximum.
- CustomerCodes.allocate runs inside the original catalog atomic operation. Supabase stores the pointer in app_settings's existing runtime settings JSON and commits it alongside customer/contract/snapshot/audit through the unchanged RPC. Revision CAS, DB uniqueness and idempotency remain authoritative. Frontend retries confirmed stale creates against fresh state, rebinding only the new contract/document customer code and contract number; no old IDs/UUIDs or snapshots change. Failed writes roll back the pointer and allocation audit.
- Added exact-integer, zero/settings/role/audit, collision/manual/concurrency/rollback tests, Supabase mapping/persistence/failure tests with simulated transport, and real Edge UI creation tests (zero/manual/actual concurrent create retry, contract links and responsive Settings). No SQL/RPC/RLS change, live migration, production write, push or deployment performed. Pending session/deletion/Render changes and the user's canvas alignment edit remain intact.
- Final verification: 214 Node regression tests passed, zero failures; full Edge integration passed with actual local HTTP zero/manual/concurrent customer creation, contract-link assertions and Settings layout at 1440/390px. JavaScript syntax and diff checks passed. Supabase persistence/UUID/atomic-failure checks use simulated transport; live Supabase writes and deployment remain NOT TESTED/not performed.

### Login UI and persistent Supabase sessions (2026-12-25)

- Root cause: normal Supabase access/refresh tokens existed only in memory, startup showed Login before verification, and refresh errors cleared auth indiscriminately. Added a compact accessible Eye/Eye-off toggle, preserved Forgot Password, guarded Login loading/duplicates and Dashboard entry. No Login-success toast exists in the inspected code and none was added; other notifications remain intact.
- Added host-only HttpOnly Strict refresh cookie for Local/Render, Secure on HTTPS, and restore via the existing Supabase adapter. Access JWTs remain short-lived/in memory. Browser startup waits, transient network/server/rate failures retain auth, and normal-page IDs alone use sessionStorage. Logout/disabled users cannot restore the old registry. Recovery/invitation clients and financial modules are unchanged.
- Added SQL 11 for manual review/run: replaces only the existing session RPC, keeps existing JSON registry, records immutable start/last-activity times, and atomically enforces 7-day maximum / 24-hour idle. Token refresh does not extend idle activity. Missing policy acknowledgement fails closed. No table/schema/RLS expansion, automatic SQL, production deployment or new secrets. See [rollout/security/test details](session-management.md).
- Added policy/cookie and real-browser persistence tests with simulated Supabase. Updated only the canvas alignment assertions to match the user's pre-existing centered-number edit in transaction-summary.js; that source edit was preserved. Existing pending Render/deletion changes were not reset.
- Final verification: 209 Node tests passed / zero failures; session browser tests passed at desktop/mobile, including F5/new tab/full restart, offline refresh/startup retry, logout and disabled account. Forgot/Invite/Recovery, cross-origin transport and full payment/history/summary browser regressions also passed. Syntax/diff checks passed. SQL 11 is prepared for manual review and was NOT executed; actual PostgreSQL enforcement and Render HTTPS with real Supabase remain NOT TESTED.

### Automatic deletion impact preview and conditional confirmation (2026-12-25)

- Reused the managed DELETE pipeline for an explicit reason-free dry run on modal open. preview_only is guarded and always returns before store.writeState, audit, assessment or idempotency commit. Actual deletion still requires the original real reason and permissions. server/deletion-review.js classifies existing replay/display results: related balances/allocations/gap metadata, legacy historical interest, contract status and active override references. No arithmetic substitute, financial formula, database schema/RPC/RLS or dependency changes.
- Ordinary deletes require one click after preview; complex deletes return a separate final challenge before committing. Automatic preview tokens bind actor, target/record, revision, ledger and day while allowing the operator to type a reason. The final challenge binds that reason. Backend recomputes and validates on commit; existing manual/edit confirmation APIs remain compatible. Soft deletion/voids, atomic idempotency and audit revision paths remain unchanged.
- UI shows loading and authoritative balances automatically, keeps only Cancel/Confirm in the normal footer, disables commit on preview failure and offers an error-only retry. Reason edits invalidate final approval without refetching unchanged impact. Stale revision/token responses refresh the state/preview and wait for an explicit confirmation of the latest effects. Async results from closed/replaced dialogs are ignored. Successful writes hydrate the existing UI and toast "ลบรายการสำเร็จ"; errors retain the reason and modal.
- Added tests/delete-workflow.test.cjs and expanded disposable browser/Supabase transport tests for one/two confirmations, no preview writes, latest interest/discount, backdated allocation, closed-contract reopening, stale/concurrent operations, idempotent replay, required reasons, role/CSRF guards, blocked related waivers, retry/cancel and stale async responses. No live cloud write, migration, push or production deployment performed.
- Final results: 206 Node tests passed / zero failures; the complete Edge browser integration passed, including real HTTP one/two-confirmation deletes and no-scroll checks at 1366x768, 768x1024, 390x844 and 360x640. Syntax and diff checks passed. Supabase adapter tests use simulated transport; browser tests use disposable SQLite, not production Supabase. One locked temporary browser profile was removed after the runner exited; no project/business data was cleaned.

### Compact transaction deletion confirmation (2026-12-25)

- Reused deleteTransactionModal with a red trash heading, actual one-line date/time, type-specific amount label, red two-decimal amount, side-by-side current/after balances, focused reason input and compact audit-history footer. CSS is scoped to this dialog; existing overdue and prototype prompts explicitly hide the financial summary to avoid stale data.
- The current balance uses the central financial calculation. The after balance stays "รอตรวจสอบ" until the existing DELETE review returns authoritative before_balance/after_balance. No amount arithmetic or client-side reallocation was added. Changed allocations remain available in a collapsed disclosure; increasing debt is red. Editing the reason invalidates the displayed review; inputs/buttons are disabled during the request. Original review-token/idempotency/revision checks and final confirmation remain intact.
- Added tests/delete-transaction-layout.cjs to the existing Edge integration runner: actual payment/interest/discount labels, focus/validation, real HTTP impact preview with no commit, double-submit prevention, reason-change invalidation/cancel, overdue isolation and no scrolling at 1366x768, 768x1024, 390x844 and 360x640. The complete browser runner passed, including independent interest void, financial refresh, Quick Payment and Transaction Summary. The backend is disposable SQLite for these browser checks; no live Supabase financial write was tested or performed.
- No server financial code, schema/RPC/RLS/permissions, migrations, production data or deployment changed in this task. Earlier uncommitted Render configuration work remains separate and intact.
- Final verification: 199 Node regression tests passed, zero failures; full Edge browser integration exited successfully with no captured console exceptions; JavaScript syntax and diff whitespace checks passed. Supabase adapter tests use simulated transport; browser financial tests use the disposable local backend, not Supabase production.

### GitHub Pages Render API origin (2026-12-23)

- Configured frontend-config.js to use the user-provided https://future-ak-one.onrender.com on mphbc.github.io only, preserving same-origin local/Node behavior. No financial/Auth logic or secret changed.
- Live GET /api/health and OPTIONS /api/login with the Pages origin both returned HTTP 502; connectivity/login is not confirmed. Added this limitation to the deployment guide. No publication/deployment performed.

### Render startup diagnosis and fail-closed environment validation (2026-12-23)

- Verified remote main=64c16af (SQLite-only), feature branch feat/supabase-auth-password-recovery=f196857 (Supabase adapter). The reported init-admin message matches the legacy SQLite path; Render's actual service branch/environment is not accessible here, so stale deployment versus explicit SQLite configuration must be confirmed in Render Events/Settings.
- Moved startup provider validation before SQLite directory creation/import, required NODE_ENV=production on Render, and added explicit missing Supabase variable/review-acknowledgement errors without values. Kept offline maintenance and original financial/Auth logic, RLS and migrations unchanged.
- Added child-process production startup/HTTP health tests with simulated Supabase transport and a hard failure on any SQLite import. Updated environment/branch/build/start guidance. No admin, live financial write, migration, push or production deployment performed in this task.
- Verification: 199 Node tests passed (zero failures); changed JavaScript syntax checks passed. Local .env has Supabase credentials but no reviewed-production acknowledgement or explicit password redirect, so no live production startup was attempted or gate overridden. Live Render settings/connectivity remain NOT TESTED.

### Self-service Forgot Password and shared Reset UI (2026-12-23)

- Added centered Login text link, a reusable email form with prefill/back/loading/cooldown, and a standalone request page for expired-link recovery. Added a public same-origin/allowlisted API that accepts only email, applies bounded process-local email/IP limits and returns identical conditional messages regardless of account/provider result. The Auth adapter reuses the environment-configured recovery helper; no profile lookup or account creation occurs for public requests.
- Shared Invite/Recovery page now labels recovery separately, uses eye icons and displays the exact reset success toast before logout/Login redirect. Existing active-profile/role/RLS guards remain authoritative. No financial calculation, table, secret, Dashboard configuration, migration or deployment changed.
- Added automated HTTP/Auth mock/limiter tests and real local-browser UI tests at 1440/390px with explicitly simulated Auth delivery. Live email/new-password/old-password acceptance requires a dedicated staging account. The user chose to defer existing Supabase full-reload session persistence; it remains memory-only and is explicitly reported. See [configuration and report](forgot-password.md).
- Verification completed: 197 Node tests passed, zero failures; Forgot/Invite/Recovery local browser tests and existing cross-origin authentication browser regression passed; JavaScript syntax and diff whitespace checks passed. No live Supabase email/password change or production deployment was performed.

### User Invitation and Set Password (2026-12-23)

- Inspected source still created Supabase users with an admin-supplied password. Added configured invite redirect, admin resend/recovery, and a themed standalone Set Password page. Supabase Auth receives the password directly; CRM endpoints reject password/role/identity overrides during setup. Supabase user management no longer asks the admin for a password; SQLite remains as before.
- Added memory-only callback handling, readonly email, validation/show-hide, controlled invalid/expired/used-link errors, logout completion/retry and login redirect. Backend verifies the token/profile and actual Auth password readiness. SQL 10 adds a server-only RPC and strengthens existing RPC/RLS helpers without changing roles or disabling RLS. SQL remains for manual staging review; no live accounts, passwords, emails or production were changed.
- Final full regression run: 192 Node tests passed; local browser tests with simulated Auth and two origins passed at 1440/390px, as did the existing real HTTP/SQLite transport browser regression. PostgreSQL/PLpgSQL syntax parsing passed; SQL was not executed. See [full setup/report](user-invitation.md) for limitations and required staging verification.

### Supabase Login: explicit server Auth read grants (2026-12-12)

- Read-only remote diagnostics: health RPC succeeds; direct `profiles` and `app_settings` reads return `42501 permission denied for table`. The installed RPC EXECUTE grants alone do not authorize SDK table reads used by the existing Auth adapter.
- Added separately reviewed `supabase/rpc/09_backend_auth_read_permissions.sql` with only column SELECT grants to service_role for profile fields and session key/value. Added corresponding read-only checks to 07 and setup instructions. No RLS/browser/financial privileges, business formulas, data or secret values changed. SQL remains for manual execution; no user-password login was attempted.

### ตรวจ Existing Columns ทั้งชุดก่อนเพิ่ม Schema (2026-12-11)

- ผู้ใช้พบERROR42701 source_transaction_idของpayment_gap_overridesมีอยู่แล้วหลังแก้entry_mode ชี้ว่าการแก้เฉพาะรายคอลัมน์ไม่ครอบคลุมActualSchema จึงเปลี่ยน02ให้มีcompatibilitymanifestครบ47ADDcolumns ตรวจformat_type/generated/identity/NULLที่ขัดกับRequired/FKtarget+delete actionก่อนใช้ของเดิมต่อและรวมerrorเป็นรายงานเดียว ทุกADDใช้IF NOT EXISTSหลังguard ไม่DROP/เขียนทับข้อมูลเพื่อให้ผ่าน
- EnforceNOTNULL11คอลัมน์หลังreuseโดยไม่fillNULL; ตรวจเพิ่ม/validateFK3ช่องชัดเจนแม้inlineFKจะถูกข้ามจากIFNOTEXISTS และถอดrandomdefaultของFK ตั้งnewsequenceเหนือMAXเดิมเพื่อไม่ชนเลขที่มีอยู่ Baselineยังเก็บคอลัมน์เดิมทั้งหมดให้Rollbackคืนmetadataได้ รักษาjournalguardห้ามรันซ้ำหลังcommit อัปเดตคู่มือROLLBACKtransactionที่errorแล้วเริ่ม02ฉบับใหม่ทั้งไฟล์
- ตรวจPostgreSQL/PLpgSQLแบบparse-onlyครบ5ไฟล์162statements/18bodies และตรวจASTว่าทุก47ADDมีmissing_ok+typeguard มีenforcementFK/NNครบ ไม่ExecuteSQL/ต่อฐานจริง ไม่แก้SourceRuntime/BusinessLogicหรือไฟล์05ที่รักษาexistingcolumnsอยู่แล้ว ไม่Commit/Push

### รองรับ entry_mode ที่มีอยู่ก่อน Migration (2026-12-11)

- ผู้ใช้รัน02แล้วพบERROR42701 column transactions.entry_mode already exists ซึ่งไม่ปรากฏในContextDDLเดิม แก้02ตรวจpg_attributeก่อนนำคอลัมน์เดิมมาใช้ ต้องเป็นplain writable text ไม่ใช่generated/identity หากไม่ตรงหยุดเพื่อreview ใช้ADD COLUMN IF NOT EXISTSเฉพาะคอลัมน์นี้ คงข้อมูล/default/nullabilityและbaselineเดิม ไม่DROP/แปลงข้อมูลเอง
- ตรวจ05ว่าใช้baselinecolumnmetadataและไม่DROPcolumn/table จึงคงentry_modeที่มีมาก่อนอยู่แล้ว อัปเดตคู่มือROLLBACKtransactionที่errorแล้วรัน02ฉบับใหม่ทั้งไฟล์ ไม่ข้ามjournalguardหรือไป03ต่อ ไม่ExecuteSQL/เชื่อมฐานจริง

### SQL Migration Pack สำหรับ Supabase — Draft, ไม่ Execute (2026-12-11)

- เพิ่มsupabase/migrations/01_pre_migration_check.sql, 02_schema_migration.sql, 03_rls_policies.sql, 04_post_migration_check.sql, 05_rollback.sql และREADME อ้างอิงContextDDL11Tables/Sourceเงินจริง ยังไม่เข้าถึงActualSQLcatalogและยังไม่ได้รับProposed13Tablesฉบับเต็ม จึงระบุชัดว่าร่างเพิ่มproduct_pricesกับinterest_recordsตามSourceพร้อมเหตุผล
- Precheckอ่านcatalog/PK/FK/types/defaults/RLS/grants/roles/triggersและblockorphans/duplicates/precisionผิด; Migrationใช้transaction+lock+privatejournal/dropUUIDFKdefaults/AuthFK/validatedtypes+constraints/indexes เก็บlegacyledger0ไม่เดาdeltas/charge/chronologicaltie/snapshotย้อนหลัง Canonicalledger1มีcash/principal/discount/waiverchecksและdeferredcontractlock/aggregatechecks ไม่แทนสูตรJS/Audit/Idempotencyatomicadapter
- RLSเปิดเสมอ ใช้restrictivefenceครอบoldpolicies revokecolumn/tablewrites อ่านตามactiveroleและredactcost/arbitrarymetadata ไม่มีselfrolepromote/anon access/auditedrecordeditsผ่านBrowser Auditป้องกันUPDATE/DELETE/TRUNCATE Financialrowใช้softvoid Rollbackคืนoriginalcolumnmetadata/textแบบguarded คงnewtables/columns/data/RLSและmaintenance deny-all หากrowhashเปลี่ยนจะabortไม่ทับข้อมูลใหม่
- ตรวจSyntaxด้วยPostgreSQL18nativeWASMparserและPL/pgSQLparserแบบparse-only รวม5ไฟล์ ไม่มีSQLexecutedหรือDatabaseconnection ไม่เพิ่มdependencyโปรเจกต์ ตรวจไม่มีDROP TABLE/COLUMN/CASCADE/DISABLE RLSและทุกไฟล์มีtransaction ไม่แก้SourceCode/UI/BusinessLogicค้างจากงานก่อน ไม่Commit/Push/Deployรอบนี้ ผลExecution/RealRLS/Concurrencyยังต้องทดสอบด้วยผู้ดูแลในStagingหลังตรวจ01

### Prepare GitHub Pages / Render Transport และทบทวนฐาน Supabase (2026-12-11)

- ตรวจRepositoryที่เชื่อมGitHubพบFrontendเดิมเรียกrelative /api บนPagesและerrorแนะนำlocalhost Backendbind127.0.0.1/AuthCookieSameSiteStrictและCRUDยังSQLite ไม่ได้เชื่อมSupabaseเป็นrepositoryadapter ผู้ใช้ยืนยันเลือกSupabase
- เพิ่มPublicAPIconfig/HTTPSresolver, แก้Backend/SupabaseConfig requestsและBackup/Excelให้ใช้BaseURLและauthenticatedBlobdownload ปรับserverPORT/HOST0.0.0.0ตามproduction, ExactOriginCORS/OPTIONS, opaquebearerSessionเฉพาะmemoryสำหรับcross-origin (same-originCookieเดิม) คงCSRF/role/hash/revocation ไม่ใช้LocalStorage เพิ่มnpmstart/Node24engines/envตัวอย่างและHealthที่รายงานstorageจริง ล้างmockarraysก่อนHTTPRenderไม่fallbackเป็นprototypeเมื่อAPIล้มเหลว
- เพิ่มProductionstorageguard: SupabaseCRUD/Authadapterยังไม่มี ให้failชัดเจนก่อนเปิดSQLiteแทนตามเป้าผู้ใช้ ไม่DeployRenderหรือสร้างresource/diskให้เอง ไม่Migration ไม่แก้Schema/RLS/สูตรการเงิน เก็บContextDDLที่ผู้ใช้ให้เป็นข้อค้นพบในdocs/supabase-schema-review.md พบFKdefaultUUIDสุ่ม/ไม่มีAuthFK/UniqueและSnapshotmetadataไม่ครบ/RLSยังไม่ปรากฏ ไม่ExecuteDDL
- คู่มือdocs/render-deployment.mdระบุBuild/Start/Env/APIBaseURL/Health/Auth/RLS/EndpointAudit/Blockers อัปเดตarchitecture/requirements มีtests/deployment.test.cjsและtests/deployment-browser.cjsสำหรับการปฏิเสธStorageผิด/URL/CORS/Auth/CSRF/สิทธิ์/Logout และbrowserข้ามOriginจริง
- ตรวจจริง: Node173/173ผ่าน; Edgecross-origin+subpath login/state/logout/noHTTPmocks/noTokenPersistenceผ่าน; interest-browserเดิมexit0รวมการเงิน/Popup/Summary/Backup/Excel/Clipboard; syntaxและdiffcheckผ่าน ใช้ฐานทดสอบชั่วคราว ไม่มีการทดสอบRender/SupabaseCRUDจริง โค้ดแก้เฉพาะWorkingTreeในinstallment-crm ยังไม่Commit/Push/Deployรอบนี้

### ลบแถวตัวอย่างในตารางการชำระเงิน (2026-12-11)

- ลบ static sample rows 3 แถวจาก index.html เฉพาะหน้าการชำระเงิน คง tbody ว่างและโครงสร้างตารางเดิม renderPaymentRows เติมรายการจาก transactions ตามเดิม ไม่แก้ JavaScript, Business Logic หรือข้อมูลในฐานข้อมูล
- ตรวจ HTML หลังแก้ว่า tbody ของหน้า payments ว่างและยังมีจุดอ้างอิงของ renderer เดิม ไม่เพิ่มชุดทดสอบหรือรัน browser สำหรับการลบ markup ตัวอย่างนี้

### Repository Naming และ Cleanup ก่อนขึ้น GitHub (2026-12-11)

- ใช้ชื่อRepository/Package `installment-crm` เดิมและกำหนดชื่อไฟล์ใหม่เป็นEnglish lowercase-kebab-caseใน docs/repository-guide.md Sourceปัจจุบันเป็นEnglishอยู่แล้ว ไม่เปลี่ยนpath/DOM/functionหรือชื่อWorkspaceภาษาไทยที่กำลังเปิดโดยไม่จำเป็น
- เพิ่ม .gitattributes/.editorconfig สำหรับUTF-8/line endings และขยาย.gitignoreให้ครอบคลุมผลContract test, SQLiteสำเนา, Logs, OS/Editor temp พร้อมคง.env.example/Source/Vendor License
- เพิ่ม scripts/clean-test-artifacts.ps1 มีdry-run/Apply จำกัดabsolute pathภายในtests ตรวจtracked/reparse pointsและไม่ฆ่าProcess ล้าง39ไฟล์ผลExport/ภาพ/Logและ5โฟลเดอร์Browser profile รวม44รายการ ไม่แตะSource/.env/data/Backup/node_modules/Vendor เก็บlegacy contract checker/PDF.jsเฉพาะเครื่องและignoreไม่ขึ้นGit
- ตรวจหลังล้าง: dry-runไม่เหลือcandidate, git check-ignoreผ่านไฟล์เฉพาะเครื่อง, HTML asset referencesและruntime vendorยังครบ ไม่มีการเปลี่ยนBusiness Logic/UI/Database ไม่รันBrowser testซ้ำให้สร้างผลชั่วคราวใหม่ งานนี้ยังไม่Commit/Push/สร้างGitHubRepo

### ตั้งค่า Project URL/Publishable Key และทดสอบ Remote Endpoint (2026-12-11)

- รับค่าNEXT_PUBLIC_*จากผู้ใช้ แปลงเป็น.env SUPABASE_URL/SUPABASE_PUBLISHABLE_KEYตามConfigของHTML/Nodeเดิม ไม่เปลี่ยนStack .envไม่เข้าGit ไม่คัดลอกKeyลงเอกสาร
- เพิ่ม scripts/check-supabase-connection.cjs สำหรับGET Auth settings/OpenAPI metadataแบบจำกัดเวลา ไม่มีqueryแถวธุรกิจ ไม่มีLogin/Mutation/Migration ผลจริง Auth200 / Metadata401 จึงยังตรวจตาราง/Schema/RLSไม่ได้ ไม่ปรับPolicyหรือเปิดanonเพื่อข้ามข้อจำกัด ต้องมีSupabaseAuth/ผลSQLcatalogเพื่อทดสอบต่อ
- เพิ่มชุดทดสอบdiagnostic-onlyและอัปเดตรายงานสถานะล่าสุด ไม่มีการแก้Business Logic/UI/ฐานข้อมูลเดิม
### Supabase Connection Setup / Schema Planning (2026-12-11)

- ติดตั้ง Supabase JS2.120.0 แบบpinned/lockfile ไม่มีinstall scripts; vendorUMD/License/hash พร้อมคำสั่งcopy สร้างConfig/Clientแยกที่ไม่เริ่มเอง ไม่เปลี่ยนCRUD/UI/Calculation/ข้อมูลร้าน มีpublic-onlyConfigendpoint/CSP exactorigin, lazy singleton, inmemoryAuth, verified-user HEAD probes, loading/error/timeout; ปฏิเสธsecret/service_roleและไม่มีLocalStoragefallback
- อ่านData Dictionaryที่ผู้ใช้ระบุ99Fields/11Tablesและเก็บสำเนา schema-only เพิ่มSQLcatalog inspectorแบบSELECTและNode validatorตรวจTable/Type/PK/FK/Unique/RLSflags บันทึกจุดต่างUUID/บทบาท/Name-Age/ราคาหลายTier/Snapshots/Calendar/InterestLedger/Overrides/Audit/IdempotencyและแผนCRUDตามModuleใน docs/supabase-integration.md ไม่มีการรันDDLหรือสร้างField/Tableใหม่
- Supabaseจริงยังไม่ทดสอบเพราะไม่มีProject URL/Publishable Key/DDL/RLSของโปรเจกต์ CSVไม่ใช่ผลintrospection ไม่รับรองRLSจากHEADสำเร็จหรือแถวว่าง SDK/Authที่เตรียมไม่แทนLoginNodeหรือเปิดสิทธิ์ให้anon
- ทดสอบเฉพาะฐานชั่วคราว/mockและเบราว์เซอร์: Config validation, concurrent singleton, authguard, app_settingsใช้key, loading/error/no fallback, Schema mismatch, public staticallowlist/CSPและNodeข้อมูลยัง401; SDKUMDจริงโหลดในEdge/CSPและไม่ยิงqueryข้ามoriginโดยไม่Login Browserflowการเงิน/Popup/Summary/Download/Copyเดิมผ่าน ไม่มีConsole Error ไม่เชื่อมSupabaseของร้าน
- ผลตรวจสุดท้าย: Node tests169/169ผ่าน (รวมSupabase5กรณี), Edge runnerexit0, syntaxcheckผ่านไฟล์JSที่เพิ่ม/แก้ ยังไม่รันSQLcatalogหรือremoteSupabaseconnectionเพราะขาดProject URL/Key/Policiesจริง

### แก้พื้นที่คลิกยืนยันดอกเบี้ย และคืนความกว้าง Popup เดิม (2026-12-09)

- ผู้ใช้พบปุ่มยืนยันดอกเบี้ยกดไม่ได้และPopupกว้างเกินไป ตรวจซ้ำด้วย elementFromPoint แล้วพบ editable-interest-heading ที่position:relativeทับพื้นที่ปุ่ม แม้ปุ่มแสดงครบ การทดสอบเดิมเรียกhandlerตรงและตรวจตำแหน่งจึงพลาดปัญหานี้
- แก้เฉพาะ ui-theme.css: ให้ปุ่มยืนยันอยู่เหนือHeaderในพื้นที่รับคลิกด้วย position:relative/z-index:1 และคืนความกว้าง --modal-payment-width เดิม880px คงพื้นที่เลื่อนจริงหากจำเป็น ไม่เปลี่ยนhandler/สิทธิ์/เงื่อนไขยืนยัน/การคำนวณ/ข้อมูลเงิน/Database
- เพิ่ม browser regression ใน tests/quick-payment-layout.cjs: ตรวจความกว้าง880px, elementFromPoint และกดปุ่มด้วย CDP Input.dispatchMouseEvent จริง ตรวจสถานะยืนยัน/ปุ่มdisabled/aria-pressed/ข้อความผิดพลาด ใช้ฐานทดสอบชั่วคราว ไม่บันทึกข้อมูลร้าน
- ตรวจหลังแก้: browser runner จบexit0 กดจริงผ่านที่1366×768,768×1024,390×844 และยืนยันด้วยEnterผ่าน โดยเงินต้นไม่เปลี่ยน Flowบันทึก/ส่วนลด/ยกเว้น/ดอกเบี้ย/Download/Copyเดิมผ่าน ไม่มีConsole Error ตรวจsyntaxชุดทดสอบผ่าน และตรวจCSSที่Serverใช้งานตรงกับไฟล์แก้แล้ว

### Quick Payment — Compact One-Screen Desktop (2026-12-09)

- ปรับ index.html, ui-theme.css และ presentation initializer ใน customer-payments.js เฉพาะ Payment Modal เดิม: กว้าง1,020px/96vw สูงไม่เกิน95dvh ลดช่องว่าง/ช่องกรอก/ปุ่ม วางยืนยันดอกเบี้ยในHeader Card และFooterแถวเดียว คงข้อมูล ปุ่มแก้ไข ปุ่มยืนยันและเงื่อนไขทั้งหมด
- หมายเหตุ optional ใช้ details พับเริ่มต้น เปิดเมื่อมีค่า/ข้อผิดพลาด; เหตุผลส่วนลดและยกเว้นดอกเบี้ยแสดงเสมอ ซ่อนข้อความขาดส่งซ้ำเฉพาะUI ไม่แก้หมายเหตุที่บันทึก หากเปิดส่วนแก้ไขหรือพื้นที่น้อยใช้ScrollbarในBodyจริง Footerกันพื้นที่ไม่บังฟอร์ม ไม่เปลี่ยนCalculation/Allocation/Payment Gap/Financial Validation/Data Model/Quick Amount/Transaction Summary
- เพิ่ม tests/quick-payment-layout.cjs และเชื่อม tests/interest-browser.cjs: Edge headless ที่1366×768 ยืนยัน normal/overdue ไม่scroll, Card readonlyปกติ153.8pxเท่ากัน, ขนาดInput/Quick Amount, แถววันที่, Footer, disclosureทุกTab/ข้อความเดิม/เหตุผลบังคับ และช่องแก้ไขดอกเบี้ยที่1366×768,768×1024,390×844ไม่overflowและเลื่อนถึงหมายเหตุได้ ตรวจSyntaxผ่าน; transactions unit78กรณีผ่าน Browser flowเดิมบันทึก/ส่วนลด/ยกเว้น/ดอกเบี้ย/ยืนยัน/แก้ไข/Summary PNG/Download/Clipboardผ่าน ไม่มีBrowser Console Error ใช้ฐานชั่วคราว ไม่ปรับข้อมูลร้าน
- เงื่อนไขไม่scrollหมายถึงรายการปกติและCardแบบอ่านอย่างเดียวบนDesktop; Mobileและส่วนเพิ่มเติมที่ยาวยังเลื่อนได้ตามพื้นที่ ไม่รับรองNo Scrollทุกกรณีด้วยการตัดเนื้อหา
- ผล regression ครบชุด `node --no-warnings --test tests/*.test.js`: ผ่าน129กรณี ไม่มีล้มเหลว

### Realistic Test Data และ Clean Customer Due Column (2026-12-09)

- Fixture เวอร์ชันแสดงผล2 ใช้ชื่อไทยสมมติ20ชื่อและสินค้าไม่มีวงเล็บทดสอบ แยก Scenario/Batch เป็น JSON metadata คงทุกcase/ราคา/วันที่/จำนวนเงินเดิม มี legacy fixture สำหรับยืนยัน signature และใช้ operation idempotency เดิม ไม่ต้องนำเงินเข้าใหม่เพื่อแก้ชื่อ
- เพิ่ม scripts/manage-test-data.cjs: preview/refresh/removeแบบofflineพร้อมBackup/Audit ตรวจprovenanceและความสัมพันธ์ ข้อมูลไม่ยืนยัน, is_test_data=false หรือ masterใช้ร่วมกับproductionไม่ถูกเปลี่ยน/ลบ การremovecopyข้อมูลที่เหลือไปฐานใหม่โดยไม่ข้าม immutable triggers ไม่เพิ่มschemaหรือbusinessAPI
- Customer List ใช้ customerDueCellMarkup แสดงวัน/ขาดส่ง ไม่มีขั้นต่ำหรือmetaว่างในกรณีปกติ คง7คอลัมน์/Theme/Icons ข้อมูลขั้นต่ำยังอยู่ใน Contract/Detail/QuickPayment/กฎเดิม วิธีใช้ [test-data/README](../test-data/README.md)
- ปรับชุดที่ใช้งานแล้วเฉพาะ21สัญญาที่ตรวจ signature: ลูกค้า20ราย/สินค้า5รายการ/สัญญา21รายการ รวม46 record updates พร้อมAuditและBackup data/backup-before-test-refresh-2026-12-09T09-06-05-853Z-7d0271a5.sqlite ไม่ reset/reimport ข้อมูลเงิน ตรวจ hash ธุรกรรม773/Override3/Policy1/Assessment5/Users1 และ financial fields ของ21สัญญาตรงเดิมทั้งหมด integrity_check=ok ข้อมูล production ไม่ยืนยันหรือใช้ master ร่วมจะไม่ถูกเปลี่ยน
- ไฟล์: test-data/crm-demo-suite.json, legacy/crm-demo-suite-v1.json, scripts/import-test-data.cjs, scripts/manage-test-data.cjs, customer-payments.js, index.html, tests/test-data-tools.test.cjs, tests/transactions.test.js, tests/interest-browser.cjs และเอกสารที่เกี่ยวข้อง Browser ผ่านชื่อไทย/ซ่อนmetadata/7คอลัมน์/ไม่มีขั้นต่ำทุกfilter/ค้นหา/ContractDetail/Behavior และresponsive1440/390 รวม flowเดิม Desktop/Mobile/PNG/Clipboard ไม่มีConsoleErrorในflowที่ทดสอบ ตรวจภาพแล้ว
- Node unit/API/VM รวม164ข้อผ่าน (รวมเครื่องมือข้อมูล7ข้อ), syntax3ไฟล์ผ่าน และหลังปรับข้อมูลจริง previewซ้ำได้updates=0 แสดงว่าไม่เปลี่ยนซ้ำ ไม่มีschema/businesslogicเปลี่ยน

### ล้างข้อมูลเก่าและเตรียมชุดทดสอบนำเข้า (2026-12-09)

- ผู้ใช้สั่งล้างข้อมูลเก่าและขอไฟล์ชุดใหม่พร้อมวิธีนำเข้า ล้าง active business database โดย offline rotation หลังสำรองครบชุด คงผู้ใช้1บัญชี/password hash/สิทธิ์เดิมทุกค่า ล้างsessionให้เข้าสู่ระบบใหม่ ธุรกิจ/Auditเก่ายังอยู่ในBackup/Archive ไม่ข้าม trigger ลบประวัติ
- ก่อนล้างมีสินค้า15/ลูกค้า20/สัญญา20/ธุรกรรม73 หลังล้างสินค้า/ลูกค้า/สัญญา/ธุรกรรม/overridesเป็น0 ตรวจusersตรงBackupทุกค่า integrity_check=ok Schema3เดิม Serverเปิดใหม่แล้ว ยังไม่ได้นำเข้าข้อมูลใหม่ในฐานใช้งาน เพื่อให้ผู้ใช้เริ่มจากฐานว่าง
- Backup: data/backup-before-clean-2026-12-09T08-35-42-708Z-7ce6e78a.sqlite; เก็บฐานต้นฉบับอีกชุดเป็น crm-before-clean-ชื่อเวลาเดียวกัน
- เพิ่ม test-data/crm-demo-suite.json (20ลูกค้า/21สัญญา/5สินค้า มีประวัติ5ปี/ดอกเบี้ย/ส่วนลด/Override/หลายสัญญา), scripts/import-test-data.cjs และ scripts/reset-business-data.cjs พร้อม [วิธีใช้](../test-data/README.md) ไม่มีauto-seedหรือMigration
- ทดสอบ4ข้อผ่าน (เครื่องมือใหม่3+append mockเดิม1) ครอบคลุมวันสิ้นปี/leap day, API import/การคิดดอกเบี้ยจริงในชุดทดสอบ/waiver/override, resumeไม่เพิ่มเงินซ้ำ, ปฏิเสธข้อมูลอื่น, offline/live-lock/confirm, Backup/Audit/Users/password persistence และ reset Scope Syntax2ไฟล์ผ่าน ไม่เปลี่ยนสูตรการเงิน/Source UI

### Payment Behavior Analysis Dashboard (2026-12-09)

- เพิ่มปุ่มพฤติกรรมการส่งยอดในหัว History หน้าลูกค้าและ popup 880px: Customer/Contract picker, Net circular, on-time gauge, KPIขาดส่ง3ช่อง และ Bar/Line trend ตามช่วงภาษาไทย/Custom Calendar แยก filter เฉพาะกราฟ คง lifetime KPI
- Pure core วิเคราะห์เงินจริงครบชุด/ปฏิทินเดิม/overdue overrides ไม่ใช้15แถวหรือpagination ไม่นับ cashซ้ำรอบ ไม่เพิ่มขั้นต่ำ ยืนยันตามผู้ใช้ให้งวดวันนี้รอสิ้นวันถ้ายังไม่ชำระ ไม่เดา target30%จากชื่อประเภท และไม่เดาวันที่ของ override ที่ระบุได้เพียงยอดรวม
- เพิ่ม cache/version/generation guard และ native SVG ไม่เพิ่ม dependency/Schema/Business Logic/คะแนน/เกรด/การอนุมัติรับเครื่อง อัปเดต override reference เพื่อข้าม replay ที่ไม่จำเป็นพร้อม parity test รายละเอียดและไฟล์ที่ [payment-behavior.md](payment-behavior.md)
- Node unit/API/VM รวม157ข้อผ่าน รวม analytics12ข้อและ parity เดิม Syntax4ไฟล์ผ่าน Browser Edge/SQLiteชั่วคราวผ่าน entry/contract picker/ทุกdate filter/validation/Bar-Line/keyboard-tap tooltip/KPIไม่ตามfilter/cache invalidationหลังOverride/1701receiptsหลายปี/Empty State/Responsive1440/1280/768/390 และ flowเดิม PNG Download/native Clipboard ไม่พบ ConsoleError ใน flow ที่ทดสอบ ตรวจภาพ Desktop/Mobile จาก screenshot แล้ว
- สำรอง data/backup-before-payment-behavior-20261209.sqlite ก่อนเปิดใช้ เปรียบเทียบ hash หลัง restart: products15/customers20/contracts20/transactions73/policies0/overrides0 ตรงเดิมทุกแถว Schema3ไม่เปลี่ยน integrity_check=ok ไม่ทดสอบเพิ่ม/แก้/ลบบนข้อมูลร้านจริง

### Editable Overdue Row และ Persistent Overrides (2026-12-09)

- เพิ่ม Pencil/Trash/Compact Editor/เหตุผล/คืนค่าระบบให้แถวขาดส่ง คงแดงอ่อนและแยกการแก้ข้อมูล ร้านยกเว้น และ void ใช้ central display ของ History/PNG เดิม พร้อมสถิติดิบและหลังปรับ
- Migration 3 เพิ่ม overdue_overrides แยกจาก financial transactions พร้อม API permissions/revision/reference/atomic audit ตรวจย้อนหลังเปลี่ยนช่วงเป็น needs_review ไม่ apply ค่าเก่าสู่ช่วงใหม่อัตโนมัติ ไม่เปลี่ยนเงินจริง/เงินต้น/ยอดสุทธิ/หนี้/ดอกเบี้ยที่บันทึก
- โค้ดเดิมยังไม่มี History pagination จึงเพิ่ม 20/50/100 ใน Customer/Contract Detail; PNG ยังคงกลุ่มล่าสุดไม่เกิน15แถว อ่านขอบเขต โครงสร้าง ความสัมพันธ์ และการจัดสถิติ interest-only ที่ [overdue-overrides.md](overdue-overrides.md)
- ตรวจ syntax 10 ไฟล์ผ่าน และ Node unit/API/VM รวม145ข้อผ่าน Browser Edge/SQLiteชั่วคราวผ่าน edit/void/waive/restore, financial invariance, History/Summary/สถิติ, pagination20/50/100, responsive1440/1280/768/390 พร้อม flowเดิม PNG Download/native Clipboard ไม่พบ ConsoleError ใน flow ที่ทดสอบ
- สำรอง data/backup-before-overdue-overrides-20261209.sqlite ก่อนเปิดใช้ Migration 2→3 แล้วเทียบ hash ทุกแถว: products15/customers20/contracts20/transactions72/policies0 ตรงเดิมทั้งหมด integrity_check=ok ตาราง override เริ่มว่าง ไม่ทดสอบแก้/ลบบนข้อมูลร้านจริง

### Unified Transaction Display และ Independent Management (2026-12-09)

- History/PNG ใช้ buildTransactionDisplayRows/TransactionDisplayCore เดียวกัน ASC แยก overdue/interest/payment/discount/promotion/waiver History มี 5 คอลัมน์พร้อมรายละเอียดผ่านคลิก/คีย์บอร์ด PNG คง Header/4 คอลัมน์ เลือก 15 แถวล่าสุดทั้งกลุ่มจากหนี้เต็ม
- เพิ่ม transaction-management ฝั่งหน้าเว็บและ backend สำหรับแก้/ยกเลิก fee แยกจาก gross cash พร้อม impact preview/ยืนยัน token/revision, roles, atomic reallocation และ audit/void การลบ cash ที่มี fee คง noncash anchor ID เดิม ไม่ลบหนี้ตามไปด้วย ไม่เปลี่ยน SQLite schema หรือ migrate เงินเก่า
- คงสูตรการเงิน/ดอกเบี้ย/Payment Gap รายละเอียดและข้อจำกัด [Transaction Display](transaction-display.md) การจัดสรรที่ไม่ปลอดภัยปฏิเสธและ rollback
- ตรวจ Node unit/API/VM รวม 138 ข้อผ่าน และ syntax ไฟล์ที่เปลี่ยนผ่าน Browser Edge/SQLite ชั่วคราวผ่าน keyboard detail, fee edit/void, impact confirmation, cash edit, financial refresh, Responsive 1440/1280/768/390, PNG Preview/Download และ native Clipboard pixels ตรงกัน ไม่พบ Console Error ใน flow ที่ทดสอบ
- สำรองฐานข้อมูลก่อนเปิดใช้และตรวจ hash ทุกแถวหลัง restart: products 15/customers 20/contracts 20/transactions 71/policies 0 ตรงเดิมทั้งหมด schema 2 และ integrity_check=ok ไม่ทดสอบแก้/ลบข้อมูลร้านจริง

ใช้วันที่ `YYYY-MM-DD` ตาม Asia/Bangkok เพิ่มรายการใหม่ด้านบนของรายการที่เสร็จแล้ว ระบุเฉพาะงานที่ทำจริง ไม่ถือว่าบันทึกนี้เป็นการอนุมัติงานใหม่

## ยังไม่เผยแพร่

### ประวัติรายการ ASC และหนี้คงเหลือตรงกับภาพสรุป (2026-12-09)

- สาเหตุยอดต่าง: ประวัติเดิมอ่าน principal_remaining_after เฉพาะเงินต้น แต่ PNGรวมดอกเบี้ยค้าง รับเงินจริง120ตัดดอกเบี้ยจากหนี้122.50จึงเหลือเงินต้น9800+ดอกเบี้ย2.50=9802.50 ไม่ใช่9800
- แยก replay เดิมเป็น contractStatementGroups ให้ History/PNG ใช้ร่วมกัน คงทุกtransactionในHistory เปลี่ยน HistoryในCustomer/Contract Detailเป็นASCวัน/เวลา/numeric ID ล่าสุดอยู่ล่าง คง6คอลัมน์ เปลี่ยนหัวเป็นดอกเบี้ยรับจริง/หนี้คงเหลือ พร้อมtooltipแยกเงินต้นและดอกเบี้ยค้าง และnoteเพิ่มหนี้ดอกเบี้ยจากrecordจริง ไม่สร้างแถวธุรกรรมใหม่หรือแก้ข้อมูลเงิน
- Sourceแก้ customer-payments.js/transaction-summary.js พร้อม tests/เอกสาร ไม่แก้Backend/Schema/สูตร/ProfileCard/Reports/Milestone ภาพPNGยังคง4คอลัมน์/กลุ่ม15แถว/ยอดและรูปแบบเดิม ตารางการชำระเงินGlobalคงลำดับเดิม ขอบเขตASCคือประวัติในหน้าลูกค้า/สัญญา
- Node78ข้อผ่าน เพิ่มcase122.50/รับ120/เหลือ9802.50, discount/waiver, source snapshotเก่าไม่ทำยอดผิด, numeric tie-order, History20รายการขณะPNG15และrenderไม่แก้data BrowserCustomer/Contract historyASC/ยอดตรงPNGผ่าน พร้อมflowเดิม Payment/approval/Report/Excel/Responsive/PNG Download/native Clipboard ไม่มีConsoleErrorในflowที่ทดสอบ Syntax2ไฟล์ผ่าน HTTPให้บริการโค้ดใหม่แล้ว ไม่เขียนข้อมูลร้าน

### Customer Detail — Installment Product Card อ่านง่ายและข้อมูลครบ (2026-12-09)

- เปลี่ยนเฉพาะ Card สินค้าผ่อนใน profileBlock: ชื่อสินค้า22/20px, ตัวเลขหลัก28px4ช่อง, Purple Net/%สุทธิ, Bar9pxไม่ซ้ำเปอร์เซ็นต์, Breakdownพื้นเทา3ช่อง20px และเงื่อนไข6ช่อง14/16px มีรอบ/วันส่ง/ขั้นต่ำ/เริ่ม/ครบกำหนด/ระยะเวลา พร้อมวันและงวดขาดส่งตามEngineเดิม Desktop4/3/3คอลัมน์ Mobile2คอลัมน์ Padding24/20px Gap16/12px ไม่มีFixed Height
- ดินสอใช้ฟอร์มแก้ไขเดิม เลือกสัญญาที่กดตรงเมื่อมีหลายสัญญา คงMilestoneเดิมและข้อมูลHeaderครบ แยก renderer เฉพาะ compact/customer mode, financialProgressMarkup optionซ่อนเปอร์เซ็นต์เป็นoptionalคงdefaultเดิม CSS scope Customer Detail เท่านั้น
- Sourceแก้ contract-financial-ui.js และ ui-theme.css; เพิ่ม/ปรับ tests/transactions.test.js และ tests/interest-browser.cjs พร้อมเอกสาร ไม่แก้ index.html/crm.js/customer-payments.js/contract-financial-core.js หรือ Backend/Schema/สูตร/Payment Gap/Transaction Summary/Profit Report ในงานนี้
- Node76ข้อผ่าน รวม markup escaping, Net140%โดยBar100%, หนี้จริงไม่หาย, renderไม่แก้ข้อมูล และแยกContract Detail Browser1440/1280/768/390ผ่าน ตรวจขนาดFontจริง/grid/overflow/เลือกสัญญาด้วยดินสอ/focus/วันส่งweeklyและmonthly/ขาดส่งเป็นงวด/ปุ่มMilestoneตามสัญญา พร้อมflowPayment/approval/Summary/Reports/XLSX/nativePNG/Clipboardเดิม ไม่มีConsoleErrorในflowที่ตรวจ ตรวจภาพDesktop/Mobileจริงแล้ว ทุกธุรกรรมทดสอบอยู่ในSQLiteชั่วคราว ไม่เขียนข้อมูลร้าน

### Contract Financial Summary และ Profit Analysis (2026-12-08)

- ผู้ใช้ยืนยันใช้เงินจริงรวมเป็น Total Payment สูตร Net=Cash−Discount+RecordedInterest ตัวอย่าง18700/75.1%/กำไร7457ผ่าน คง cash/principal/debt/สถานะสัญญาแยก ใช้ net progress ทุกจุดและ milestone พร้อมอธิบายสมมติฐาน ไม่เปลี่ยนยอดหนี้หรือภาพสรุป
- เพิ่ม contract-financial-core.js / contract-financial-ui.js / server/profit-report.js ใช้สูตร cents กลาง มี grouped ledger/cache ไม่คำนวณ ledger ทั้งหมดซ้ำต่อแถว Cardลูกค้า4ข้อมูล Desktop4/Mobile2×2 รายงาน9คอลัมน์/ตัวกรอง/เรียงลำดับ/รายละเอียด/Excel XLSXจริง คง Contract Center/Quick Payment/Manual Card approval/ภาพ PNG เดิม
- เพิ่มสิทธิ์ financials ให้Admin/Manager ตรวจ Backend และ redact cost จาก state/session/login/mutation ของCashier/Viewer Snapshotต้นทุนใหม่เก็บ4องค์ประกอบจาก Server ป้องกันแก้ย้อนหลัง ต้นทุนเก่าที่ไม่ทราบเป็นnull/ข้อความ ไม่ตั้ง0 ไม่รวมสัญญาที่ต้นทุนไม่ครบในกำไรรวม ไม่เพิ่มSchema/ตารางหรือbackfill
- แก้ index.html, ui-theme.css, crm.js, customer-payments.js, server/app.js, server/auth.js, overdue-interest.js (reuse grouped ledger เท่านั้น) และ tests/docs/.gitignore สำหรับartifact ใหม่ ไม่แก้ payment-gap-core.js, สูตรInterestCore หรือ transaction-summary.js ในงานนี้
- Node126ข้อผ่าน รวมfinancial core7/server permission+snapshot/Document Generator6 และชุดเดิม ปรับassertionsเปอร์เซ็นต์รุ่นเดิมตามสูตรใหม่ BrowserPayment/Summary/Report/Detail/filters/Responsive1440/768/390 ผ่าน พร้อมdownloadXLSXจริง/PNGตรงPreview/nativeClipboardพิกเซลตรง ไม่มีConsoleErrorในflowที่ทดสอบ XLSXเปิดอ่านด้วยopenpyxlได้ Syntax8ไฟล์ผ่าน ไม่ได้ทดสอบแอปExcel/LINEจริง รายละเอียด [contract-financials.md](contract-financials.md)
- สำรอง SQLite/รีสตาร์ตโค้ดใหม่แล้ว Health/asset200 และ authorized report/XLSX ใช้งานได้ ตรวจ hash ทุกแถวของ68ธุรกรรม/20สัญญา/15สินค้าเท่าก่อนอัปเดต รวม scalar/breakdown snapshots เดิม integrity_check=ok ไม่บันทึกรายการทดสอบลงข้อมูลร้านในงานนี้

### เพิ่มลูกค้าทดสอบใหม่10ราย โดยคงข้อมูลเดิม (2026-12-08)

- ผู้ใช้เลือกเพิ่มใหม่แทนการแทนที่ จึงสำรอง SQLite ก่อนเพิ่มลูกค้า9101–9110/สัญญาC011–C020/27รายการตัวอย่าง ผ่าน API เดิม รวมข้อมูลลูกค้าเป็น20ราย ไม่ลบหรือแก้ยอดรายการเดิม
- มีกรณีถึงกำหนดวันนี้, ขาดส่ง1/3วัน, ดอกเบี้ย246.25รอยืนยัน, ยืนยันแล้วรับ500ตัดดอกเบี้ยก่อน, รับ100เหลือดอกเบี้ย146.25, ดอกเบี้ย0, ส่วนลด/ปิดยอด, รายสัปดาห์ และรายเดือนสิ้นเดือน ชื่อและหมายเหตุระบุข้อมูลทดสอบ ไม่มี Active Policy ใหม่
- เพิ่ม scripts/add-mock-scenarios.cjs และ tests/mock-scenarios.test.cjs ใช้ค่าอ้างอิง/Allocation Order จาก Core config เดิม ตัดการสร้างซ้ำด้วย idempotency ต่อชุด/ลูกค้า/รายการ รองรับรันซ้ำเพื่อทำชุดเดิมให้ครบ ไม่เพิ่ม UI/Dependency/Schema หรือแก้ Business Logic
- Integration test1กรณีผ่าน: เพิ่ม10รายและ27ธุรกรรม/รักษารายการเดิม/ฐาน19700-ขาดส่ง1วัน/รับ500ตัดเงินต้น253.75/ค้าง146.25/ปิดยอด/รันซ้ำไม่เพิ่มยอด ตรวจ syntaxผ่าน และตรวจฐานที่ใช้งานจริงเทียบ SQLite Backup ว่าแถวธุรกรรมเดิมตรงกันทุกฟิลด์ พร้อม integrity_check

### ยืนยันดอกเบี้ยจาก Overdue Card รายรายการ (2026-12-08)

- ตามผู้ใช้ขอ ใช้ค่าที่แสดงในการ์ดเดิมและเพิ่มปุ่ม “ยืนยันดอกเบี้ย”/สถานะ “ยืนยันแล้ว” อนุมัติร่างเฉพาะ receipt ไม่เขียนบัญชีจนกดบันทึก เปลี่ยน4ค่า/เหตุผล/ลูกค้า/สัญญา/วันเวลาแล้วต้องยืนยันใหม่ Cancel คืน snapshot ดอกเบี้ย0ไม่ต้องยืนยัน
- ผู้ใช้เลือกตัดดอกเบี้ยก่อน เพิ่ม default กลาง interest_first สำหรับการยืนยันใหม่ ตัวอย่างรับ500 ดอกเบี้ย246.25 ตัดเงินต้น253.75 สัญญาที่มี Policy อยู่แล้วรักษาลำดับและข้อจำกัดเดิม
- Backend เพิ่ม manual_card approval เฉพาะ Admin เมื่อไม่มี Active Policy เก็บผู้ยืนยัน/เวลา/สูตร/ลำดับใน interest_records snapshot เดิม ไม่สร้าง Policy ทั้งระบบ ตรวจวันจริง/ฐานเงินต้น/สูตร/เหตุผล/ยอดเกิน/ซ้ำ/สิทธิ์ ขณะบันทึกพร้อม cash/audit แบบ atomic ไม่ข้ามข้อจำกัดของ Active Policy และไม่เปลี่ยน Payment Gap/สูตร/PNG renderer/ข้อมูลย้อนหลัง
- แก้ editable-interest.js, backend-client.js, interest-booking-core.js, interest-core.js, server/finance.js, ui-theme.css และ tests/เอกสาร ไม่เพิ่มหน้า Modal Dependency หรือตาราง Database
- ทดสอบ Backend เพิ่มตัวอย่าง19700/246.25/500, สิทธิ์Cashier/การปลอมคำขอ, วัน/ฐาน/สูตรเกิน, zero, note-only, idempotency และดอกเบี้ยซ้ำเมื่อรับเฉพาะดอกเบี้ย Browser ตรวจปุ่มจริง/แก้แล้วล้างยืนยัน/เปลี่ยนวันเวลาในรายการเดิม/Summary แถวดอกเบี้ย/cash/zero/Reload/รายงาน/Milestone/PNG Download/native Clipboard ที่1366/1920/768/390 ไม่มี Console Error ใน flow ที่ทดสอบ
- ผลรวม Node111ข้อผ่าน (transactions75/server20/core8/card4/runtime-lock4) Syntax7ไฟล์ผ่าน ตรวจภาพ Desktop จริง สำรอง SQLite/รีสตาร์ตแล้ว Healthผ่าน/integrity_check=ok จำนวน37ธุรกรรมและยอด cash/principal/interest ตรงก่อนรีสตาร์ต ไม่สร้างธุรกรรมทดสอบหรืออนุมัติรายการจริงของร้าน

### ยอดรับรวม / Recorded Interest / Summary Display Rows (2026-12-08)

- Payment Popup กรอกเงินจริงครั้งเดียว Footer เหลือยอดรับจริง ไม่บวก Card อัตโนมัติ คง Pencil4ช่อง/0/Manual Override/Sticky Footer
- เพิ่ม interest-booking-core.js, recorded contract mode และ interest_records ใน transaction JSON เดิม แยกหนี้ดอกเบี้ยจากรายรับ/เงินต้น เพิ่มเฉพาะเงื่อนไขที่อนุมัติและมีลำดับตัดชัดเจน รองรับทั้ง principal_first/interest_first ไม่มีเงื่อนไขครบยังรับเงินต้นได้และแจ้งไม่เพิ่มดอกเบี้ย ไม่อนุมัติ Policy ร้าน
- Backend ตรวจวงเงิน/ฐานเดิม ป้องกันหนี้ซ้ำ gap/กดซ้ำ Atomic receipt+record+audit เก็บ policy/terms snapshots ตรวจ backdate conflict รักษา note-only/cash เก่าและ review token/Revision/tombstone ก่อนแก้ลบ ไม่ migrate บัญชีดอกเบี้ยเดิมที่มีเงื่อนไขหรือยอดอยู่แล้ว ไม่เพิ่ม schema/table/dependency
- Summary สร้างขาดส่ง/ดอกเบี้ยจริง/รับเงินเป็นกลุ่ม ขาดส่งแดงอ่อน ดอกเบี้ยติดลบเพื่อเพิ่มหนี้ ส่งยอดคือเงินจริง ยอดเหลือคือหนี้รวม Replay เต็มก่อนเลือกกลุ่มล่าสุดไม่เกิน15แถว คง Header/discount wrap/Blob export เดิม
- แก้ index.html, backend-client.js, editable-interest.js, overdue-interest.js, interest-core.js, transaction-summary.js, server/finance.js, server/app.js; เพิ่ม helper และปรับ tests/เอกสาร ไม่แก้สูตรดอกเบี้ย/Payment Gap/Quick Amount ranking/Customer List/Milestone/Document Generator
- Node108ข้อผ่าน (transactions75/server17/core8/card4/runtime-lock4) รวมตัวอย่าง8แถวและการเงินสองลำดับ Edge1366/1920/768/390ผ่าน: approved debt/cash/zero/unapproved, Save/Reload/report/discount/Milestone/Backup, Preview/Download SHA-256 ตรงกัน และ native Clipboard pixels ตรง Preview พร้อม Toast ไม่มี Console Error ใน flow ที่ตรวจ ใช้ DB ชั่วคราว ไม่ได้ทดสอบ LINE จริง
- ตรวจ syntax JavaScript11ไฟล์ผ่าน ตรวจภาพ PNG จริงแล้ว สำรอง SQLite และรีสตาร์ต Server เพื่อโหลดโค้ดใหม่ Health/asset200/integrity_check=ok ตรวจ10สัญญา/34ธุรกรรมและยอด cash/principal/interest ตรงก่อนรีสตาร์ต ไม่เพิ่มรายการทดสอบหรือ Active Policy ลงข้อมูลร้าน

### Payment Popup — ยืนยันยอดรวมครั้งเดียว (2026-12-08)

- นำ Checkbox ยืนยันรับดอกเบี้ยและ temporary confirmed state ออก ใช้ “บันทึกและสรุปรายการ” เป็น Submit/ยืนยันเจตนาครั้งเดียว ส่ง confirmation flags เดิมเฉพาะตอนบันทึก ไม่เพิ่ม Model หรือผ่อน Backend validation
- Footer คำนวณเงินต้น/ดอกเบี้ย/ยอดรวมจากข้อเสนอแบบ Real-time รวมขณะแก้ไขและยอด0 โดยเงินต้นคงเหลือยังลดเฉพาะ principal; ไม่ลง ledger จน Backend ยอมรับทั้ง transaction
- Pencil/สี่ช่อง/Manual Override/คืนค่า/ยกเลิกเดิมคงอยู่ ปุ่ม Editor เปลี่ยนเป็น “เสร็จสิ้น” สำหรับกลับ Read-only แบบไม่บังคับ กด Save จาก Editor โดยตรงได้ Backend error ปรากฏเมื่อกดบันทึกและแนะแก้เป็น0 ไม่บังคับยืนยันดอกเบี้ยอีกชั้น
- แก้ editable-interest.js/backend-client.js/customer-payments.js/ui-theme.css และ Browser regression/เอกสาร ไม่แก้ server/interest-core/interest-card-core/สูตร/Payment Gap/Schema/Transaction Summary
- Node transactions73 + interest-server12 รวม85ข้อผ่าน Edge1366/1920/768/390 ผ่าน: ดอกเบี้ยจริงที่อนุมัติบันทึกด้วยSaveเดียว/Backendปฏิเสธยอดไม่อนุมัติโดยไม่มี receipt และยังเปิดฟอร์ม/แก้0แล้วSaveตรงจากEditor/ยอดรวมทันที/ไม่ซ้ำ/Reload/Backup/PNGและClipboardพิกเซลตรง ไม่มี Console Error ใน flow ที่ตรวจ Card Desktop/Tablet เท่ากัน155.9px ลดจาก179.8pxตามfixtureโดยไม่กำหนดความสูง

### Compact Transaction Summary Image — ล่าสุด15รายการ (2026-12-08)

- แก้ Source เฉพาะ transaction-summary.js คงหัวลูกค้า9บรรทัดและตาราง4คอลัมน์ Payment แสดงวันเวลา DD/MM/YYYY HH:mm บรรทัดเดียว ส่วนลด/โปรโมชั่น discount ใช้ staff note จริงแทนเวลา fallback “ส่วนลด” เมื่อว่าง ส่งยอดไม่มีประเภทต่อท้าย ธนาคารส่วนลดเป็น “-”
- ใช้ TRANSACTION_SUMMARY_CONFIG.MAX_SUMMARY_ROWS=15 กลางจุดเดียว เรียงผ่าน contractLedger เดิม คำนวณ balance ทุก transaction ก่อน slice15รายการท้าย แสดงเก่าไปใหม่ ไม่เปลี่ยน timestamps/model/history หรือเงินต้นจริง
- ตารางใช้36/18/24/22%, line30/paddingบนล่าง6 และ middle baseline ลดความสูงแถว ไม่เติม row ว่าง แบ่งหน้าเฉพาะข้อความยาวจำเป็น รายละเอียดดอกเบี้ยรับจริง/ยอดรวมย้ายไปใต้ช่องทางเพื่อให้ส่งยอดเป็นตัวเลขล้วน รักษา noncash adjustment ตามเดิม
- Node73ข้อผ่าน (รวม limit15/config10/full-ledger balance/tie-order/discount note/Thai continuation/Canvas alignment); Edge Headless1366/1920/768/390 และ flowเดิมผ่าน ตรวจภาพ15รายการหน้าเดียวแล้ว ดาวน์โหลด PNG เทียบ SHA-256 ตรง Preview และ native Clipboard PNG พิกเซลตรง Preview พร้อม Toast ไม่มี Console Error ใน flow ที่ตรวจ
- ปรับ tests/transactions.test.js/tests/interest-browser.cjs และเอกสาร ไม่แก้ customer-payments.js/Backend/สูตรดอกเบี้ย/Payment Gap/ส่วนลด/Milestone/Document Generator ในงานนี้ ไม่ทดสอบ LINE บนอุปกรณ์จริง

### ยืนยันสูตรยอดแนะนำดอกเบี้ยรายวัน (2026-12-08)

- ผู้ใช้ระบุสูตรยอดคงเหลือ ×1.25%×วันขาดส่ง จึงเพิ่ม referencePeriod='daily' ใน config กลาง interest-core.js และให้ interest-card-core.js ใช้เป็นค่าแนะนำเมื่อสัญญายังไม่มีอัตรา/รอบที่ยืนยันไว้ ไม่หาร7หรือ30 และไม่ตั้ง Active Policy ให้เอง
- ตัวอย่าง14,900บาท/50วันได้9,312.50 ตรวจด้วยหน่วยสตางค์และ engine เดิม คงอัตรา/รอบที่อนุมัติใน snapshot สัญญาเดิม ไม่แก้เงินต้น/Payment Gap/transactions เดิมหรือเงื่อนไขรับเงินจริง
- interest-card4 + interest-server12 รวม16ข้อและ Browser1366/1920/768/390 ผ่าน การแก้ manual/0/ยืนยัน/วันที่/receipt/summary/reload/ส่วนลด/Backup และกรณีไม่อนุมัติยังบล็อกยอดรับจริง ไม่พบ Console Error ใน flow ที่ตรวจ ปรับชุดทดสอบ/เอกสารให้ตรงค่ารายวันปัจจุบัน

### Compact & Minimal Summary Cards ใน Payment Popup (2026-12-07)

- แก้เฉพาะ customer-payments.js/editable-interest.js/ui-theme.css: Customer Card แสดงชำระแล้ว/คงเหลือสองคอลัมน์ เปลี่ยน Label เป็น “ชำระแล้ว” ตัด Badge/กำหนดจาก Card และยกเลิกพื้นที่ auto margin เหนือ Progress
- Overdue Read-only มี Warning/Pencil, วันและดอกเบี้ย24px สองคอลัมน์ อัตรา/ฐานบรรทัดเดียว ส่วน input เดิมอยู่ Grid2×2 เฉพาะ Edit Mode; Manual marker/ยืนยันรับจริงอยู่แถวกระชับ คง reset/confirm/cancel/manual override พร้อมคืน focus
- ไม่แสดงข้อความรอยืนยัน/ประมาณการ/เทคนิคค้างไว้ ยังคงตรวจเงื่อนไขเดิม เมื่อกดยืนยันยอดที่ไม่ผ่านจะแสดง Validation และไม่ยอมรับค่า ไม่เปลี่ยน formula/config1.25/Payment Gap/Data Model/Backend/Smart Quick Amount/ภาพสรุปหรือ Footer
- Desktop ใช้50:50/align stretch/ความสูงตามเนื้อหา ไม่ตั้ง fixed/min-height บน Card มือถือซ้อน อ่านได้ ไม่มี horizontal overflow
- Node transactions71ข้อ, syntax/diff และ Edge Headless1366/1920/768/390 ผ่าน edit/manual/0/reset/date/unapproved/payment/summary/reload/Backup ไม่พบ Console Error ใน flow ที่ตรวจ วัด fixture บน Desktop/Tablet Cardเท่ากัน179.8px และตำแหน่ง primary numbers ต่างไม่เกิน8px ตรวจภาพ Desktop/Mobile แล้ว

### Editable Overdue Card และย้ายออกจากหน้า Policy Settings (2026-12-07)

- นำ UI ตั้งค่าดอกเบี้ย/Advanced/Mode/ประวัติ/สร้างเวอร์ชัน และปุ่มเปิด Policy จากรายละเอียดออก ไม่ลบ Policy เก่าหรือข้อมูลการเงิน Backend/API และสิทธิ์อนุมัติยังคงใช้ตรวจเงื่อนไขเดิม
- เพิ่ม interest-card-core.js/editable-interest.js ใช้ Overdue Card เดิม แก้วัน/อัตรา/ฐาน/ยอดผ่าน Pencil มี reset/confirm/cancel/เหตุผล/manual marker และยืนยันรับจริง ไม่เขียนทับยอด manual เมื่อเปลี่ยนสูตร Reset เมื่อเปลี่ยนลูกค้า/สัญญา/วัน/เวลา/ledger ที่เกี่ยวข้อง
- InterestCore.config.referenceRate เป็นจุดเดียวของค่าเริ่มต้น1.25 เพิ่ม estimate โดยใช้ fraction/denominator/rounding เดิม ไม่สมมติรอบอัตรา ข้อมูลไม่ยืนยันยังเรียกเก็บไม่ได้ Manual ไม่ข้ามฐานงวด/อัตรา/วัน/ยอดที่อนุมัติ ไม่เปลี่ยนเงินต้นจริงหรือ Payment Gap
- ย้าย input ดอกเบี้ยเดิมเข้า Card เพียงช่องเดียว Footer แยกเงินต้นคงเหลือและยอดรับรวมที่ยืนยัน พร้อม breakdown กระชับ ไม่เพิ่ม Card/Modal หรือช่องด้านล่าง
- เพิ่ม interest_calculation metadata ใน transaction JSON เดิม: Original/Adjusted Days, Original Balance/Base, Rate/Period, Calculated/Confirmed Interest, Manual/Reason, Principal/Total, Date/Time และผู้ยืนยันที่ Server สร้างเอง ไม่เพิ่ม schema/table หรือดอกเบี้ยจำลองใน ledger
- บันทึก positive interest ใหม่ต้องยืนยัน ป้องกันบันทึกซ้ำเหมือนเดิม ไม่เขียนเงินจริงเก่าทับเอง API/Audit ส่ง row หลัง replay เพื่อให้ metadata กำหนด/หมายเหตุตรง state ที่ Commit และ note-only edit รักษา snapshot เดิม
- แก้ index.html/ui-theme.css/backend-client.js/overdue-interest.js/interest-core.js/policy-settings-core.js/server/{app,finance,database}.js เพิ่มโมดูล Card/ชุดทดสอบและเอกสาร ไม่แก้ transaction-summary.js หรือ Document Generator ในงานนี้
- Node 105 ข้อผ่าน (71+8+4+12+4+6); Edge Headless 1366/1920/768/390 ผ่าน edit/manual/reset/cancel/0/date reset/unapproved blocking/reopen/payment/PNG/reload/reconciliation/discount/Backup ไม่พบ Console Error ตรวจภาพ Desktop/Mobile แล้ว ไม่ทดสอบ Clipboard ข้ามแอปซ้ำ
- สำรอง data/before-editable-interest-1796637169004.sqlite ก่อน restart ตรวจลูกค้า10/ธุรกรรม29/Policy0 เท่าเดิม ไม่สร้างหรือลบ Policy ให้อัตโนมัติ ดู editable-interest.md สำหรับขั้นตอนปัจจุบัน

### แก้ Server เปิดไม่ได้จากล็อกค้าง (2026-12-07)

- ตรวจพบไฟล์ data/server.lock อ้าง PID เดิมที่หยุดแล้วและ API ไม่ได้ทำงาน เพิ่ม server/runtime-lock.js และปรับ server.js ให้กู้คืนเฉพาะล็อกของ Process ที่หยุดแล้วก่อนเปิดฐานข้อมูล ไม่ลบล็อกของ Process ที่ยังทำงาน/ไม่มีสิทธิ์ตรวจ/รูปแบบไม่ถูกต้อง
- ใช้ ownership token ในล็อกรุ่นใหม่เพื่อไม่ cleanup ล็อกคนอื่น และล้างล็อกเมื่อเริ่มระบบไม่สำเร็จหรือปิด Server ตามปกติ กรณีรันซ้ำแสดงข้อความพร้อม URL แทน EEXIST
- ตรวจ syntax และ tests/runtime-lock.test.js ผ่าน 4 กรณี: dead PID เดิม, live PID, malformed/เปลี่ยน token และเริ่มไม่ได้เพราะยังไม่มีผู้ใช้ ไม่แก้สูตรหรือข้อมูลการเงิน

### Lean Interest Settings และจัดการประวัติอย่างปลอดภัย (2026-12-06)

- หน้าหลัก “ดอกเบี้ยกรณีขาดส่ง” เหลือสวิตช์ อัตรา รอบ และวันที่ Desktop จัดสามช่องในแถวเดียวกัน ซ่อน Advanced/Preview/การอนุมัติ/ฐานรายงวดและประวัติเป็นค่าเริ่มต้น เปลี่ยนปุ่มเป็น “บันทึกการตั้งค่า” พร้อม dirty state และ Toast ไม่จองข้อความว่าง
- เพิ่ม interest-settings.js และ policy-settings-core.js ใช้ fingerprint ร่วม Frontend/Backend ป้องกันบันทึกค่าซ้ำโดยไม่เพิ่มเวอร์ชัน วันที่เดิมไม่เปลี่ยนเมื่อเปิดหน้า ส่วนรายการใหม่เริ่มวันนี้ โหลดข้อมูลอนุมัติเดิมกลับมาครบ โดย Server ยังอนุมัติ Active ตามสิทธิ์และเงื่อนไขเดิม
- ประวัติสี่คอลัมน์พร้อมจำนวนรายการ สถานะภาษาไทย Pencil/Trash/Lock และ Tooltip; รายการไม่อ้างอิงแก้ ID/Version เดิมได้ มี Audit ส่วนที่ถูกใช้ให้สร้างเวอร์ชันใหม่ ลบต้องยืนยัน ตรวจการอ้างอิงและ fingerprint ซ้ำใน transaction
- เพิ่ม server/policies.js และ migration-2.sql: Schema v2 รักษา triggers สำหรับสัญญา/transactions รวมที่ลบ/assessments/revisions และ Audit เดิม อัปเกรด v1 แบบ atomic ไม่ล้างข้อมูล ไม่เปลี่ยนสูตร Interest/Gap หรือ Flow รับชำระ/สรุป/รายงาน Backup/Restore รองรับ v1/v2
- แก้ index.html/ui-theme.css/backend-client.js/server/app.js/server/database.js/server.js พร้อมคู่มือ interest-settings.md และเอกสารที่เกี่ยวข้อง ไม่แก้ Interest Calculation Engine
- ตรวจ syntax/diff, Node 95 ข้อผ่าน (71+8+10+6) และ Edge Headless 1366/1920/768/390 ผ่าน toggle/dirty/no-op/edit/delete/confirmation/reload รวม regression Payment/PNG/Reports/Snapshots ตรวจภาพ Desktop/Mobile ไม่พบ Console Error ใน flow ที่ตรวจ
- สำรองฐานใน data/before-interest-settings-1796558067913.sqlite ก่อน restart และอัปเกรดเครื่องนี้เป็น v2 ตรวจลูกค้า 10/ธุรกรรม 29 เท่าเดิม พบ Policy 2 รายการ โดยรายการหลังซ้ำและไม่อ้างอิง จึงแสดงให้จัดการผ่าน UI แต่ไม่ได้ลบให้อัตโนมัติ ทั้งสองยัง Disabled

### ภาพสรุปเหลือ 4 คอลัมน์ (2026-12-06)

- นำคอลัมน์หมายเหตุออกจาก transactionSummaryCanvases และจัดความกว้างตารางใหม่เป็น วันที่/เวลา ส่งยอด ยอดเหลือ และธนาคาร Preview/Download/Copy ยังคงใช้ PNG ชุดเดียวกัน
- เก็บหมายเหตุและ auto remark ใน ledger/summary metadata และประวัติรายการตามเดิม หากมีดอกเบี้ยรับจริงยังแสดงเงินต้น ดอกเบี้ย และยอดรวมแยกบรรทัดในช่องส่งยอด ไม่แก้ยอดหรือ Business Logic
- ปรับ regression ของ Canvas ให้ตรวจว่าไม่มีหมายเหตุในภาพ แต่ข้อมูลยังอยู่ หลายหน้าครบทุกแถว และยอดเงิน/ดอกเบี้ยชิดขวา Node 71 ข้อผ่าน, syntax/diff ผ่าน และ Edge Headless login/payment/summary PNG/reload/settings ที่ 1366/1920/768/390 ผ่าน ไม่ทดสอบ Clipboard ข้ามแอปซ้ำในงานนี้

### ลูกค้าทดสอบ 10 คน และข้อความเชื่อมต่อ API (2026-12-06)

- เพิ่ม scripts/seed-mock-customers.cjs สำหรับนำเข้าข้อมูลตัวอย่างเมื่อข้อมูลธุรกิจว่างเท่านั้น ไม่เรียกอัตโนมัติตอนเปิดแอป และไม่ฝังรหัสผ่านในไฟล์
- นำเข้าผ่าน API เดิมตามคำขอผู้ใช้: ลูกค้าทดสอบ 10 คน คนละหนึ่งสัญญา สินค้า 5 รายการ ธุรกรรมทดสอบ 27 รายการ รวมส่วนลด ไม่เปิด Active ดอกเบี้ย วันที่อ้างอิง 2026-12-06 แบ่งเกินกำหนด 4 / วันนี้ 3 / ยังไม่ถึง 2 / ปิดแล้ว 1 สถานะจะเปลี่ยนตามวันจริง
- ข้อความ AGENTS ที่ระบุว่าโค้ดมีเฉพาะข้อมูลในหน่วยความจำไม่ตรงกับ server.js/API ที่เพิ่มตามคำขอก่อนหน้า งานนี้ใช้โค้ดและ API ที่มีอยู่ ไม่เปลี่ยนโครงสร้างหรือกฎธุรกิจ และไม่เพิ่มสัญญาซ้ำต่อลูกค้า
- แก้ backend-client.js ให้แสดง URL สำหรับเปิด Node Server เมื่อ API ส่งค่าว่าง/HTML แทนการแสดง JSON parser error จาก Live Server ตรวจกรณีค่าว่าง/HTML/JSON จริงแล้ว
- ตรวจ syntax, validation ของข้อมูลและสถานะทั้ง 10 คน และ Edge Headless regression ของ login/payment/summary/reload/settings ที่ 1366/1920/768/390 ผ่าน ไม่พบ Console Error ใน flow ที่ทดสอบ

### ปรับรหัสผ่านและเตรียมบัญชีเข้าใช้งาน (2026-12-06)

- ผู้ใช้ขอไม่บังคับ 12 ตัวอักษร จึงปรับขั้นต่ำเป็น 4 ตัวอักษรใน server/auth.js และฟอร์ม index.html พร้อมปรับ README/คู่มือให้ตรงกัน ไม่เปลี่ยน hashing, session หรือสิทธิ์
- สร้างบัญชีผู้ดูแลตามชื่อที่ผู้ใช้ระบุลง SQLite ในเครื่อง และเริ่ม Server ที่ 127.0.0.1:3000 โดยไม่ใส่รหัสผ่านใน Source Code หรือเอกสาร
- ตรวจ syntax, Server integration 7 ข้อ และทดสอบเข้าสู่ระบบผ่าน API จริง ไม่เปลี่ยนข้อมูลธุรกรรมหรือเปิด Active ดอกเบี้ย

### Persistent Overdue Interest — Node.js / SQLite / Users (2026-12-06)

- เพิ่มBackendโดยผู้ใช้ยืนยันให้ใช้Node.js+SQLite พร้อมusers/roles/login/HttpOnly session/CSRF/validationฝั่งServer ไม่มีรหัสผ่านสำเร็จรูป ค่าเริ่มต้นดอกเบี้ยDisabled/1.25%/รอบว่าง ไม่เปิดเงินจริงจากdefaultหรือimportedflags
- เพิ่มshared interest-core.js คิดจากเงินต้นรายงวดที่ผิดนัดซึ่งผู้ดูแลยืนยัน ใช้BigInt fractions/cents/actualmonth/leapyear/rateversions ไม่ใช้minimumหรือเงินต้นรวมแทนฐานกฎหมาย มีPolicy/ข้อมูลไม่ครบแล้วfailclosed
- ย้ายPaymentGap/calendarเดิมไปpayment-gap-core.jsใช้ร่วมbrowser/server Wrapper/cacheเดิมยังอยู่ regressionเดิม71ข้อผ่าน ไม่รวมส่วนลด/interest-onlyเป็นการกลับมาส่งยอดและไม่เพิ่มcatch-upminimum
- เพิ่มserver.js CLI และserver/{app,database,auth,finance,schema.sql}; SQLiteWAL/FULL/FK/CHECK/immutablepolicy/audit/assessment/revisions, softdelete, idempotency, Atomic Payment/Allocation/Audit และเวอร์ชันpolicyแยกสัญญา แก้ย้อนหลังที่ทำให้accruedเปลี่ยนต้องreviewtoken/เหตุผลก่อนAdjustment ไม่แก้cashเอง
- เพิ่มbackend-client.jsและUIlogin/ผู้ใช้/permission/SettingsAdvanced/ฐานรายงวด/paidinterest/footerbreakdown/adjustmentreview/auditpaging/Backup; hydrationอ่านSQLiteและเก็บarraysเป็นviewcache สมาร์ทยอดคงเลือกจากเงินจริงเงินต้นและMilestoneไม่รวมinterest/discount
- Hookเฉพาะเส้นทางsaveที่เกี่ยวข้องในcrm.js/customer-payments.js, actual/Sandbox branchในoverdue-interest.js, Actualinterest+total/Adjustmentnoteในtransaction-summary.js และDOM/stylesในindex.html/ui-theme.css ภาพCanvas/Download/Copyใช้pipelineเดิม ไม่เปลี่ยนcontract-documents.jsหรือนับงานเอกสารที่พักไว้ว่าเสร็จ
- มีPrototypeJSONexport/นำเข้าแบบreviewลงฐานว่างและรูปBlobแปลงเป็นDataURL ไม่ใช้LocalStorageเก็บการเงินจริง Backupดาวน์โหลดSQLiteจริงและCLI; Restoreตรวจintegrity/schema/เก็บฐานเดิมพร้อมWAL/ยกเลิกSessions
- Testsเพิ่มinterest-core8ข้อ, interest-server7ข้อ รวมกับtransactions71ข้อเป็น86ข้อ และชุดregressionเอกสารที่พักไว้อีก6ข้อ; Browserผ่านเงินจริงทดสอบ/centralapproval/newcontractsnapshot/initialdiscountAtomic/summaryPNG/principal-onlymilestone/reload/reconciliation/Backupที่1366×768,1920×1080,768×1024,390×844 ไม่พบruntime/consoleerrorในflowที่ตรวจ
- ยังไม่ตั้งบัญชีจริง/ย้ายข้อมูลร้าน/เปิดActiveร้าน/Deploy Productionให้ ไม่ใช้ผลทดสอบเป็นการอนุมัติกฎหมาย ต้องตรวจประเภทสัญญา/อัตรา/รอบ/ฐาน/ลำดับและข้อมูลเดิมจริง ติดตั้งHTTPS/สิทธิ์เครื่อง/Backup/ทำUATและsecurity/load review ดูproduction-interest.mdและinterest-test-matrix.md
### Compact Quick Payment Popup — Lean Layout (2026-12-06)

- ปรับ Quick Payment เป็น880px/max90dvh ลด Header/Gap/Padding และไม่แสดง Step Indicator คง IDs ภายในเพื่อ compatibility กับ reset/summary; Customer/Overdue Cards คู่กัน Desktop สูงเท่ากัน มือถือเรียงแนวตั้ง
- เพิ่ม payment-form-body ที่ scroll แยก Footer อยู่กับที่ตลอด ไม่ทับช่องกรอก ยอดหลังรายการ/ยกเลิก/บันทึกและสรุปเข้าถึงได้เสมอ วันที่ เวลา ช่องทางอยู่แถวเดียว Desktop จำนวนเงิน48px/Quick Amount36px
- Segmented Type อ่าน options/disabled/selected ของ select เดิมและใช้ switchTransactionType/validator เดิม ฟอร์มแก้ไข/เพิ่มแบบปกติยังใช้ select; Auto Remark และหมายเหตุ Input บรรทัดเดียวแยกกัน คงหมายเหตุเก่าหลายบรรทัดถ้าบันทึกแก้ไขโดยไม่เปลี่ยนข้อความ
- ซ่อน allocation ซ้ำใน Quick Payment ที่ไม่มีดอกเบี้ยรับจริง คงยอดเงินต้นหลังรายการและ Preview Only เดิม เพิ่มกำลังบันทึก/aria-busy ภายใต้ duplicate lock เดิม ไม่แก้สูตรเงินต้น/Gap/Interest/ส่วนลด/Smart Quick Amount/PNG/Data Model
- ไฟล์งานนี้ index.html/ui-theme.css/customer-payments.js/overdue-interest.js, tests/transactions.test.js และเอกสาร requirements/architecture/ui-design-system/changes
- Node71 tests ผ่าน (เพิ่ม regression หมายเหตุเก่า1ข้อ และปรับ2 assertions การซ่อน allocation ให้ตรง UI ใหม่) ตรวจ syntax JS และ diff whitespace ผ่าน
- Edge Headless1366×768/1920×1080/768×1024/390×844 ผ่าน ไม่พบ Runtime exception; ตัวอย่างขาดส่ง Desktop modalสูง687.75px และ bodyไม่ต้องscroll มือถือscrollเฉพาะbody/ปุ่มFooterอยู่ที่เดิม ไม่มี horizontal overflow ตรวจภาพ Desktop/Mobile แล้ว
- ตรวจ card50:50/สูงเท่ากัน, วันที่เวลา/ช่องทางแถวเดียว, Quick AmountแถวเดียวDesktopและnumeric ascending, autofocus, เปลี่ยนวันที่กลับสถานะปกติ/ขาดส่ง, ส่วนลด/validation, realtime, บันทึกย้อนหลังพร้อมauto/staff notes, กดซ้ำได้ธุรกรรมเดียว, เลือกสัญญา, แก้รายการเดิม และ Summary PNG/สามปุ่ม/คืนfocusค้นหาผ่าน
- เป็นการตรวจบน Headless ไม่ใช่อุปกรณ์จริง ไม่ได้ทดสอบ Clipboard/Download native ซ้ำ เนื่องจากไม่แก้ source การสร้างภาพหรือ export
### Payment Milestone — ตารางเปอร์เซ็นต์การผ่อน (2026-12-06)

- เพิ่ม Percent ระหว่าง Wallet/Eye ใน Customer List คง7คอลัมน์ และปุ่มข้าง Progress ใน Customer Detail/Contract Detail เรียก Popup เดียว ระบุสัญญาตรงกับแถว/การ์ด รองรับข้อมูลเดิมหลายสัญญาโดยไม่เปลี่ยนกฎสร้างสัญญาใหม่
- เพิ่ม configuration เป้าหมาย30–60% และ calculator กลางแบบอ่านอย่างเดียว ใช้ราคาสัญญา/เงินจริงตัดเงินต้น/คงเหลือตาม helper เดิม คิดสตางค์ ไม่รวมส่วนลดหรือดอกเบี้ยในความคืบหน้า แจ้งเป้าหมายที่ไม่สามารถถึงได้หลังส่วนลดและป้องกันหารศูนย์
- คำนวณเฉพาะเปิด/เปลี่ยนสัญญา อ่าน ledger ล่าสุดเมื่อเปิดใหม่ ไม่เพิ่ม API/cache/ข้อมูลการเงิน ปรับเฉพาะ index.html, customer-payments.js, ui-theme.css และ focus trap ใน crm.js ให้เข้าถึงตาราง tabindex ได้
- เพิ่ม5 Node tests รวม70ผ่าน ครอบคลุมตัวอย่าง24900/7470 ดอกเบี้ย/ส่วนลด ปิดยอด ทศนิยม configuration ศูนย์ ขอบเขตสัญญา lazy calculation และยอดใหม่หลังเพิ่ม/แก้/ลบ; ตรวจ syntax JS และ whitespace
- Edge Headless1440/1280/768/390 ผ่าน: Popup/ตารางไม่ล้น Desktopเห็นครบ เปิดทั้ง3จุด ตัวเลือกสัญญา เป้าหมายถึงแล้ว/ถัดไป/เป็นไปไม่ได้ ยอดล่าสุด Escape/คืน focus/Tab ถึงตาราง และมือถือไม่เบียด Progress; ไม่พบ Runtime exception ใน flow ที่ทดสอบ
- Quick Payment บันทึกต่อไปยัง Summary PNG/สามปุ่มเดิมผ่าน ไม่แก้ source ภาพสรุปในงานนี้ ไม่เปลี่ยน Business Logic/Model/Payment Gap/Interest/Smart Quick Amount การตรวจเบราว์เซอร์เป็น Headless ไม่ใช่อุปกรณ์จริง และไม่ได้ทดสอบ Native Clipboard ซ้ำในงานนี้

### Compact Customer Detail — ลดช่องว่างและปุ่มบนการ์ด (2026-12-06)

- ปรับข้อมูลลูกค้า5ช่องเป็นแถวเดียวบน Desktop (3/2คอลัมน์เมื่อแคบ) ลด padding/margin เฉพาะหน้า ข้อมูลทุกfield/ปุ่มแก้ไขยังอยู่
- เพิ่ม compact option ให้ contractCardMarkup เฉพาะ Customer Detail รวมเลขสัญญา/สินค้า/สถานะ Header เดียว ยอดหลัก4ช่องและข้อมูลรองแบบwrap คงค่าราคาตั้งต้น/ราคาขาย/รับเงิน/ส่วนลด/ยอดตัดรวม/วันที่และสูตร Progress เดิม
- เอาปุ่มชำระ/ดูรายละเอียดออกจากการ์ดตามการยืนยันล่าสุด ใช้ลิงก์เลขสัญญาเรียก showContractDetails เดิมผ่าน delegate คงปุ่มสรุปจุดเดียวและ icons ในประวัติ การรับชำระผ่าน Wallet/Quick Payment หน้ารายชื่อลูกค้าเดิม
- Source แก้ customer-payments.js/ui-theme.css และเอกสาร/สถานะแผน ไม่มีการแก้ Business Logic/Model/Gap/Interest/PNG/Sidebar และ Contract Detail default branch เดิมไม่เปลี่ยน
- Node65 tests ผ่าน syntax/diff whitespace; Edge Headless1440/1280/768/390 ตรวจข้อมูลครบ/ค่าเงินและProgressเท่าhelpersเดิม/ไม่มี overflow/link/แก้ลูกค้า/Contract Detailไม่เปลี่ยน/หลายสัญญา/ปิดยอด/ยังไม่มีสัญญา/ข้อความยาว/Historyเลือกสัญญา/PNG/Quick Payment ผ่าน
- วัด renderer เก่าและใหม่ในviewport1440/dataเดียวกัน: การ์ดสัญญา577.875→196.156px และข้อมูลลูกค้า215.656→132.828px ตรวจภาพ Desktop/Mobile แล้ว การวัดเป็นเคสตัวอย่าง ไม่ใช่ความสูงรับประกันทุกข้อมูล; ทดสอบHeadless ไม่ใช่อุปกรณ์จริง

### Compact Transaction History และ Quick Amount Ascending (2026-12-06)

- คง ranking Top3/frequency/recency/defaults/วงเงิน/การ dedupe เดิมทั้งหมด เปลี่ยนเฉพาะ array ปุ่มหลังคัดแล้วเป็น numeric ascending ก่อน render ตามด้วยขั้นต่ำ/ปิดยอด ไม่แก้ cache หรือวิเคราะห์ประวัติเพิ่ม
- ประวัติ6คอลัมน์ลบ Badge/contract ID จาก date cell ย้ายประเภทส่วนลด/ยกเว้นไปหมายเหตุ รวมช่องทาง/auto/staff ผ่าน helper format เดิมและ dedupe ไม่เติมขีดกรณีไม่มีหมายเหตุ
- ย้าย summary จากทุกrow/card ไปหัวตารางจุดเดียวพร้อม File SVG เรียก openTransactionSummary ทั้งสัญญา ลูกค้าหลายสัญญาต้องเลือกก่อน ประวัติ/summary scope ตรงกัน และค่าที่เลือกไม่หายหลังแก้/ลบ
- Row actions ใช้ Pencil/Trash34px gap8 gray/red-light พร้อม title/aria-label handlers เดิมและ confirmation ก่อนลบ Shared actions ในหน้ารายการชำระใช้ icons เดียวกัน ลด row padding/คอลัมน์จัดการเฉพาะ history
- Source แก้ customer-payments.js/ui-theme.css และเอกสาร ไม่แก้ transaction-summary.js/สูตรเงิน/Gap/ดอกเบี้ย/Data Model หรือ Layout PNG/Download/Copy
- Node65 tests เดิมผ่านและ syntax/diff whitespace; Edge Headless1440/1280/768/390 ตรวจ sample200/300/500, numeric300/1000/2000 ยังคัดตามfrequency, fill-only,6คอลัมน์/หมายเหตุ/สองicons/หนึ่งsummary, multi-contract selection และ actual PNG ของสัญญาที่สอง/3footer actions
- Browser regression แก้จริง/ยกเลิกลบ/ยืนยันลบและคงสัญญาที่เลือกผ่าน ไม่มี page overflow/runtime exception ตรวจภาพมือถือแล้ว ไม่ได้ทดสอบอุปกรณ์จริงในงานนี้ การดาวน์โหลด/Clipboard ไม่แก้ source และอ้างอิงผลทดสอบจริงจากงานภาพสรุปก่อนหน้า

### Transaction Summary Image — ภาพเอกสารเรียบง่าย (2026-12-06)

- เปลี่ยนหัวภาพเป็น9ข้อมูลลูกค้ากึ่งกลางตาม brief ไม่มีชื่อร้าน/หัวข้อใหญ่/Transaction ID หรือยอด/รายละเอียด receipt ซ้ำ ตาราง5คอลัมน์แยกช่องทางกับหมายเหตุ เรียง ledger จริง คงส่วนลดและดอกเบี้ยรับจริงแยกจากเงินต้น ไม่เอา preview เป็นรายรับ
- Canvas1080px/พื้นขาว/Headerเทา/เส้นบาง แบ่งหน้าราว6000px รองรับข้อความไทย/เวลา/หมายเหตุยาวและ continuation โดยไม่สร้าง receipt เพิ่ม Preview/Download/Copy ใช้ Blob ชุดเดียว
- ขั้นสรุปใน Quick Payment และ Popup ประวัติเหลือภาพ/3ปุ่ม ซ่อน Header/Step/Card/Progress ที่ซ้ำ คง accessible heading/status/Tab/Escape/focus และคืนหน้าตาฟอร์มเมื่อเปิดรับชำระใหม่
- Source: transaction-summary.js, customer-payments.js (summary presentation), overdue-interest.js (transactionNotes optional financialDetails สำหรับ formatting เท่านั้น), index.html, ui-theme.css; ไม่มีการเปลี่ยนสูตรเงิน/Gap/ดอกเบี้ย/Data Model
- Node65 tests ผ่าน (ปรับ assertions ที่ย้ายรายละเอียดจากหัว/Receipt Card ไป row และเพิ่ม2 renderer tests) พร้อม syntax/diff whitespace; Edge Headless1440/768/390 ไม่มี overflow/runtime exception และทดสอบรับเงิน/ภาพ/3ปุ่ม/หลายหน้า/คืนฟอร์มผ่าน
- ทดสอบดาวน์โหลด PNG จริง เทียบ bytes/hash กับ Preview ทั้งหน้าแรก/หน้าสอง และ Clipboard API จริงเขียน/อ่านกลับเทียบพิกเซลตรงกันพร้อม Toast ตรวจภาพ PNG/Popup แล้ว ไม่ได้ลองแอป LINE หรืออุปกรณ์จริงทุกชนิด
- ไม่มีภาพแนบในข้อความงานนี้ จึงยึด Layout ตัวหนังสือที่ให้มา รายละเอียดใน [Transaction Summary Image](transaction-summary-image.md)

### Collapsible Left Sidebar (2026-12-06)

- แทน Top Navigation ด้วย Left Sidebar สีขาวสูงเต็ม viewport กว้าง220/64 px เก็บโลโก้/ชื่อ/7 เมนู/4 กลุ่ม/SVG เดิม สินค้าก่อนลูกค้า เมนูเลื่อนแยกจาก Main และปุ่มย่อด้านล่าง
- Main ใช้พื้นที่ที่เหลือจาก CSS Grid/minmax(0,1fr)/min-width:0/max-width:none ไม่มี header ซ้ำ คง Page IDs/go/nav-btn/data-page/active/aria-current เดิม
- เก็บ preference collapsed/expanded ใน LocalStorage key installmentCRM.sidebar พร้อม fallback เมื่อ storage ใช้ไม่ได้ ไม่เก็บข้อมูลธุรกิจและไม่เปลี่ยน Data Model เมื่อไม่มี preference Tablet<=900 เริ่มย่อ Desktopใหญ่เริ่มขยาย
- Mobile<=560 ใช้ Hamburger/Drawer ชื่อครบ ปิดเมื่อเลือกเมนู/Escape/backdrop มี aria/inert/focus trap/คืน focus; icon-only Desktop มี tooltip hover/keyboard focus และ transition180ms/reduced-motion
- แก้ source เฉพาะ index.html/ui-theme.css/crm.js และเอกสาร ไม่แก้ Payment Gap/ดอกเบี้ย/Quick Payment/Smart Amount/Transaction Summary
- Node 63 tests และ syntax/diff whitespace ผ่าน Edge Headless 1440/1280/768/390 ตรวจลำดับ/ทั้ง7เมนู/active/width/Mainขยาย/จำ collapsed และ expanded หลัง reload/tooltip focus/scroll แยกบนจอเตี้ย/Drawer keyboard/backdrop/ปิดเมื่อเลือก/reduced-motion ไม่มี page overflow หรือ runtime exception
- Modal ยังกึ่งกลาง viewport และอยู่เหนือ Sidebar Regression รับชำระ/PNG/สาม action/คืน focus ผ่าน ตรวจภาพ expanded/collapsed/mobile แล้ว; การทดสอบเป็น Headless ไม่ใช่อุปกรณ์จริง และข้อมูลธุรกิจยังเฉพาะ session

### Quick Payment — Dynamic Summary Layout (2026-12-06)

- เพิ่ม paymentSummaryCards ครอบ Card IDs เดิม ปกติ/ถึงกำหนดวันนี้แสดงลูกค้าเต็มแถวพร้อม metrics 3 คอลัมน์และ Badge; ผิดนัดวางสอง Card 50:50 สูงเท่ากัน ซ่อน Badge เกินกำหนด/กำหนดซ้ำฝั่งลูกค้า
- รวมรหัสลูกค้า/ชื่อสินค้าในบรรทัดข้อมูลเดียว ลดรูปและ spacing ที่ไม่อยู่ใน brief ฝั่งผิดนัดแสดง Alert/ขาดส่ง/วันตัวใหญ่/กำหนด/rate/preview ตามเดิม ไม่แสดงยอดขั้นต่ำย้อนหลังหรือปุ่มเคลียร์
- CSS scoped Quick Payment ใช้ tokens เดิม padding16/gap12/progress6 และ container query พื้นที่ modal <=600px ซ้อน Card ไม่มีที่ว่างจาก Card ซ่อน เปลี่ยนลูกค้า/สัญญา/วันแล้วปรับ class/due โดยไม่ reload หรือเพิ่ม modal
- Source ที่แก้ index.html, ui-theme.css, customer-payments.js (renderQuickPaymentCard), overdue-interest.js (renderPaymentOverdue) และปรับ UI assertion เดิมใน tests/transactions.test.js ไม่เปลี่ยน calculation engine/Smart Quick Amount/ฟอร์ม/Step/Footer/Transaction Summary
- Node 63 tests ผ่าน และ syntax/diff whitespace; Edge Headless ตรวจ 1440/1280/768/390, 2 Card ขนาด/ความสูงเท่ากัน gap12, Normal/Due Today เต็มแถว, date/contract/customer switch, ไม่มี overflow และ Popup กว้าง500บน viewport1440ยังยุบ Card (container query)
- Regression Browser ผ่าน Quick Amount กรอกไม่บันทึก, save, Summary PNG/สาม action และกลับเปิดปกติหลังรับชำระ ไม่มี runtime exception ตรวจภาพ Desktop/Mobile แล้ว ไม่ใช่อุปกรณ์จริง

### Refactor Payment Gap & Preview-Only Interest (2026-12-06)

- ตามกฎธุรกิจใหม่ ใช้ Payment Gap กำหนด status/due date แทนยอดขั้นต่ำสะสมและเครดิต installment_count เมื่อกลับมาชำระเงินจริงจบช่วงทันทีและใช้รอบ calendar ถัดไป คง fields เก่าไว้แต่ monetary overdue fields เป็น 0 ไม่มีบังคับ catch-up
- calculateInterestAccount จำลองเฉพาะช่วงขาดส่งจากเงินต้นคงเหลือและ Effective Date แยก rate/base/day-count segments ต่อช่วง ไม่มีทบต้น/วันซ้ำ เพิ่มตัวเลือก monthly actual_calendar/fixed_30 ไม่สมมติรอบที่ยังไม่ยืนยัน
- ล็อก Preview Only ทั้ง engine แม้ policy เก่ามี collection flags; current_gap_interest แยกจากยอดรวม รับเงินใหม่ amount=principal_amount, interest_amount=0 ไม่รวม preview เป็นรายรับ คง snapshot at_save/ดอกเบี้ยรับจริงเก่า และปฏิเสธแก้ยอด/วันเวลา receipt ที่มีดอกเบี้ยจริงจนตรวจสอบก่อน
- เอา clearOverduePayment/action/markers ออก ปรับ Gap Card/Footer/History และหน้ารายการชำระให้แยกเงินต้น/ดอกเบี้ยจริง/คงเหลือ คง Smart Quick Amount/ส่วนลด/Quick Payment Flow/Theme/Navigation; PNG คง layout สี่คอลัมน์และสามปุ่ม ปรับหัวเงินต้น/ข้อความดอกเบี้ยจริงเท่าที่จำเป็น
- แก้ overdue-interest.js, customer-payments.js, transaction-summary.js, index.html, tests/transactions.test.js และเอกสาร/กฎ AGENTS ให้ตรงข้อกำหนดล่าสุด ไม่แก้ crm.js/ui-theme.css
- Node 63 tests ผ่าน (ปรับ expectations เดิมที่เป็นเครดิตงวดตามกฎใหม่โดยคง assertions การเงิน/validation/snapshot เดิม และเพิ่ม 7 กรณี); ตรวจ syntax JavaScript/diff whitespace
- Edge Headless ผ่าน fixed_30/settings, preview 62.50 ไม่บวกกับเงินรับ 200, คืนสถานะปกติ/หมายเหตุไม่ซ้ำ, date refresh, ส่วนลด, history, PNG/สาม action/focus ที่ 1440/1280/768/390 ไม่มี modal/footer overflow หรือ runtime exception ตรวจภาพมือถือแล้ว
- สูตร/mapping/ข้อจำกัดใน [Payment Gap & Interest Preview](payment-gap-interest.md); audit ยังเฉพาะ session ไม่ได้เปิดการเรียกเก็บหรือสร้างขั้นตอนอนุมัติถาวร

### Grouped Navigation และ Dashboard สำหรับภาพรวม (2026-12-06)

- เอาปุ่มเพิ่มลูกค้าออกจาก Dashboard คงปุ่มในหน้าลูกค้าและปุ่มดูลูกค้าทั้งหมดในรายการติดตาม ไม่แก้ KPI/กราฟ/logic Dashboard
- จัด appNavigation เป็น 4 กลุ่มพร้อม role/label: ภาพรวม, ข้อมูลพื้นฐาน (สินค้า ก่อน ลูกค้า), ธุรกรรม, การจัดการ ใช้ SVG/nav-btn/data-page เดิม ชื่อกลุ่มเล็กสีเทาและเส้นคั่นแนวตั้งบาง ไม่มีกรอบหรือ dropdown เพิ่ม
- Desktop วางแนวนอนและ wrap กลุ่มได้เมื่อพื้นที่ไม่พอ Mobile ใช้กลุ่มเดียวกันในเมนูยุบเดิม แก้เฉพาะ index.html/ui-theme.css และเอกสาร ไม่จำเป็นต้องแก้ crm.js เพราะ go/listener/aria-current เดิมรองรับปุ่มลูกหลานแล้ว
- Edge Headless ผ่าน 1440/1280/900/769/768/390 px: ลำดับ/label กลุ่ม, ปุ่มเพิ่มลูกค้า/ดูลูกค้าทั้งหมด, กดเมนูทั้ง 7 หน้าโดยตรง, active/aria-current, parent menu ของ Customer/Contract Detail และเปิด Quick Payment ไม่พบ page overflow หรือ runtime exception ตรวจภาพ Desktop/Mobile แล้ว
- ชุด Node เดิมผ่าน 56 กรณี และ diff whitespace ผ่าน ไม่มีการแก้ JavaScript/Business Logic/Data Model/ภาพ PNG; ไม่ได้ทดสอบอุปกรณ์จริง

### Global UI — Modern Minimal SaaS (2026-12-06)

- ใช้ภาพอ้างอิงด้าน soft purple/flat borders/typography/spacing ปรับ Header เมนูแนวนอนครบ 7 หน้า เมนูยุบมือถือ SVG ชุดเดียว และ aria-current/focus โดยไม่สร้างข้อมูลผู้ใช้จำลอง
- เพิ่ม ui-theme.css เป็น tokens/components กลางครอบทุกหน้า/ตาราง/ฟอร์ม/wizard/โมดัล/แจ้งเตือน คง CSS โครงสร้างและ DOM IDs เดิม KPI รวมเส้นแบ่งบาง ตารางลูกค้าคง 7 คอลัมน์ action รับชำระสีเขียวและ overdue สีแดงอ่อน
- Dashboard/Reports เปลี่ยนกราฟเป็น SVG เส้นจาก series เงินเดิม และแทนกล่องจำนวนลูกค้าคงที่ด้วยรายการติดตาม/สถานะจริง ไม่มี mock KPI ใหม่; initial KPI ใช้ขีดรอ render แทนตัวเลขตัวอย่าง
- งาน UI แก้ index.html, crm.js (navigation accessibility), customer-payments.js (renderers), เพิ่ม ui-theme.css; ไม่เปลี่ยนสูตรเงิน/ดอกเบี้ยหรือ PNG renderer ของ transaction-summary.js
- ทดสอบ Node 56 กรณี, syntax และ diff whitespace; Edge Headless ตรวจ 7 หน้าหลัก/2 รายละเอียด/6 flow เปิด modal ที่ 1440/1280/768/390 ไม่มี page/modal overflow เมนูมือถือทำงาน และตรวจภาพจริง Dashboard/Customer List/Quick Payment
- Browser regression ผ่าน Quick Amount กรอกไม่บันทึก, รับเงินจริง/ส่วนลด, gap สองช่วง, ยอดค้างคงอยู่, auto/staff notes, Summary PNG/สาม action และ focus ค้นหา ไม่มี runtime exception
- รายละเอียด tokens/เปลี่ยนแปลงรายหน้า/ข้อจำกัดอยู่ใน [UI Design System](ui-design-system.md); ทดสอบ Headless ไม่ใช่อุปกรณ์จริง Export/Backup/การตั้งค่าพื้นฐานที่เดิมไม่มี handler ยังคงขอบเขตเดิม

### Payment Gap หลายช่วง แยกจากเครดิตงวดค้าง (2026-12-06)

- ตามคำยืนยันล่าสุดคงการนับรับชำระหนึ่งรายการเท่ากับหนึ่งครั้งสำหรับยอดค้าง ไม่ใช้เงินจริง FIFO แม้ไฟล์แนบเสนอแนวทางนั้น ส่วน Payment Gap แยกเป็น function กลางจากสัญญา/วันเวลาเงินจริง
- เพิ่ม scheduledIndexAfter/paymentGapState และ cache รายสัญญา รองรับหลายช่วง, วันชำระซ้ำ, daily/weekly/monthly และปลายเดือน ไม่สร้างวันว่างหรือเลื่อน calendar เมื่อกลับมาจ่าย
- rebuildContractOverdue replay transaction.payment_gap/auto_note และ contract.payment_gap metrics แยก outstandingOverdueAmount จาก engine เดิม หมายเหตุเฉพาะ receipt ที่จบช่วง ไม่เปลี่ยน overdue_snapshot/amount/interest_amount/interest_snapshot_at_save
- เชื่อม Customer List วันขาดส่งปัจจุบันกับ status ยอดค้างเดิม และ Popup วันรายการ/หมายเหตุ/ข้อความยังมียอดค้างเมื่อ gap จบ History/Summary reuse layout/renderer เดิม
- เพิ่ม auditTransactionChange/transactionAuditTrail สำหรับ create/edit/delete ใน session พร้อม before/after/time ไม่ใช่ audit ถาวร
- Node เพิ่ม 7 กรณี รวมชุดเดิมเป็น 56: ตัวอย่าง 5+2=7 วัน/2 ช่วง, ต่อเนื่อง/วันซ้ำ/ไม่มี receipt/ล่วงหน้า, ส่วนลด/interest-only ไม่จบ gap, ย้อนหลัง/แก้/ลบ/audit, สัปดาห์/เดือน/ปีอธิกสุรทิน, cache/หลายสัญญา, ปิดยอด, ดอกเบี้ยฐานเดิม และ Summary เฉพาะ receipt จริง
- Edge Headless ตรวจตัวอย่างหลายช่วง/Popup preview/บันทึก/หมายเหตุแยก/ยอดค้างยังอยู่และ Summary PNG ร่วมกับ regression UI; ไม่เปิดการเรียกเก็บดอกเบี้ยจริง

### Quick Payment แบบ Conditional Overdue UI (2026-12-05)

- จัด Payment Popup เป็น Header/Customer Summary/Overdue Card/ฟอร์ม/Remark/Sticky Footer เพิ่มปุ่มปิด Progress เงินจริงทศนิยมหนึ่งตำแหน่งและ Badge ผิดนัด โดย reuse modal/ตัวกรองสัญญา/validator เดิม
- แสดง Card สีแดงอ่อนจาก state วันรายการจริง: วัน/งวดขาดส่ง กำหนดเก่าสุด ยอดค้าง rate contract/settings และยอดดอกเบี้ยผิดนัดสะสมที่ engine คำนวณเมื่อยืนยันแล้ว; policy ไม่พร้อมแสดงรอยืนยันเงื่อนไข ไม่เปิดเก็บหรือบวกยอดค้างซ้ำ
- เพิ่มเคลียร์งวดค้างในชุด Smart Quick Amount ใช้ clearOverduePayment เดิมกรอกยอด/เครดิตพร้อมเหตุผล เปลี่ยนยอด/วัน/สัญญาหรือเลือกยอดอื่นคืนเครดิตหนึ่งครั้ง ไม่มีช่องจำนวนงวดกรณีพิเศษกลับมา
- แสดง auto remark อ่านอย่างเดียวสีแดงก่อนหมายเหตุเจ้าหน้าที่ ใช้ auto_note/note และ History/Summary เดิมแยกเก็บรวมแสดง Footer แสดงเงินต้นหลังรายการและซ่อนรายละเอียดดอกเบี้ยที่ไม่เปิดเก็บ
- แก้ index.html, customer-payments.js, overdue-interest.js และ tests/transactions.test.js ไม่เปลี่ยนสูตร Engine หรือ transaction-summary.js
- ตรวจ Node 49 กรณี รวม conditional/date refresh/pending interest/clear reset/cash-only progress/separate notes; Edge Headless ผ่านรับชำระปกติ/ผิดนัด, ปุ่มกรอกไม่บันทึก, ส่วนลด, Summary PNG/สาม action/คืน focus และ 390/768/1440 px ไม่มี modal overflow เข้าถึง Footer ได้; ตรวจภาพมือถือและ syntax/diff whitespace
- ข้อจำกัด: ทดสอบเบราว์เซอร์แบบ Headless ไม่ใช่อุปกรณ์จริง ข้อมูลยังเก็บในหน่วยความจำตามเดิม การเรียกเก็บดอกเบี้ยจริงยังปิดตามเงื่อนไขเดิม

### ลดส่วนงวดค้างใน Payment Popup (2026-12-05)

- เอากล่องงวดค้าง ณ วันที่ทำรายการ พร้อมปุ่มเคลียร์ยอดค้าง และช่องจำนวนงวด/เหตุผลกรณีพิเศษออกตามภาพที่ผู้ใช้ระบุ
- เก็บจำนวนงวดและเหตุผลเป็น hidden inputs เพื่อให้รายการใหม่ยังนับ 1 ครั้ง และการแก้รายการเดิมรักษาเครดิตงวดเดิม ไม่เปลี่ยน engine ยอดเงิน/ผิดนัด, Smart Quick Amount หรือ Transaction Summary
- ปรับข้อความรายละเอียดสัญญาไม่ให้แนะนำช่องที่นำออกแล้ว และปรับ assertion ของ preview ให้ตรวจ state โดยตรงแทน HTML ของกล่องที่นำออก
- ตรวจ syntax JavaScript และชุดทดสอบ Node 46 กรณี; ไม่ได้ลองในเบราว์เซอร์สำหรับการเปลี่ยนแปลงนี้

### Smart Quick Amount ตามประวัติรายสัญญา (2026-12-05)

- เปลี่ยนปุ่มยอดเงิน 3 ปุ่มให้มาจากความถี่ของเงินต้นที่รับจริงในประวัติสัญญาที่เลือก ล่าสุดไม่เกิน 30 รายการที่เข้าเงื่อนไข ใช้วัน/เวลา/รหัสล่าสุดตัดสินเมื่อความถี่เท่ากัน
- ใช้ ledger ในหน่วยความจำและ helper เดิม ตัด discount/interest_waiver/ดอกเบี้ยล้วน/ส่วนดอกเบี้ยในรายการผสม/รายการปิดเงินต้นออก ไม่ปนข้อมูลสัญญาอื่น ใช้สตางค์จัดกลุ่มเพื่อกันทศนิยมซ้ำ
- กรองตามวงเงินปัจจุบันแล้วเติม defaults 200/500/1,000 ไม่ซ้ำ คงยอดขั้นต่ำ/ปิดยอดและ click-to-fill เดิม ไม่มีการบันทึกทันทีหรือเปลี่ยนขั้นตอน Summary/กฎเงิน/จำนวนงวด
- วิเคราะห์เฉพาะเปิดฟอร์ม/เปลี่ยนสัญญา มี Cache ราย Contract ID และ buffer 30 รายการ เพิ่ม/แก้/ลบ invalidate เฉพาะสัญญานั้น วันที่/จำนวน/ประเภทเปลี่ยนใช้ ranking เดิมกรองวงเงินใหม่โดยไม่วิเคราะห์ซ้ำ ไม่มี analysis ใน Customer List หรือ API เพิ่ม
- แก้ customer-payments.js และให้ overdue-interest.js ส่งวงเงินที่มีอยู่เข้า renderer; เพิ่ม tests และอัปเดต requirements/architecture เท่านั้น ไม่เปลี่ยน HTML/CSS หรือ transaction-summary.js ในรอบนี้

การตรวจสอบ: node --check ของ JavaScript ที่แก้ผ่าน และ node --test tests/transactions.test.js ผ่าน 46 tests รวม frequency/recency/latest-30/สัญญาแยก/interest/payoff/defaults/ทศนิยม/วงเงิน/Cache invalidation/ไม่มี analysis ตอน input และ customer render; Edge headless ผ่าน click เติมยอดโดยไม่บันทึก กดบันทึกแล้ว Summary PNG/สามปุ่มเดิมยังทำงาน เพิ่ม/แก้/ลบแล้วเปิดใหม่ได้อันดับใหม่ สลับสัญญาใช้ Cache แยกและ fallback ถูกต้อง; วัดจำนวน cache builds ยืนยัน date/amount/type และ Customer List ไม่วิเคราะห์เพิ่ม; ที่ 390/768/1440 px มี 3 ปุ่มยอดแนะนำไม่ซ้ำพร้อม 2 action เดิม ไม่มี modal horizontal overflow; git diff --check ผ่าน

ข้อจำกัด: หากยอดเหลือต่ำจนมีไม่ครบ 3 ยอดที่ใช้ได้จากประวัติ/defaults จะแสดงน้อยกว่า 3 เพื่อไม่เสนอเงินเกินวงเงิน โดยยังคงยอดขั้นต่ำ (disabled ตามเงื่อนไข) และปิดยอด ไม่มีการสร้างจำนวนเงินอื่นมาเติม ข้อมูล/Cache ยังเฉพาะ session และตรวจ UI แบบ headless

### ระบบผิดนัดตามจำนวนครั้งส่ง และ Interest Engine ที่ยังไม่เปิดเก็บจริง (2026-12-05)

- เพิ่ม overdue-interest.js เป็น domain module สำหรับ calendar schedule/เครดิตส่ง, migration anchor/baseline เดิม, auto remark/replay, rate history/snapshot, simple interest, allocation/waiver และ UI Settings/ข้อมูลเสริม Payment/Contract โดยไม่มี dependency หรือ ledger ซ้ำ
- ใช้กติกาที่ผู้ใช้ยืนยันล่าสุด: รับชำระ 1 รายการ = ส่ง 1 ครั้ง ไม่บังคับขั้นต่ำ ไม่รวมรายการเล็กหลายครั้งอัตโนมัติ กรณีพิเศษให้เจ้าหน้าที่แก้จำนวนงวดพร้อมเหตุผล; ปุ่มเคลียร์ยอดค้างเติมจำนวนเงิน/งวด/เหตุผลให้ตรวจก่อนบันทึก
- กำหนดใหม่ยึดปฏิทินตามสัญญา ไม่รีเซ็ตเป็นวันรับเงินล่าสุด+รอบ สัญญาเดิมรักษากำหนดค้างที่ทราบโดย baseline รายการเดิม ไม่เดาวันผิดนัดในอดีตจากยอดรวม; เปลี่ยน expectations ของ tests วันเดิมให้ตรงกฎใหม่โดยคง assertions ยอด/alias/snapshot/validation
- คำนวณวัน/จำนวนงวด/ยอดค้างจากงวดที่ยังไม่เคลียร์เก่าสุด จำกัดยอดค้างอยู่ในเงินต้น ไม่มี transaction วันว่าง; เก็บ overdue_snapshot/auto_note แยก staff note และเครดิตงวด Replay เมื่อแก้/ลบ/ย้อนหลัง รวมลำดับวัน/เวลาเดียวกัน และ refresh ตามเที่ยงคืน Bangkok/กลับเข้าแท็บ
- Settings เริ่ม 1.25% แก้ได้ รอบยังไม่ยืนยันและปิดคำนวณ เพิ่ม history แยกค่าเริ่มต้น/รายสัญญา เปิดผ่าน UI ได้เฉพาะตัวอย่าง ไม่เปลี่ยนสัญญาเก่าตาม global และไม่มีสวิตช์เปิด collection/legal flags
- Interest Engine แยกปกติ/ผิดนัด ไม่ทบต้น ใช้วันจริงและฐานเปลี่ยนตามวันจ่าย ผิดนัดจำกัดฐานเฉพาะงวดค้าง ไม่รวมอนาคต ปัด segments รวมให้ตรงยอดสะสม คำนวณซ้ำไม่ append accrual rows
- payment.amount เป็นเงินจริงรวม, transactionPrincipal แยก principal/interest, interest_waiver ไม่เป็นรายรับและไม่ลดเงินต้น Customer List ยังคง 7 คอลัมน์พร้อมเปอร์เซ็นต์เงินต้นแบบเดิม Popup เพิ่มงวดค้าง/ดอกเบี้ย/การจัดสรร/จำนวนงวดแก้เอง รายละเอียดสัญญามี rate link และ Summary เพิ่มเฉพาะ metadata ที่เกี่ยวข้อง ใช้ตัววาด/PNG/สามปุ่มเดิม
- writer คืน transaction ID ทันทีหลัง commit เพื่อให้ save latch กันซ้ำก่อน render; แก้ย้อนหลังที่ทำให้ interest receipt/waiver ภายหลังเกินยอดจะถูก preflight ปฏิเสธก่อน mutate
- สรุปย้อนหลังและยอดคงเหลือต่อรายการใช้ลำดับวัน/เวลา/id เดียวกับ overdue replay แทนลำดับเพิ่มลง array เพื่อให้ยอดก่อน/หลังของรายการย้อนหลังตรงกับวันรายการและ snapshots
- ไฟล์ Source ที่แก้: index.html, crm.js, customer-payments.js, transaction-summary.js; ไฟล์ใหม่ overdue-interest.js; ปรับ tests/transactions.test.js, AGENTS.md และเอกสาร requirements/architecture เพิ่ม overdue-interest-notes.md และปรับแผน Customer List ให้ตรงปฏิทินใหม่

การตรวจสอบ:

- node --check ผ่าน JavaScript ทั้ง 5 ไฟล์ (รวม customer-wizard.js ที่ไม่แก้) และ node --test tests/transactions.test.js ผ่าน 40 tests
- ครอบคลุมตรงเวลา/ช้า 1 วัน/หลายงวด/ต่ำกว่าขั้นต่ำ/เครดิต 0 และหลายงวดพร้อมเหตุผล/เคลียร์ค้าง/ปิดยอด/ส่วนลด/ย้อนหลัง/แก้/ลบ/หลายสัญญา/ปลายเดือน/ปีอธิกสุรทิน/auto remark ไม่เดินตามนาฬิกา/ไม่สร้างวันว่าง
- ทดสอบ interest principal base ตามวันจ่าย/จำกัดฐานผิดนัด/ทุก period/แยกค่า preview กับ collectible/อัตราตาม effective date และ snapshot เก่า/ปัด segments/คำนวณซ้ำ/engine ภายใต้ policy ยืนยันที่จำลองใน test สำหรับเงินต้น+ดอกเบี้ย/ยกเว้นไม่ใช่รายรับ/preflight การแก้ที่กระทบ interest ภายหลัง
- Edge headless ผ่าน bootstrap Settings, wizard สัญญาใหม่, status/filter overdue, เปลี่ยนวัน/จำนวนแล้ว card/allocate อัปเดต, clear arrears ตั้งงวดอัตโนมัติ, กดบันทึกซ้ำได้ครั้งเดียว, auto remark, Summary PNG/สามปุ่ม, คืน focus ค้นหา, history มีเฉพาะรายการจริง, แก้เครดิต/ลบแล้วคืนกำหนด, contract interest panel, rate history/preview/collection lock และ global ไม่แก้สัญญาเดิม
- ตรวจภาพและ layout ที่ 390/768/1440 px ไม่มี page/modal horizontal overflow และปรับ focus ให้ช่องจำนวนเงินอยู่ในมุมมองหลังเพิ่ม card
- git diff --check ผ่าน

ข้อจำกัด:

- เรียกเก็บดอกเบี้ยจริงยังปิดตามคำขอ ต้องยืนยันกฎหมาย/ประเภทสัญญา/รอบ/ฐาน/ลำดับ และความสัมพันธ์ของเครดิตส่งตามจำนวนครั้งกับเงินต้นผิดนัดก่อนเปิด ไม่ถือว่าทดสอบ engine แล้วเป็นการอนุมัติอัตราเก็บจริง ดู overdue-interest-notes.md
- ประวัติ/อัตรา/สัญญายังอยู่เฉพาะ session ไม่มี backend/database/audit ถาวร ข้อมูลเก่าแบบยอดรวมไม่มีหลักฐานให้อ้างประวัติผิดนัดย้อนหลัง จึงทำเครื่องหมายไม่ทราบ
- การทดสอบ UI ใช้ headless ไม่ใช่อุปกรณ์จริง และไม่ได้ส่ง Clipboard ไป LINE หรือบันทึกจาก dialog ของ OS; กล่องติดตาม Dashboard/รายงานเดิมยังเป็น Mockup

### เปอร์เซ็นต์เงินจริงในยอดผ่อนของ Customer List (2026-12-05)

- เพิ่มเปอร์เซ็นต์ทศนิยม 1 ตำแหน่งทางขวาของแถบเล็กในเซลล์ยอดผ่อนเดิม คง 7 คอลัมน์ สีเงินจริง/คงเหลือ และ Compact Layout
- ปรับยอดและ progress ให้ใช้สัญญาเดียวกับสินค้าที่แสดง: payment / ราคาขายตามสัญญา × 100 ไม่รวมส่วนลด ป้องกันหารด้วยศูนย์; Tooltip แยกส่วนลดและระบุขอบเขตเมื่อหลายสัญญา
- คงสถานะลูกค้า/สัญญาและกฎปิดยอดเดิม จึงปิดยอดด้วยส่วนลดได้แม้เปอร์เซ็นต์เงินจริงไม่ถึง 100% ไม่เปลี่ยน ledger, การบันทึก, วันครบกำหนด หรือ progress ในหน้ารายละเอียด/Summary
- อัปเดต index.html, customer-payments.js, tests/transactions.test.js และเอกสาร/แผนที่เกี่ยวข้อง

การตรวจสอบ: `node --check customer-payments.js` และ `node --test tests/transactions.test.js` ผ่าน 25 tests รวมราคาศูนย์/ไม่มีเงินรับ เลือกคนละสัญญาแล้วเปลี่ยนตัวหาร/ยอด เงินจริงแยกส่วนลด ปิดด้วยส่วนลด และ save/edit/delete อัปเดตทันที; Edge headless ตรวจ 7 คอลัมน์ 1 ทศนิยม แถบ/เปอร์เซ็นต์ตรงสูตร การปิดด้วยส่วนลด ขอบเขตหลายสัญญา และ refresh หลังบันทึก/แก้/ลบ; viewport 390/768/1440 px ไม่มี page overflow เปอร์เซ็นต์อยู่ขวาแถบในบรรทัดเดียว; `git diff --check` ผ่าน

ข้อจำกัด: ตรวจ browser แบบ headless ข้อมูลยังเฉพาะ session; สถานะลูกค้ารวมไม่เปลี่ยนเมื่อสลับสัญญาที่แสดงตามตัวกรอง

### Customer List แบบ Minimal & Compact (2026-12-05)

- ตัด subtitle และปุ่มค้นหาที่ซ้ำกับ real-time input แสดง “พบ X ราย” พร้อมตัวกรองเดิม และปรับตารางเหลือ 7 คอลัมน์ตามคำขอ
- ตัดชำระล่าสุด/เลขสัญญาใต้สินค้า/คำอธิบาย forecast ซ้ำจากตาราง ย้ายคำอธิบายรอบถัดไปไป Info Icon ที่หัว วันค้างสีแดงแสดงจำนวนวันจริงและขั้นต่ำแบบสั้น
- รวมรับชำระสะสมสีเขียวและคงเหลือตัวหนาในช่องยอดผ่อน label ซ้าย/ยอดขวา พร้อม Progress Bar; helper รวมผ่านหน่วยสตางค์ทุกสัญญาของลูกค้า แยกเงินจริงและส่วนลด มี Tooltip ส่วนลด ไม่แตะ ledger/เงื่อนไข/วันครบกำหนด/เอกสารสรุป
- ลด padding/ความกว้างเฉพาะตารางลูกค้า รักษาขนาดตัวอักษรอ่านได้และ Wallet/Eye/Edit พร้อม Quick Payment/Summary/รายละเอียด/ประวัติเดิม
- แก้ index.html, customer-payments.js, tests/transactions.test.js และปรับ requirements/architecture/แผนให้ตรงเวอร์ชันสุดท้าย

การตรวจสอบ:

- `node --check customer-payments.js` และ `node --test tests/transactions.test.js` ผ่าน 24 tests รวมยอดเงินจริงไม่รวมส่วนลด การรวมหลายสัญญา progress ถ่วงตามราคาสัญญารวม ปิดยอด/แก้/ลบ/ทศนิยม/ค้าง 48 วัน และการไม่ mutate ข้อมูลระหว่างแสดงผล
- Edge headless ผ่าน header/row 7 คอลัมน์ตรงกัน ไม่มี subtitle/ปุ่มค้นหา/ข้อมูลที่นำออก count แบบใหม่ real-time search วันค้างสีแดง/จำนวนวันจากข้อมูลจริง Info/ส่วนลด Tooltip และยอดหลายสัญญา
- ทดสอบ Wallet เลือกสัญญาที่แสดง รับชำระแล้วอัปเดตยอดทันที สร้าง Summary PNG ได้ คืน focus ช่องค้นหา Eye เปิดรายละเอียดที่ยังมีเลขสัญญา/ประวัติ และ Edit เปิดฟอร์มเดิม
- ตรวจภาพที่ viewport 390/768/1440 px ไม่มี page horizontal overflow มือถือเลื่อนตารางได้ label/ยอดชิดตามคำขอ ขั้นต่ำไม่ถูกซ่อน; row ตัวอย่างประมาณ 73 px บน Desktop และ 79 px ที่จอแคบ
- `git diff --check` ผ่าน

ข้อจำกัด: ทดสอบ browser แบบ headless; Tooltip ใช้ native title และข้อความเข้าถึงได้ การแสดง Tooltip บนอุปกรณ์สัมผัสขึ้นกับเบราว์เซอร์ ข้อมูลยังเฉพาะ session ไม่ได้เพิ่มหลายสัญญาต่อรหัสใหม่หรือเปลี่ยนกฎเงินเดิม

### หน้าลูกค้า: ตัวกรองกำหนด รับชำระล่าสุด และรอบคาดการณ์ (2026-12-05)

- เพิ่มตัวกรองเริ่มต้น “ถึงกำหนดแล้ว” รวมวันนี้/เกินกำหนด เลือกวันนี้ เกินกำหนด ยังไม่ถึงกำหนด หรือทั้งหมดได้ ร่วมกับคำค้นและสถานะเดิม พร้อมจำนวนหลังกรองและ empty state
- ปรับแถวเป็นแปดคอลัมน์ รวมชื่อ/รหัสลูกค้า และเพิ่ม payment ล่าสุดพร้อมวัน/เวลา กำหนดที่ต้องชำระจริง และรอบถัดไปคาดการณ์โดย reuse helper ปฏิทินเดิม ไม่บันทึกวันคาดการณ์และไม่ใช้แทนกำหนดจริง
- รองรับสัญญาปิด/ไม่มีวัน/วันผิดรูปแบบ/ไม่มีประวัติรับเงินจริง แยกส่วนลดออกจากรับล่าสุด และเลือกสัญญาที่ตรงตัวกรองให้ Wallet กรณีข้อมูลเก่าหลายสัญญา โดยไม่เปลี่ยนกฎสร้างสัญญาใหม่
- Desktop แสดงข้อมูลครบ มือถือเลื่อนเฉพาะตารางและซ่อนบรรทัดขั้นต่ำ; ไม่เปลี่ยน flow หรือกฎการเงิน/วันครบกำหนดจริง
- แก้ `index.html`, `customer-payments.js`, `tests/transactions.test.js` และปรับเอกสาร/แผนให้ตรงคำยืนยันล่าสุดที่อนุญาต forecast แบบแสดงอย่างเดียว

การตรวจสอบ:

- `node --check customer-payments.js` และ `node --test tests/transactions.test.js` ผ่าน 22 tests รวม filter ร่วมกับ search/status วันผิดรูปแบบ ส่วนลด/ย้อนหลัง/legacy หลายสัญญา forecast รายวัน/สัปดาห์/เดือน/ปลายเดือน/ปีอธิกสุรทิน และตรวจ contracts/ledger ไม่เปลี่ยนระหว่าง render
- Edge headless ตรวจค่าเริ่มต้น due, ตัวกรองวันนี้, แปดคอลัมน์ตรงกัน, Wallet/focus, รับชำระแล้วออกจากตัวกรองแต่ summary ยังเปิด, คงคำค้น/ตัวกรองและคืน focus/select, ปิดยอดไม่มี forecast และ Wallet disabled
- ตรวจ viewport 390/768/1440 px ไม่มี page horizontal overflow; ที่ 390/768 px เลื่อนตารางได้ ที่ 1440 px ตารางแสดงครบโดยไม่ต้องเลื่อน
- `git diff --check` ผ่าน

ข้อจำกัด: forecast คือหนึ่งรอบถัดจากกำหนดจริง อาจยังอยู่ในอดีตหากค้างหลายรอบ ไม่ใช่วันนัดชำระที่บันทึกใหม่หรือยอดหนี้รายงวด; ข้อมูลยังอยู่เฉพาะ session และทดสอบ browser แบบ headless

### ปรับ motion ของ dialog ตาม UI Skills (2026-12-05)

- รันคำสั่งที่ผู้ใช้ขอผ่าน `npx.cmd ui-skills start` (PowerShell บล็อก npx.ps1) ใช้ npm cache ชั่วคราวใน workspace แล้วตรวจ category motion และโหลด `ibelick/fixing-motion-performance`; ใช้แนวทางภายใน HTML/CSS เดิมโดยไม่เพิ่ม dependency ของแอป
- เพิ่ม motion เปิด dialog รับชำระ/สรุป 140–180 ms ใช้ opacity/translateY 8 px, fade ขั้นสรุป 120 ms และ Toast 160 ms มี reduced-motion override ปิด motion ทั้งหมดนี้ ไม่มี height/blur animation หรือ loop การปิด popup ยังคงทันทีเพื่อรักษา focus/cleanup
- แก้เฉพาะ CSS ใน `index.html` และเอกสาร ไม่แก้ JavaScript, เอกสาร Canvas หรือกฎการชำระเงินในรอบนี้

การตรวจสอบ: `node --test tests/transactions.test.js` ผ่าน 17 tests; Edge headless ที่ viewport 390 และ 1440 px ตรวจ computed animation ทั้ง normal/reduced-motion, animation สิ้นสุดเอง, focus จำนวนเงิน, ไม่มี horizontal overflow, Escape ปิดทันที และเปิด/ปิดซ้ำเร็วได้ ยืนยัน ledger ไม่เปลี่ยน; `git diff --check` ผ่าน

ข้อจำกัด: ตรวจ behavior และ computed styles ใน headless browser ไม่ได้บันทึก performance trace หรือยืนยัน frame rate บนอุปกรณ์จริง

### ลดปุ่มซ้ำใน Footer ของ Transaction Summary (2026-12-05)

- รวม action ใต้ภาพและใน popup เป็น Footer ร่วมกันทั้ง Quick Payment/สรุปประวัติ: ดาวน์โหลด Outline พร้อมไอคอน คัดลอกรูปภาพสีน้ำเงิน และลูกค้าคนถัดไปสีเขียว ซ้ายสองปุ่ม/ขวาหนึ่งปุ่มบน Desktop และแบ่งสองแถวบน Mobile
- นำคัดลอกข้อความและสร้างภาพซ้ำถาวรออก แสดง Retry ใน Footer เฉพาะสร้างภาพไม่สำเร็จ รองรับหลายหน้าด้วยตัวเลือกหน้าสำหรับดาวน์โหลด/คัดลอก
- Reuse Canvas, PNG Blob/Object URL, Clipboard และการคืน focus เดิม เพิ่ม Toast เมื่อคัดลอกสำเร็จและกันผล async เก่าหลังปิด ไม่เปลี่ยนรูปแบบเอกสาร ข้อมูล หรือกฎการชำระเงิน
- อัปเดต `index.html`, `customer-payments.js`, `transaction-summary.js`, เอกสาร requirements/architecture และกรณีทดสอบ Clipboard/lifecycle

การตรวจสอบ: `node --check` ผ่านไฟล์ JavaScript ที่แก้ และ `node --test tests/transactions.test.js` ผ่าน 17 tests; Edge headless ตรวจ Footer มี 3 ปุ่มและไอคอน ไม่มี action ซ้ำใต้ภาพ สร้าง PNG จริงได้ ทดสอบ Toast ด้วย Clipboard mock, Retry เฉพาะล้มเหลว, เลือก/ดาวน์โหลดหน้า PNG เดิม และคืน focus/select ค้นหา; ตรวจภาพ Desktop 1440 px/Mobile 390 px ไม่มี Footer horizontal overflow; `git diff --check` ผ่าน

ข้อจำกัด: Clipboard ใน browser smoke เป็น mock ไม่ได้เขียนไป Clipboard ของ OS และดาวน์โหลดทดสอบการเรียกลิงก์เดิม ไม่ได้ตรวจหน้าต่างบันทึกไฟล์ของ OS

### Quick Payment และ Transaction Summary (2026-12-05)

- เพิ่ม Wallet ในตารางลูกค้า พร้อม tooltip/label และปิดใช้งานเมื่อไม่มีสัญญาเปิด ใช้ payment modal เดิมเป็น 2 ขั้นโดยไม่เปลี่ยนหน้า
- เพิ่ม summary card, รูปสินค้า, quick amounts, ยอดหลังรายการแบบ real-time, footer เข้าถึงง่าย และการเลือกสัญญาเก่าที่ยังมียอดเหลือ โดยคงกฎหนึ่งสัญญาต่อรหัสและ validation เดิม
- บันทึกแล้วแสดงสรุปอัตโนมัติใน modal เดียว มีรายละเอียดธุรกรรม ความคืบหน้าแยกเงินจริง/ส่วนลด คัดลอกข้อความ และ PNG จากตัววาดเดิม เพิ่มปุ่มสรุปย้อนหลังในประวัติ/ตารางรายการ
- กันบันทึกซ้ำ ลองสร้างภาพใหม่ได้โดยไม่บันทึกเงินอีก ยกเลิกผล async เก่าเมื่อปิด คืน focus/select ช่องค้นหา และรักษาคำค้น/ตัวกรอง/หน้าเดิม
- แก้ `index.html`, `crm.js`, `customer-payments.js`, `transaction-summary.js`, เพิ่มกรณีทดสอบใน `tests/transactions.test.js` และอัปเดต requirements/architecture; ไม่มี dependency ใหม่หรือการเปลี่ยน persistence

การตรวจสอบ:

- `node --check` ผ่าน JavaScript ทั้ง 4 ไฟล์ และ `node --test tests/transactions.test.js` ผ่าน 16 tests รวมกรณีเดิมและ Quick Payment: ส่วนลด/ปิดยอด/วงเงิน/ทศนิยม/สัญญาปิด/หลายสัญญาเก่า/กดซ้ำ/ความล้มเหลวก่อนและหลังบันทึก/สรุปย้อนหลัง/คัดลอก fallback
- Edge headless ผ่าน browser smoke: เปิดจาก Wallet และคงหน้ารายชื่อ focus จำนวนเงิน จำนวนเริ่มว่าง ส่งซ้ำได้ธุรกรรมเดียว ขั้นสรุปอยู่ modal เดียว สร้าง PNG และลิงก์ดาวน์โหลดได้ จำลองสร้าง PNG ล้มเหลวแล้ว retry สำเร็จโดยไม่เพิ่มธุรกรรม และเสร็จสิ้นคืน focus/select คำค้นเดิม
- ตรวจภาพหน้าจอ headless ที่ viewport 390 และ 1440 px; ที่ 390 px modal ไม่มี horizontal overflow
- `git diff --check` ผ่าน

ข้อจำกัด: ไม่ได้ทดสอบ Clipboard กับ LINE จริงหรือการบันทึกไฟล์ผ่านหน้าต่างดาวน์โหลดของ OS; ข้อมูลยังไม่ถาวร สรุปย้อนหลังใช้ ledger ปัจจุบันจึงเปลี่ยนเมื่อแก้/ลบรายการ ไม่มี audit snapshot เอกสาร draw.io เดิมยังเป็น flow ก่อนเพิ่ม Quick Payment

### เพิ่มแผนภาพการใช้งาน draw.io (2026-12-05)

- เพิ่ม [usage-flow.drawio](usage-flow.drawio) เป็นแผนภาพแก้ไขได้ 7 หน้า: ภาพรวม สินค้า/ราคา ลูกค้า/เปิดสัญญา รับชำระ/ส่วนลด/ปิดยอด แก้ไข/ลบรายการเงิน แก้ข้อมูลลูกค้า/เงื่อนไข และภาพสรุป/รายงาน
- อ้างอิง flow ข้อความที่ผู้ใช้ให้สร้างต่อ พร้อมตรวจเอกสารและโค้ดจริง ระบุการตรวจข้อมูล การผ่อนซ้ำต่อรหัส ยอดคงเหลือ กำหนดส่ง ข้อมูลไม่ถาวร และส่วน Mockup
- ไม่เปลี่ยนพฤติกรรม โครงสร้างแอป หรือ Source Code; SHA-256 ของ HTML และ JavaScript ทั้ง 5 ไฟล์ตรงก่อนและหลังงาน

การตรวจสอบ: อ่าน XML ด้วย PowerShell สำเร็จครบ 7 หน้า ตรวจ ID ไม่ซ้ำในแต่ละหน้าและจุดต้นทาง/ปลายทางของเส้นเชื่อมครบ ตรวจ `git diff --check` ผ่าน

ข้อจำกัด: ยังไม่ได้เปิดตรวจการจัดวางในแอป draw.io หรือทดสอบ UI ในเบราว์เซอร์ งานนี้เพิ่มเอกสารเท่านั้น

### เพิ่มการแก้ไขและลบ transaction (2026-10-18)

- เพิ่มปุ่มแก้ไข/ลบทั้งหน้าการชำระเงินและประวัติในหน้าลูกค้า/สัญญา รองรับรับชำระและส่วนลด รวมรายการสัญญาปิดยอด
- ใช้ฟอร์มรายการเดิมแก้วัน เวลา จำนวน ประเภท ช่องทาง หมายเหตุ ล็อกลูกค้า/สัญญา คงรหัสและวันสร้าง พร้อม updated_at
- ตรวจวงเงินโดยบวกจำนวนเดิมกลับก่อนเทียบยอด ป้องกันเกินราคาและจำนวนผิดรูปแบบ รักษารายการเก่าที่ไม่มีเวลาได้
- ลบผ่านหน้าต่างยืนยัน ระบุรายการชัดเจนและลบออกจาก ledger ในหน่วยความจำ รักษา array alias และไม่ใช้รหัสที่ลบซ้ำใน session
- คำนวณยอด สถานะ และวันครบกำหนดใหม่จาก ledger ที่เหลือ อัปเดตรายละเอียด/รายงาน และปิดภาพสรุปเก่าเพื่อไม่แสดงยอดค้างเดิม
- เพิ่ม `tests/transactions.test.js` สำหรับ Node built-in test runner และอัปเดตเอกสาร requirements/architecture/AGENTS ให้ตรงพฤติกรรม

การตรวจสอบ: `node --test tests/transactions.test.js` ผ่าน 10 tests ครอบคลุมแก้/ลบ ยกเลิกลบ เปิดยอดกลับ ปิดยอด เกินวงเงิน ทศนิยม แปลงเงินจริง/ส่วนลด รายการย้อนหลัง วันปลายเดือน รักษา snapshot และไม่ใช้รหัสซ้ำ ตรวจ syntax และ `git diff --check` ผ่าน

ข้อจำกัด: ยังคงบันทึกเฉพาะ session ไม่มีถังขยะ/ประวัติกู้คืนหรือ audit trail การทดสอบที่ผ่านใช้ DOM stubs ได้ลอง browser smoke ด้วย Edge headless แต่ target crashed ระหว่างเริ่มต้น จึงยังยืนยัน flow ในเบราว์เซอร์จริงไม่ได้

## 2026-10-18 — จัดทำเอกสารฐานจาก Source Code ปัจจุบัน

### สิ่งที่เพิ่มและเหตุผล

- `AGENTS.md`: กฎพัฒนา ขอบเขตงาน กฎธุรกิจสำคัญ การตรวจสอบ และการดูแลเอกสาร
- `docs/requirements.md`: ฟีเจอร์/Business Logic ปัจจุบัน พร้อมแยกส่วนทำงานในเบราว์เซอร์ ส่วนที่ขึ้นกับความสามารถเบราว์เซอร์ และ Mockup
- `docs/architecture.md`: หน้าที่ไฟล์ ลำดับเริ่มต้น ความสัมพันธ์ข้อมูล เส้นทางเปลี่ยนข้อมูล และ state ชั่วคราว
- `docs/changes.md`: เริ่มบันทึกสำหรับการเปลี่ยนแปลงในอนาคต
- อ่าน `index.html`, `crm.js`, `customer-wizard.js`, `customer-payments.js` และ `transaction-summary.js` ทั้งหมด โดยไม่แก้ทั้ง 5 ไฟล์และไม่เปลี่ยน Business Logic

### พฤติกรรมที่มีอยู่ก่อนบันทึกนี้

- จำกัดหนึ่งรายการผ่อนต่อรหัสลูกค้า รวมรายการปิดยอดแล้ว
- แยกเงินจริงและส่วนลดด้วย transaction ledger และเก็บราคา/ต้นทุน snapshot
- รองรับภาพสรุป ดาวน์โหลด PNG และคัดลอกรูปตามความสามารถเบราว์เซอร์

รายการเหล่านี้เป็นสภาพโค้ดที่ตรวจพบ ไม่ใช่ฟีเจอร์ที่เพิ่มในงานเอกสารครั้งนี้ และไม่ได้ระบุวันที่เริ่มพัฒนาเพราะไม่ได้ตรวจประวัติย้อนหลัง

### การตรวจสอบ

- อ่าน source และตรวจ handler เทียบกับ UI รวมทั้งข้อมูลที่ถูกแทนขณะ runtime
- ตรวจ syntax ของ JavaScript ทั้ง 4 ไฟล์ด้วย `node --check`
- ตรวจ logic แบบแยกส่วนด้วย Node VM: ยอดเริ่มต้นจาก ledger, ส่วนลดแยกจากเงินจริง, การป้องกันรหัสซ้ำรวมสัญญาปิด, กำหนดรายวัน/สัปดาห์/เดือนและปลายเดือน
- ตรวจลิงก์เอกสารและ SHA-256 ของ source ทั้ง 5 ไฟล์ก่อน/หลังให้ตรงกัน
- ไม่ได้เปิดทดสอบ UI จริงในเบราว์เซอร์ ไม่ได้ทดสอบ clipboard/ดาวน์โหลดหรือการแสดงผลภาพในรอบนี้

### ข้อจำกัดที่คงอยู่

ข้อมูลไม่ถาวร; Export Excel, Backup, การตั้งค่า และกล่องติดตาม/สถานะบางส่วนเป็น Mockup มี comment/ตัวเลือก UI เดิมบางส่วนที่ยังกล่าวถึงหลายสัญญา รายละเอียดอยู่ใน requirements งานนี้ไม่ได้แก้ข้อจำกัดเหล่านี้

## แม่แบบสำหรับรายการถัดไป

```markdown
## YYYY-MM-DD — ชื่องาน

### สิ่งที่เปลี่ยนและเหตุผล

- ปัญหา/ความต้องการ:
- พฤติกรรมหลังเปลี่ยน:
- ไฟล์ที่เปลี่ยน:
- Business Logic หรือโครงสร้างข้อมูลที่ได้รับผล:

### การตรวจสอบ

- คำสั่ง/flow ที่ตรวจ:
- ผลที่ได้:
- ส่วนที่ยังไม่ได้ตรวจ:

### ข้อจำกัดและงานค้าง

- ระบุข้อจำกัดจริง หรือระบุว่าไม่มีข้อจำกัดใหม่ที่พบ
```

## 2026-12-11 ? Supabase Auth, backend adapter and atomic commit (review/staging only)

Implemented explicit Supabase provider in the existing Node server, verified Auth/profile/session handling, isolated request repository, 13-table UUID/source-model mapping, protected template/settings persistence, and one server-only commit RPC for canonical financial rows plus audit/idempotency. SQLite files and financial formulas are unchanged; no silent fallback. Supabase source snapshots preserve financial precision, costs and calendar metadata. Frontend refresh/logout uses memory-only tokens and the existing UI/handlers.

New RPC SQL in supabase/rpc is separate from applied schema migrations and was not executed. No live credentials or Auth admin account were created. Added staging/admin/Render instructions and reversible RPC privilege shutdown. Local verification: 184 Node tests passed (including 11 new fake-Supabase HTTP cases), existing cross-origin real-browser test passed, SQL/PLpgSQL parser passed. Live Supabase Auth, RLS, PostgreSQL concurrency/atomicity and actual-data financial replay remain NOT TESTED; production remains gated. See [full report](supabase-backend.md).
