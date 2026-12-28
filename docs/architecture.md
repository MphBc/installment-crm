# โครงสร้าง Installment CRM

Basic Excel catalog operator import (2026-12-28): private scripts/import-basic-products.cjs consumes reviewed preview JSON, reuses ProductVariantCore, business validation, RequestStore/Mapping and the existing atomic catalog RPC. A server-key-authorized maintenance operator must identify a real active Admin/Auth UUID and expected project; the CLI uses and finally revokes its own registry context, never an existing browser session or user password/JWT. It does not mint HTTP Auth credentials or change Auth/Role/RLS. Only new product/variant/base-price rows and an audit/runtime revision may change; duplicate names, stale revisions and non-catalog changes fail closed. Source hash/idempotency and exact readback prevent duplicate/unverified imports. [Workflow, trust boundary and completed import](basic-product-import.md).

Session error classification (2026-12-28): the shared server/supabase-auth.js remoteError maps only explicit known SQL revoked/expired/unregistered session failures (42501) to 401/SESSION_INVALID, including failures raised by password-state validation before session policy. Existing cookie/restore/frontend guards then clear expired credentials and show Login. General permission failures remain 403 and transient provider/network failures remain 503; no session-policy/RPC/RLS changes or automatic reactivation of revoked sessions.

Unpaid contract product editing (2026-12-28): customer-payments.js retains the original editor and per-contract term drafts, with separate product drafts and an async authoritative product-change-check. Reuse populateProductSelect(target), customerProductSelection/customerSelectionPrices, SearchableDropdown, shared ProductImages preview and ContractFinancialCore. persistBackendCustomerEdit sends product-change commands plus existing term/customer edits through the same /api/catalog CAS/idempotent mutation; server/contract-products.js derives master snapshots/costs and appends revisions/audit after rejecting any historical financial/delivery/approved-term case. Supabase Mapping keeps canonical contract UUIDs, maps new parent/variant/price IDs and stores revision history in existing JSON. The RequestStore decodes a snapshot capability marker; unreviewed SQL fails closed. Separate manual SQL preserves the existing Auth/CAS/atomic commit RPC, adds verified actor context to its trigger, and backs up/restores function definitions in the existing private journal. No new table/field or direct browser write. Nested revision costs are redacted for users without financial permission. [Setup/tests](../supabase/contract-product-edit/README.md).

Customer archive/restore update (2026-12-28, supersedes earlier active-contract/history deletion block): customer-payments.js switches the existing editor into a compact one-confirmation archive view and adds an Admin-only archive/restore list. POST /api/catalog accepts isolated customer_delete or customer_restore with existing revision/idempotency/atomic audit. GET delete-check combines central ledger/history counts with existing private attachment count RPC; GET /api/customers/archived is Admin-only. server/customer-deletion.js stores deletion/restoration actor/time/reason in existing customer JSON and guards reserved fields. Financial contracts/receipts/fees/report scopes stay intact; normal new receipt UI/backend entry rejects archived customers. No schema/RPC/RLS change or existing-contract product replacement API was introduced.

Customer editor overflow correction (2026-12-28): scoped CSS anchors the hidden native select within the existing searchable wrapper (its previous static position could extend its track), constrains controls/sections and uses a single minmax(0,1fr) body column with responsive 4/3/2/1 field columns. Only the body scrolls. No shared dropdown JavaScript or other modal styles changed. Historical customer editors collect only terms; server/app.js rejects immutable product/price snapshot changes. No existing-contract replacement adapter or API was introduced.

Wide Customer Edit / Admin deletion (2026-12-28): index.html and scoped #editCustomerModal CSS retain original form IDs, contract selection and save functions. customer-payments.js renders read-only snapshots using the central financial calculation, checks deletion eligibility and reuses POST /api/catalog with customer_delete, revision and idempotency key. server/customer-deletion.js enforces fresh Admin access, historical transaction checks, reserved deletion fields and audited soft deletion inside the original atomic mutation. Existing customer JSON storage (Supabase metadata.crm.model / SQLite data_json) carries deletedAt/deletedBy/deleteReason without SQL changes. Tombstones remain in state for references and code uniqueness, but are excluded from customer follow-up rows and direct profile/editor entry. New contracts/receipts cannot target deleted customers. [API, storage and checks](customer-edit-and-deletion.md).

Inline attachment upload (2026-12-28): customer-attachments.js moves the existing reserve/hash/XHR/Storage-finalize upload loop into a per-customer queue under its existing state Map. Delegated file change/drop/keyboard events call the same addFiles/upload/transfer functions; new files can join a running queue and failed-file retries reuse their UUID/checksum. Binary File references are released after success. load(customerId) refreshes only the owning metadata/count and coalesces overlapping refresh requests; stale count guards remain. Upload controls are runtime children of the existing attachment panel, so index.html retains only Edit/Preview modals. Scoped file-drop prevention applies to active Customer Detail only. Existing backend/RPC/Storage/financial code is unchanged.

Customer Detail editing (2026-12-27): the single identity-card button reuses openEditCustomer/changeEditedContract/saveCustomerEdit and persistBackendCustomerEdit. The original form retains drafts while selecting existing contracts and hydrateBackendState refreshes the current profile after save. Removed customerActionMenu, its state/listeners/close calls, and the product-card-only editInstallmentProductCard adapter/delegation. Button visibility/direct UI guard use the existing payments capability required by the unchanged catalog endpoint, not the separate transaction-edit capability. Product/contract snapshots, ledger and role matrix remain unchanged.

Customer Attachments (2026-12-27): customer-attachments.js decorates the final existing showCustomerProfile/history wrapper, preserving original DOM/action IDs in a shared tab panel. server/customer-attachments.js reuses the single Supabase server client and the original Auth/origin/CSRF flow, calling a proposed server-only attachment RPC without hydrating the financial snapshot. UUID metadata reservation, checksum, bounded DB upload lease, upsert:false and lifecycle states handle duplicate/partial writes; Storage and DB are not claimed to share an atomic transaction. Reads proxy internally signed URLs as authenticated no-store bytes; thumbnails use the existing Sharp dependency. backendRequest's optional Blob response preserves session refresh/error behavior. New SQL is separate, additive and manual; original financial RPCs, role matrix and contract_documents mapping are unchanged. [Architecture, fields and verification](customer-attachments.md).

Installment progress and SKU wizard (2026-12-27): ContractFinancialCore calculates principal reduction (principal payments plus discounts once) centrally, retains real cash/profit/debt and derives separate legacy deliveryProgress. InterestBookingCore.receiptOrder reuses the unchanged server allocation-order selector for milestone cash estimates. crm.js customerProductSelection resolves a single SKU/legacy value for tiers, snapshots, images and summary; the original catalog mutation supplies authoritative snapshots, and customer-save retry detects quote changes before retrying. Brand/model snapshots use contract metadata only. See [financial details](installment-progress.md) and [wizard flow](lean-customer-workflow.md).

Searchable selection/images (2026-12-27): searchable-dropdown.js wraps native selects and retains handlers/validation; product-images.js owns reusable lazy thumbnails, color drafts and private Blob fetch/cache. server/product-images.js reuses existing Data URL records, returns opaque references from publicState, resolves catalog references against original products and creates bounded cached thumbnails using server-only Sharp. Fresh Auth guards protect media and cache hits avoid another catalog snapshot. Color images live in existing product metadata, without schema/RPC/RLS changes. See [architecture and limitations](searchable-product-images.md).

Product variants (2026-12-27): product-variant-core.js is shared by the existing catalog API and product-variants.js form/wizard extensions. The existing Supabase snapshot/commit adapter optionally maps product_variants, parent sequence, price variant FK and contract SKU snapshots after an explicit RPC capability marker. Legacy 13-table mode remains supported. Existing catalog CAS/advisory lock/idempotency and audited atomic mutation are reused; costs use the existing Financial core. SQL review/check/rollback lives separately under supabase/product-variants. See [mapping, permissions, schema evidence and limits](product-variants.md).

Navigation/Settings (2026-12-26): server/auth.js publicUser returns allowed permissions derived from the original Auth matrix. backend-client.js backendCan, navigationPageAllowed/updateNavigationPermissions and settingsEntries reuse those grants for Sidebar/Settings presentation; original server guards remain mandatory. crm.js go keeps original IDs/active/drawer behavior and rejects denied targets; existing restore saves only allowed pages. Settings reuses existing DOM controls in data-setting panels and stores subsection UI state in sessionStorage, not business data. Company name uses the existing public_settings JSON and settings mutation/audit/revision paths; methods reuse addPaymentMethod/catalog. No dependency/schema/RPC/RLS or financial/session policy changes. [Structure and tests](navigation-settings.md).

Financial Reports (2026-12-26): financial-dashboard.js fetches aggregate JSON from GET /api/reports/financial and renders native SVG/CSS charts scoped to #reports. server/financial-dashboard.js groups the existing authenticated request snapshot once, reuses Financial/Interest/Payment Gap/Override cores for end-date values and aggregates period cash in cents. Matching XLSX/CSV routes reuse the same builder; the existing profit-report native workbook writer is shared. SupabaseRuntime.run retains fresh profile/role guards and one crm_backend_snapshot call per request; no new browser Supabase query, database query per contract, RPC/schema/index or dependency. Existing catalog snapshots and financial calculations are unchanged. Old Reports mutations are removed from shared overview renderers; optional profit rows load on demand from the original backend report route with as_of. See [report architecture and limitations](financial-dashboard.md).

Brand Loading (2026-12-25): the existing backendRestorePanel lives outside Login and is visible in initial HTML with the app inert. backend-client.js's reusable BrandLoading wraps the existing session/hydration pipeline. A 20-second network deadline bounds bootstrap/refresh; transient failures retain credentials and allow Retry. Existing invalid-session guards show Login. frontend-config.js owns brandLogoUrl; server/app.js serves PNG/SVG/WebP under assets/brand. No dependency, auth-policy, financial or database change. See [configuration/tests](brand-loading.md).

Customer codes (2026-12-25): customer-code-core.js shares exact-string/BigInt validation and free-code lookup. server/customer-codes.js allocates within the existing catalog mutation and stores customer_code_running in the existing settings repository (Supabase app_settings crm.internal/runtime.aux.settings via the original commit RPC). Customer/contract creation, pointer, snapshots and audit commit together under existing revision CAS/advisory lock/unique-code constraints. The frontend retries only confirmed stale new-customer saves with freshly loaded lists and a fresh contract ID, up to three attempts; ambiguous network errors are not auto-retried. Admin changes use the existing /api/settings route with revision/role checks. No new schema/RPC/UUID mapping.

Persistent Supabase sessions (2026-12-25): server/session-cookie.js owns host-only HttpOnly refresh cookies; SupabaseAuth refresh/verify and existing /api/session restore them without browser credential storage. server/session-policy.js defensively checks registry bounds; SQL 11 updates only the existing session function/JSON for atomic 7-day/24-hour enforcement. Login UI waits for restoration, preserves auth on transient outages and refreshes short JWTs. No financial or Invite/Reset core changes. [Architecture/setup/tests](session-management.md).

Transaction deletion workflow (2026-12-25): transaction-management.js automatically requests a dry run of the existing managed DELETE inside deleteTransactionModal. server/deletion-review.js classifies results of the existing financial replay; server/app.js issues one/two-confirmation metadata. Preview uses delete_flow=automatic / preview_only=true and always exits with a review response before any write/audit/idempotency commit. Commit requires a real reason, a current actor/target/revision/day-bound effects token and, for complex effects, a separate final token bound to the reason. The same atomic replay/validation runs again at each step. Client loading/error/stale-response guards prevent unreviewed deletes; stale state refresh requires another explicit confirmation. Existing edit/manual-review APIs remain compatible. No new endpoint, schema, RPC, RLS, financial formula or dependency. See [change log](changes.md).

Render startup guard (2026-12-23): `server.js` resolves hosting/provider settings before any SQLite directory/import/admin initialization. Render requires NODE_ENV=production and an explicit storage provider. Supabase startup reports missing environment names without values and fails on RPC health errors with no database fallback. Offline SQLite maintenance remains separate. See [Render configuration](render-deployment.md).

Forgot Password (2026-12-23): `forgot-password.js` renders one reusable email form in Login and the standalone recovery-request page. Public `/api/auth/forgot-password` uses `server/password-reset.js` for normalized, bounded per-email/IP limiting and the existing Auth adapter for configured recovery email. Invite/reset reuse `set-password.*` and existing completion guards. No schema/storage/session-persistence or financial-core changes. See [flow and manual configuration](forgot-password.md).

User Invitation (2026-12-23): `server/invitation-config.js` validates an environment-owned redirect; `set-password.*` handles the recipient's memory-only Supabase session and direct Auth password update. Node setup endpoints accept no passwords or role/identity payloads; server-only RPC 10 checks Auth readiness and strengthens existing authorization helpers. No financial modules/schema changed. See [implementation and manual setup](user-invitation.md).

Supabase Backend Phases 1-3 (2026-12-11): [current implementation, trust boundary, mapping, environment and staging gates](supabase-backend.md). Explicit provider selection now supports Supabase Auth and a 13-table server-only RPC adapter; SQLite remains available only when explicitly selected. Existing financial cores are unchanged. No live SQL, automatic data migration or production deployment was performed. Earlier Supabase diagnostics-only/adapter-not-implemented entries below describe historical stages, not this implementation.

ตรวจสอบ ณ 2026-12-06 (Asia/Bangkok) อ่านร่วมกับ [requirements](requirements.md) และ [กฎพัฒนา](../AGENTS.md)

## รูปแบบแอปพลิเคชัน

Supabase Migration Draft 2026-12-11: เพิ่มSQL5ขั้นตอนในsupabase/migrationsพร้อมREADME เป็นข้อเสนอ13publictables (11เดิม+product_prices/interest_records) และprivatejournalสำหรับnon-destructive rollback มีprecheckactualcatalog, guardedtype/default/FK/indexchanges, canonicalledgerแยกlegacy, deferredaggregateguards, auditimmutable, readonlyRLS+columnredaction ไม่มีExecute/Migrationจริงหรือเปลี่ยนJS/DataProvider ยังต้องActualcatalog/Proposed13Tablesฉบับเต็มและBackendadapterก่อนเปิดwrite

Render/GitHub Pages 2026-12-11: frontend-config.js/api-config.jsโหลดก่อนBackend/Supabase clients รวมAPI OriginสำหรับJSONและBlob downloads; HTTPbootstrapล้างprototypearraysก่อนrender ส่วนfile://ยังเป็นexplicitprototype server/deployment-config.jsแยกHost/PORT/PublicOrigin/Allowlist/Storageguardจากserver.js server/app.jsเพิ่มOPTIONS/CORS exactoriginและอ่านBearer64hexในsessionเดิม Cross-originLoginส่งopaqueaccessTokenเฉพาะmemory ไม่persist/ไม่ใช่SupabaseJWT MutationคงCSRFและRoleทุกเส้น HealthรายงานSQLite/schema3และSupabaseCRUD=falseตามจริง ไม่เพิ่มDBadapterใหม่จนมีSchema/RLS/Atomic designครบ ผู้ใช้เลือกSupabaseจึงปฏิเสธstartupproductionที่ยังไม่รองรับ ดู [Deployment](render-deployment.md)

Repository hygiene 2026-12-11: ใช้ชื่อ `installment-crm` และEnglish kebab-caseตาม [Repository Guide](repository-guide.md) เพิ่มUTF-8/line-ending configและcleanupเฉพาะgenerated test artifacts ไม่มีการย้ายSource/เปลี่ยนscript orderหรือruntime path; vendorคงเป็นruntime assets .env/data/node_modules/test outputsไม่ขึ้นGit

Supabase Phase1 2026-12-11: package.json/lockfileตรึง @supabase/supabase-js2.120.0, scripts/vendor-supabase.cjs copyUMD+License+hashไปvendor ไม่ใช้CDN/Bundler supabase-config.jsใช้ร่วมNode/browser, server/app.jsรับenvที่validateก่อนเปิดฐาน เปิด /api/supabase/config เฉพาะpublic URL/keyและเพิ่มexact Project OriginในCSP; indexโหลดsupabase-client.jsก่อนbackend-clientโดยไม่initialize SDK/Networkเอง singletonเรียกชัดเจน/authตรวจgetUserก่อนHEADรายตาราง sessioninmemoryไม่มีLocalStorage fallback ไม่ผูกกับhydrate/save pipeline DatabaseยังSQLiteเดิม CSV/SQLinspector/metadata validatorและแผนmappingอยู่ใน [Supabase Integration](supabase-integration.md)

Quick Payment Layout 2026-12-09: index.html ครอบ paymentNote เดิมด้วย native details/summary; presentation initializer ท้าย customer-payments.js ประกอบ openModal/switchTransactionType เดิมเพื่อเปิดหมายเหตุเมื่อมีค่า/จำเป็น/เกิดข้อผิดพลาด รองรับ reset และ invalid โดยไม่แตะ validation หรือ save pipeline CSS เฉพาะ #paymentModal.quick-payment จัด Card/approval เดิมด้วยGrid ไม่ย้าย DOM ของดอกเบี้ย ปุ่มยืนยันใช้ position/z-index ภายในCardเพื่อไม่ให้ positioned heading กินพื้นที่รับการคลิก คืนความกว้างจากค่า1,020pxเป็น --modal-payment-width เดิม880px ใช้ flex body ที่เลื่อนได้กับFooterที่กันพื้นที่ไว้ Summary-only ใช้Layoutเดิม ตรวจgeometry/note disclosureและ native pointer ผ่าน tests/quick-payment-layout.cjs ซึ่งเรียกจาก disposable-DB browser runner เดิม ไม่ทดสอบปุ่มด้วยการเรียกhandlerอย่างเดียว

Realistic Fixture 2026-12-09: ใช้ JSON metadata ใน data_json เดิม ไม่เพิ่ม Schema; importer materialize แยก customer_names กับ cases/Scenario พร้อมรองรับ signature/idempotency ของ legacy fixture ที่มี financial shape เดียวกัน scripts/manage-test-data.cjs เป็น offline maintenance มี dry-run/lock/backup/audit: refresh แก้เฉพาะชื่อและ metadata ที่ยืนยัน, remove สร้างฐานใหม่จากส่วนที่ไม่ใช่ batchนั้นพร้อมตรวจFKและเก็บAudit Customer List แยก customerDueCellMarkup ตัดminimumเฉพาะUI ไม่แก้Financial/PaymentGap helpers

Clean/Test Data 2026-12-09: ชุด JSON relative-date แยกใน test-data; importer materialize ข้อมูลและ replay/validate ด้วย helper เดิม แล้วส่ง base ผ่าน /api/import และสร้าง fee/waiver/overdue override ผ่าน API เดิมพร้อม deterministic idempotency ไม่เพิ่ม backend endpoint หรือ migration Reset เป็น offline rotation ภายใต้ server.lock สร้างฐานว่างใน staging คัดลอกusersครบ ตรวจbackup/integrity แล้วสลับไฟล์ ไม่ข้าม immutable audit triggers วิธีใช้ [คู่มือ](../test-data/README.md)

Payment Behavior 2026-12-09: payment-behavior-core.js โหลดหลัง Display/Financial Core รวม pure calendar-slot analysis/range/trend ใช้ PaymentGap/Override/Financial helpers; payment-behavior-ui.js โหลดหลัง overdue-overrides-ui เพิ่ม popup/ปุ่มหัวประวัติลูกค้า/cache/SVG charts ไม่มีใหม่ทาง SQL หรือ API analytics คำนวณเมื่อเปิด/เปลี่ยนสัญญาเท่านั้น ไม่ใช้ pagination/15 rows เป็น source ดู [Payment Behavior](payment-behavior.md)

Editable Overdue 2026-12-09: schema 3 เพิ่ม overdue_overrides แบบ relational และ repository/API แยกจาก transaction writeState; overdue-override-core.js โหลดหลัง payment-gap-core ใช้ raw refs/resolve/behavior โดยไม่เปลี่ยน financial engine; overdue-overrides-ui.js โหลดหลัง transaction-management ต่อ action handlers/modal/stats/pagination และ buildTransactionDisplayRows ส่ง override เข้า display core รายละเอียด [Overdue Overrides](overdue-overrides.md)

History/Summary 2026-12-09: transaction-display-core.js เป็น shared event/DTO builder สำหรับ browser/Node; buildTransactionDisplayRows(contractId) ใน transaction-summary.js จ่ายข้อมูลเดียวให้ History/PNG โดย contractStatementGroups คง compatibility adapter transaction-management.js และ server/transaction-management.js รองรับ independent fee/receipt management พร้อม atomic impact review และ allocation ของ cash เดิม Backend replay อัปเดต debt snapshots ด้วย builder เดียวกัน Schema คง version 2 ใช้ JSON metadata/void snapshots ดู [Transaction Display](transaction-display.md)

Customer Installment Product Card (updated 2026-12-27): contractFinancialCardMarkup compact=true delegates to customerInstallmentProductCard in contract-financial-ui.js; Contract Detail stays on its existing separate branch. Reuses calculateContractFinancials/customerDueDate/paymentGapState/financialProgressMarkup, ProductImages and Milestone. Two aligned four-column financial grids become two columns at <=900px. The due/overdue value moved into secondary metrics; the other five existing installment fields use native details/summary, initially closed, with no API or new event handler. The shared customer identity-card editor uses openEditCustomer and the existing contract dropdown/changeEditedContract; the product-card pencil delegation was removed in the single-entry follow-up. customer-payments.js adds section classes for scoped profile/history spacing only. CSS remains under #customerDetail; original history pagination and transaction display functions are unchanged. [Measurements and verification](compact-customer-detail.md).

Financial Summary 2026-12-08: `contract-financial-core.js` เป็น UMD โมดูลสูตร/จัดกลุ่ม/เป้าหมาย/ตัวกรอง/ต้นทุน snapshot ร่วม Frontend/Backend โหลดหลัง interest-booking-core ก่อน crm Frontendเรียก calculateContractFinancials กับ shared cache และ `contract-financial-ui.js` ก่อน initialize สร้าง UI รายงาน/รายละเอียด/formatter, `server/profit-report.js` ใช้โมดูลเดียวและสร้าง XLSX ด้วย native ZIP/OOXML `financials` permission ตรวจ Admin/Manager และ redact private fields ใน publicState ของผู้ไม่มีสิทธิ์ ไม่เพิ่ม schema/table/dependency ดู [รายละเอียด](contract-financials.md)

เพิ่มเติม Card Approval 2026-12-08: editable-interest.js แยก approvalSignature ของค่า Card/บริบทจาก Submit confirmation เพิ่มปุ่มใน Card เดิม ไม่เพิ่มหน้า/Modal Backend ใช้ InterestBookingCore.cardProposal เฉพาะ Admin และไม่มี Active Policy เก็บ manual_card approval snapshot ใน interest_records เดิม ตรวจ snapshot เมื่อแก้/ลบ/ย้อนหลัง ส่วน source แบบ Policy ยังตรวจรายงวดเดิม Config กลางเพิ่ม receiptAllocationOrder=interest_first ตามผู้ใช้ ไม่เพิ่ม Dependency หรือ Schema ดู recorded-interest.md

ปรับโครงสร้าง 2026-12-08: `interest-booking-core.js` รวมการคำนวณหนี้ที่บันทึกจริง/การแบ่งยอดรับรวม Reuse InterestCore/PaymentGapCore โหลดหลัง interest-card-core ก่อน crm; InterestCore เรียก helper แบบ lazy เมื่อสัญญาเป็น recorded Backend เก็บ noncash records ใน transaction JSON เดิมพร้อม receipt แบบ atomic ไม่เพิ่มตาราง/schema Frontend ส่งยอดรับรวม ภาพสรุปใช้ source rows/displayRows กับ renderer/export เดิม ดู [recorded-interest.md](recorded-interest.md) สำหรับ metadata, Validation และบัญชีเก่า

Frontend ยังคง HTML/CSS/JavaScript ไม่มี framework/bundler โหมด file:// เป็น Prototype; โหมด HTTP ผ่าน server.js ใช้ Node.js native SQLite, Session/RBAC, API และข้อมูลถาวร Clipboard ขึ้นกับ secure context/เบราว์เซอร์ LocalStorage มีเฉพาะ Sidebar preference ดู production-interest.md สำหรับ migration และการเปิด Active

## หน้าที่ของไฟล์

`scripts/add-mock-scenarios.cjs` เป็นเครื่องมือสั่งเพิ่มข้อมูลทดสอบ10รายผ่าน authenticated catalog/transactions APIs ใช้ revision/idempotency และ approval helper ฝั่ง Server เดิม ส่งออก makePlan/appendScenarios/client สำหรับ integration test ไม่โหลดเข้า index.html และไม่รันตอนเปิดระบบ ไม่มีการแก้ schema หรือ logic การเงินสำหรับเตรียมตัวอย่าง

`scripts/seed-mock-customers.cjs` เป็นเครื่องมือนำเข้าตัวอย่างแบบสั่งรันเอง ใช้ validation และ API import เดิม ตรวจข้อมูลว่างก่อนเขียน ไม่โหลดเป็น script ใน index.html และไม่เปลี่ยนข้อมูลตัวอย่างในโหมด file://

| ไฟล์ | หน้าที่หลัก | ความสัมพันธ์ |
| --- | --- | --- |
| `index.html` | CSS, navigation, sections, modal/form, DOM IDs, inline handlers และ bootstrap | โหลด classic scripts ตามลำดับใน index.html แล้วเรียก initialize/render |
| `ui-theme.css` | Design tokens และ presentation ของ shared components ทุกหน้า | โหลดหลัง structural CSS ใน index.html; ไม่เปลี่ยน DOM IDs/JS initialization/Canvas styles |
| `crm.js` | ข้อมูลตัวอย่าง, utilities, navigation/modal, สินค้า/รูป/ราคา, เปิด wizard และบันทึกลูกค้า/สัญญา | เป็นเจ้าของ arrays กลาง; เรียก helpers การเงินจาก `customer-payments.js` และ wizard จาก `customer-wizard.js` เมื่อใช้งาน |
| `customer-payments.js` | normalize ledger, คำนวณเงิน/วันครบกำหนด, รายการลูกค้า/สัญญา/ประวัติ, แก้เงื่อนไข, เพิ่ม/แก้ไข/ลบรับชำระ/ส่วนลด และ KPI/กราฟ | อ่าน/เปลี่ยน arrays ใน `crm.js`; สร้าง markup ลง DOM; เรียกภาพสรุปจากปุ่มใน contract card |
| `overdue-interest.js` | ปฏิทินงวด/เครดิตส่ง, snapshot legacy, interest engine/policy history, auto remark/replay, allocation, Settings และข้อมูลเสริม Payment/Contract | ใช้ classic global helpers/arrays เดิม ไม่มี dependency หรือ ledger ชุดใหม่ แยกโมดูลเพราะเป็น domain ใหม่ที่คำนวณแยกจาก UI รับชำระเดิม |
| `transaction-summary.js` | สร้างข้อมูลสรุป วาด Canvas เป็น PNG ดาวน์โหลด/คัดลอก และจัดการ Object URL | ใช้ลูกค้าปัจจุบัน snapshot สัญญา ledger และ helpers การเงิน |
| `customer-wizard.js` | สร้างขั้นตอนฟอร์ม 4 ขั้น ย้าย DOM fields ตรวจ validity และแสดงสรุปก่อนบันทึก | เรียก helpers จากสองไฟล์แรก; ไม่เป็นเจ้าของการบันทึกสุดท้าย (`saveCustomer` อยู่ใน `crm.js`) |
| `AGENTS.md` | กติกาการพัฒนา | ใช้กับทั้งโปรเจกต์ |
| `docs/requirements.md` | พฤติกรรม กฎธุรกิจ และสถานะจริง/Mockup | เป็นภาพปัจจุบันที่ต้องตรวจให้ตรงโค้ด |
| `docs/changes.md` | บันทึกการเปลี่ยนแปลง | เพิ่มรายการเมื่อมีงานในอนาคต |
| `tests/transactions.test.js` | ทดสอบการแก้ไข/ลบรายการและการเงินผ่าน Node VM/DOM stubs | โหลด source จริงและใช้ `node --test` โดยไม่ต้องติดตั้ง dependency |

## ลำดับโหลดและเริ่มต้น

```text
index.html สร้าง DOM
  → crm.js
  → customer-payments.js
  → overdue-interest.js
  → transaction-summary.js
  → customer-wizard.js
  → initializeCustomerWizard()
  → initializePaymentData()
  → initializeInterestSettingsUI(), startOverdueClock()
  → renderProducts(), populateProductSelect()
  → renderCustomerRows(), renderContractRows(), renderPaymentRows()
  → switchDueField(), calculateNextDue()
```

Script เป็น classic scripts ไม่มี `import`/`export` ใช้ global scope ร่วมกัน ฟังก์ชันถูกเรียกจาก inline handlers และ event listeners; top-level `const`/`let` เป็น global lexical bindings จึงไม่จำเป็นต้องเป็น property ของ `window`

`initializeCustomerWizard` สร้าง `giftText`, `contractNote`, `initialDiscount` และ fields runtime ก่อน flow ที่ใช้ fields เหล่านี้ ส่วน `initializePaymentData` เติม compatibility fields ใน ledger และคำนวณยอดแทน `paid` ตัวอย่าง หลัง `renderPaymentRows` จะเรียก `renderFinancialOverview` เพื่อแทน KPI/กราฟและเพิ่มการ์ดแยกเงินจริง/ส่วนลด/ยอดตัดรวม

## ความสัมพันธ์ข้อมูล

```mermaid
erDiagram
    CUSTOMER ||--o{ CONTRACT : "อ้างอิงรหัสลูกค้า"
    PRODUCT ||--o{ PRODUCT_PRICE : "prices array"
    PRODUCT ||--o{ CONTRACT : "product_id"
    PRODUCT_PRICE ||--o{ CONTRACT : "price_id และ snapshot"
    CONTRACT ||--o{ TRANSACTION : "contract_id"
    CUSTOMER ||--o{ TRANSACTION : "customer_id ที่อ้างซ้ำ"
```

แผนภาพแสดงโมเดลเชิงตรรกะ ส่วนFK/ข้อบังคับSQLiteจริงอยู่ในserver/schema.sql ลูกค้าปกติสร้างพร้อมสัญญาหนึ่งรายการ แต่โค้ดยังรองรับภาวะไม่มีสัญญา `PRODUCT_PRICE` เป็น object ภายในสินค้า และ product master เดียวอ้างอิงได้หลายสัญญา ไม่มีการตัด stock อัตโนมัติ

### แหล่งข้อมูลและ fields

| ข้อมูล | Fields สำคัญ | หมายเหตุ |
| --- | --- | --- |
| `products[]` | `id`, `name`, `brand`, `model`, `capacity`, `color`, `description`, `status`, `prices`, `images`, `deletedAt` | `image` เดี่ยวเก่ามี fallback; `salePrice` และต้นทุนระดับสินค้า sync จากราคา active แรก |
| `product.prices[]` | `id`, `name`, `price`, `effective_date`, `active`, `purchasePrice`, `shippingCost`, `otherCost`, `supplierDiscount`, `totalCost` | วันเริ่มใช้ยังเป็น metadata; ต้นทุนคำนวณได้ใหม่ |
| `customers[]` | `id`, `name`, `age`, `nationality`, `phone` | ไม่ใช่ทะเบียนบุคคลที่ตรวจตัวตน คนเดิมอาจมีรหัสใหม่ |
| `contracts[]` | `id`, `customer_id`, `product_id`, `price_id`, `product_name`, `details`, `price_name_snapshot`, `base_price_snapshot`, `sale_price`, `cost_snapshot` | snapshot ไม่อ่านราคาปัจจุบันเพื่อคำนวณหนี้เก่า |
| เงื่อนไขสัญญา | `start_date`, `installment_type`, `frequency`, `due_day`, `minimum_payment`, `next_due_date`, `gift_text`, `contract_note` | `frequency`: daily/weekly/monthly; due_day เป็น null, 0–6 หรือ 1–31 ตามรอบ |
| ค่าสัญญาที่เติม/คำนวณ | `paid`, `status`, `contract_id`, `payment_frequency`, `due_rule` | `paid`/`status` derive จาก ledger; fields หลังเป็น compatibility |
| `transactions[]` | `id`, `transaction_id`, `transaction_type`, `contract_id`, `customer_id`, `transaction_date`, `transaction_time`, `created_at`, `updated_at`, `amount`, `payment_method`, `channel`, `note` | type เป็น payment/discount/interest_waiver; เวลาเก่าและส่วนลดเริ่มต้นอาจไม่มี; updated_at เติมเมื่อแก้ไข |
| metadata รายการ | `principal_amount`, `interest_amount`, `installment_count`, `installment_adjustment_reason`, `overdue_snapshot`, `auto_note`, `interest_snapshot`, `interest_snapshot_at_save`, `principal_remaining_after`, `interest_remaining_after` | amount คือเงินจริงทั้งหมดเฉพาะ payment; note เจ้าหน้าที่ไม่ถูกรวมทับด้วย auto_note; snapshots replay ตามวันรายการ |
| ปฏิทิน/ผิดนัดสัญญา | `overdue_schedule`, `overdue_status`, `overdue_days`, `overdue_installments`, `overdue_history` | anchor/signature/baseline สำหรับ legacy; history มีเฉพาะการกลับมาจ่ายจริง ไม่สร้างวันว่างใน ledger |
| ดอกเบี้ยสัญญา | `interest_policy_history[]` | version อัตรา/รอบ/ประเภท/ฐาน/วันเริ่ม/ลำดับ และ flags; copy global ตอนสร้าง ไม่อ้าง global ที่เปลี่ยนได้ |
| compatibility ของรายการ | `date`, `payment_date`, `payment_id` | วันที่ alias ถูก normalize; payment_id เป็น null สำหรับ discount; `payments` อ้าง array เดียวกับ transactions |
| ตัวเลือกชำระ | `paymentMethodLabels`, `paymentMethodSequence` | map รหัส→ชื่อใน `customer-payments.js`; ช่องทางเพิ่มใหม่ใช้ `methodNNN` |
| ตัวเลือกสินค้า | `productOptions`, `productOptionFields` | รายการแบรนด์ รุ่น สี ความจุ เริ่มจากข้อมูลสินค้า |

รหัสรายการใหม่ใช้ `TXN` และ `transactionSequence` ซึ่งเริ่มจากเลขสูงสุดใน id ตัวอย่างและเพิ่มขึ้นใน session จึงไม่ใช้รหัสที่เพิ่งลบซ้ำ รองรับ seed ที่ใช้ `PAY` ส่วนราคาใช้ `PR` และ `priceSequence` ไม่มีตัวสร้างรหัสที่รองรับการเขียนพร้อมกันจากหลาย client

## เส้นทางเปลี่ยนข้อมูล

1. **สินค้า:** `openProduct` คัดลอกราคา/รูปเป็น draft → แก้ฟอร์มและราคา → `saveProduct` ตรวจข้อมูลและเขียน `products` → sync ราคาแนะนำ → render ใหม่ การยกเลิกฟอร์มทิ้ง draft ราคา/รูป แต่การเพิ่มตัวเลือกสินค้าเป็นการเปลี่ยน options ทันทีใน session
2. **ราคา master:** `openPriceEditor('master')` → `savePrice` เปลี่ยน prices ของสินค้าจริง → `refreshPrices` sync และ render โดยไม่แก้สัญญาเก่า
3. **ลูกค้า/สัญญาใหม่:** `openCustomer` หรือ `openContract` → wizard → `saveCustomer` ตรวจสินค้า ราคา และไม่ซ้ำ customer_id → push ลูกค้าเมื่อเป็นโหมดใหม่ → push สัญญา snapshot → เพิ่มส่วนลดเริ่มต้นถ้ามี → refresh ยอดและหน้าแสดงผล
4. **รับชำระ/ส่วนลด:** `openPaymentForm` → เลือกลูกค้าและสัญญาที่เหลือ → `savePayment` ตรวจข้อมูล → `recordContractTransaction` append ledger → `refreshContractTotals` → คำนวณ due ตามประเภท/สถานะ → render รายการ รายละเอียด และภาพรวม
5. **แก้ลูกค้า/เงื่อนไข:** `openEditCustomer` → เก็บ terms ใน `editingContractDrafts` → `saveCustomerEdit` ตรวจทั้งหมดก่อนเปลี่ยนลูกค้า/terms → คำนวณ due ใหม่ → render รักษาราคา snapshot/ledger
6. **ภาพสรุป:** `transactionSummaryData` รวมลูกค้าปัจจุบัน สัญญา และ ledger → รอฟอนต์ → `transactionSummaryCanvases` → `toBlob('image/png')` → preview/Object URL และปุ่มดาวน์โหลด/คัดลอก ไม่มีการเปลี่ยนข้อมูลการเงิน
7. **แก้ไขรายการ:** ปุ่ม `data-edit-transaction` ใช้ document event delegation → `openEditTransaction` โหลดฟอร์มรับชำระเดิมและล็อกลูกค้า/สัญญา → `savePayment` ตรวจวงเงินโดยบวกจำนวนเดิมคืน → เปลี่ยน object เดิม รักษา id/created_at และ sync compatibility fields → `refreshAfterTransactionChange`
8. **ลบรายการ:** ปุ่ม `data-delete-transaction` → `requestDeleteTransaction` ตั้ง pending ID และเปิด confirm modal → `confirmDeleteTransaction` ใช้ `splice` บน array เดิม รักษา alias `payments` → `refreshAfterTransactionChange` คำนวณยอดและ due ใหม่ อัปเดต views และปิดภาพสรุปเก่าถ้าเปิดอยู่

## State ชั่วคราวและทรัพยากร

### Payment Gap และ Interest Preview Engine

- paymentGapState/scheduledIndexAfter ใน overdue-interest.js เป็น calculation กลางต่อ Contract ID: calendar slots/receipt จริง/หลายช่วง/วันซ้ำ/legacy baseline และ terminal gap เมื่อปิดด้วยส่วนลด ไม่สร้าง ledger วันว่าง
- installmentState เป็น compatibility adapter เท่านั้น ใช้ gap current metrics/first missed due/next scheduled due กำหนดสถานะ overdue/due/normal/closed โดยไม่สะสม minimum; overdue_principal/due_principal/outstandingOverdueAmount คง field ค่า 0 เพื่อไม่ทำ consumer เก่าพัง
- calculateInterestAccount ใช้ periods/currentPeriod จาก gap จำลองเงินต้นคงเหลือตามวัน/Effective Date แยก segments rate/base/day-count/gap เปลี่ยน ปัดยอดต่อ gap, current_gap_interest แยกจาก accrued รวม Prototype ไม่มีดอกเบี้ยจริงใหม่; Server Active delegate ไป InterestCore/ฐานงวดผิดนัด
- interestPreviewCache/paymentGapCache keyed โดยสัญญา/วัน/ลายเซ็น ledger/policy; invalidatePaymentGap ล้าง cache เฉพาะ ID ที่เพิ่ม/แก้/ลบ ตัวเลข input ไม่อยู่ใน key จึงไม่ replay history ซ้ำเมื่อเปลี่ยนยอด
- transactionPaymentFields ใช้ amount/principal_amount/interest_amount/principal_balance_before/interest_policy_at_save และ interest_snapshot_at_save เดิม snapshot รับจริงเก่าไม่ถูก preview เขียนทับ savePayment ปฏิเสธเปลี่ยนยอด/วันเวลาของ receipt ที่มีดอกเบี้ยจริงจนกว่าจะตรวจสอบ และ auditTransactionChange เก็บ before/after ใน session
- rebuildContractOverdue replay gap metadata/auto_note/current snapshots/ยอดก่อนหลัง/contract status ตามวันเวลา ไม่เปลี่ยน ledger amount/interest_amount/snapshot at_save; installment_count/เหตุผลเก่ายังเก็บไว้แต่ไม่กำหนดยอดค้าง
- Interest Settings history/snapshot รายสัญญา เพิ่ม day_count actual_calendar/fixed_30 สำหรับอัตรารายเดือน ยังคง default rate 1.25 ที่ state แก้ได้ ส่วน Prototype เปิดจริงไม่ได้; Server ใช้สถานะและการอนุมัติที่ตรวจสิทธิ์
- renderPaymentOverdue ใช้ข้อมูล paymentOverdueState แสดงเฉพาะ gap ปัจจุบัน; updatePaymentOverdue ใช้ paymentAllocation/engine เดิมสำหรับ principal/total/after และ preview-only hint ไม่มี clearOverduePayment หรือปุ่มเคลียร์
- paymentSummaryCards ครอบ quickPaymentCard/paymentOverdueCard เดิม; renderPaymentOverdue ปรับ is-normal/is-overdue, ซ่อน Badge ซ้ำ และอัปเดต quickPaymentDue จาก state เดิม ส่วน renderQuickPaymentCard สร้าง Header/meta/metrics/progress เท่านั้น CSS Grid ใน ui-theme.css ใช้ container payment-dialog ของ modal-box และ @container <=600px เพื่อยุบ 2 คอลัมน์เป็น 1 โดยไม่เพิ่ม event/resize listener หรือ calculation ใหม่
- History UI แยกเงินต้น/ดอกเบี้ยรับจริง/คงเหลือ ใช้ transactionNotes/metadata เดิม ภาพ Transaction Summary ใช้หัว9ข้อมูล/ตาราง4คอลัมน์และ display rows ของ gap/หนี้ดอกเบี้ย/เงินจริง ไม่แสดง preview เป็นเงินรับ คง Footerสาม action
- รายละเอียด mapping/สูตร/ข้อจำกัดอยู่ใน [Payment Gap & Interest](payment-gap-interest.md)
### ตารางลูกค้าและรอบคาดการณ์

- Customer Detail เรียก contractCardMarkup(c,true,true) ใช้ compact presentation branch จาก helpers เดิม รวม Header/ยอด4ช่อง/metadata/Progress และ link data-view-contract ผ่าน event delegation ไป showContractDetails; Contract Detail ยังคง contractCardMarkup(c,false) และ markup/actions เดิม CSS จำกัด #profileBlock ไม่เปลี่ยน consumer อื่น
- showCustomerProfile เพิ่ม customer-identity-card สำหรับข้อมูล5ช่อง พร้อม responsive 3/2คอลัมน์เมื่อแคบลง compact-contract ใช้4/2คอลัมน์ ไม่มีปุ่มชำระ/ดูรายละเอียดซ้ำบนการ์ด คงประวัติและ customerHistoryContractId เดิม

- `customerDueFilter` ใน `index.html` เป็น DOM state เริ่มต้น `due` ใช้ร่วมกับ search/status เดิม; `changeCustomerStatusFilter` เปลี่ยนเป็น `all` เมื่อเลือก closed และ `showAllCustomers` ล้างเฉพาะตัวกรองโดยรักษาคำค้น
- `customerDueDate` ตรวจรูปแบบ/วันปฏิทินจริงและไม่นับสัญญาปิด; `matchesCustomerDue` เปรียบเทียบวันกับ `todayBangkok`; `customerFollowUpRows` สร้างข้อมูลแถวและเลือกสัญญาที่ตรงตัวกรองโดยไม่เปลี่ยน arrays ต้นฉบับ
- `customerInstallmentTotals(list)` รวมราคาสัญญา เงินจริงส่วนเงินต้น ส่วนลด และคงเหลือผ่าน moneyCents/getContractPaid/getContractDiscount/getContractBalance; customerFollowUpRows ส่งเฉพาะ current contract ให้ helper เพื่อให้ขอบเขตตรงกับสินค้า/วัน/Wallet ส่วนสถานะลูกค้าใช้ customerPayableBalance ซึ่งแยกดอกเบี้ยออกจากเงินต้น
- progress ใช้ paidCents / saleCents × 100 ไม่รวม discount พร้อม guard ราคา <= 0 และจำกัด 0–100; customer-progress-line จัดแถบกับเปอร์เซ็นต์ toFixed(1) ทางขวาในเซลล์เดิม aria-valuetext อธิบายเงินจริง/ราคาสัญญา/ส่วนลด/ยอดเหลือ โดยไม่มี field หรือการบันทึก state ใหม่
- forecast เป็นค่าที่คืนในข้อมูลแถวจาก `computeNextDueDate(current.next_due_date, frequency, due_day)` ไม่ใช่ field ใหม่ใน contracts และไม่ถูกใช้กรอง due; `renderCustomerRows` แสดงเจ็ดคอลัมน์ พร้อม “พบ X ราย”, empty state, วันเกินกำหนดจาก UTC calendar difference, ยอดผ่อน/Progress Bar/เปอร์เซ็นต์สัญญาที่แสดง และ Tooltip ส่วนลด
- CSS Compact scoped เฉพาะ #customers; Info Icon ที่หัวรอบถัดไปใช้ native title/aria-label ไม่เพิ่ม tooltip library หรือลอจิก popup; ชำระล่าสุด/เลขสัญญาเอาออกจากตารางเท่านั้น รายละเอียด/ประวัติใช้ renderer เดิม
- Wallet ส่ง `data-quick-contract` ของสัญญาที่แสดงไปยัง `openQuickPayment(customerId,contractId)` แล้ว reuse ตัวเลือกสัญญาใน `openPaymentForm` เดิม เพื่อรักษาความตรงกันเมื่ออ่านข้อมูลเก่าหลายสัญญา
- การ refresh ยอด/กำหนดจริงหลัง save/edit/delete ยังใช้เส้นทางเดิม ตารางนี้คำนวณใหม่เพื่อแสดงผลเท่านั้น ไม่เปลี่ยน ledger/snapshot/เงื่อนไขหรือวันครบกำหนด

### Quick Payment และสรุปรายธุรกรรม

- Smart Quick Amount อยู่ใน customer-payments.js: smartQuickAmountHistory อ่าน contractLedger ของสัญญาที่เลือกเพื่อทราบยอดปิดเงินต้น คง buffer เฉพาะ 30 payment ที่เข้าเงื่อนไขล่าสุด และจัดอันดับ count/recency โดยใช้หน่วยสตางค์ ไม่รวมส่วนดอกเบี้ย/discount/waiver/payoff
- quickAmountHistoryCache เป็น Map<Contract ID, ranked cents[]>; prepareQuickAmountHistory เรียกจาก fillPaymentContract เท่านั้น (เปิดฟอร์ม/เปลี่ยนลูกค้าหรือสัญญา) โดยไม่เพิ่ม API หรือ data model field และ initializePaymentData เคลียร์ cache เมื่อเริ่มโหลด state
- recordContractTransaction invalidate หลัง commit; refreshAfterTransactionChange invalidate หลังแก้/ลบ เฉพาะ Contract ID ที่เกี่ยวข้อง ไม่วิเคราะห์ใหม่ใน writer หรือ customer renderer; paymentQuickAmountHistory ถือ snapshot ของ popup ปัจจุบันไว้จนเลือกสัญญา/เปิดใหม่
- renderQuickPaymentAmounts ใช้ snapshot ประวัติที่เตรียมแล้ว เลือก3ยอด/เติมdefaults ไม่ซ้ำตาม smartQuickAmounts เดิม แล้ว sort((a,b)=>a-b) เฉพาะ array ตัวเลขที่คืนมา ก่อน render คงขั้นต่ำ/ปิดยอดต่อท้าย ไม่แก้ ranking/cache หรือวิเคราะห์ history เพิ่ม

- Motion อยู่ใน CSS ของ `index.html` เฉพาะ `paymentModal`, `transactionSummaryModal`, ขั้นสรุป และ Toast ใช้ keyframes แบบครั้งเดียวสำหรับ opacity/transform ไม่มี animation library, layout animation, scroll listener หรือ timer เพิ่ม และมี media query ปิด motion เมื่อผู้ใช้ขอลดการเคลื่อนไหว; การปิดและ cleanup ใช้ JavaScript เดิมทันที
- `customer-payments.js` เพิ่ม `openQuickPayment`, card/quick amounts/ยอดหลังรายการ และ `quickPaymentState` โดยใช้ `paymentModal`, `openPaymentForm`, `fillPaymentContract` และ `savePayment` เดิม ไม่เพิ่ม script หรือเปลี่ยนลำดับเริ่มต้น
- `quickPaymentState.transactionId` เป็นตัวกันบันทึกซ้ำหลัง commit และ `paymentSaving` กันส่งระหว่างบันทึก; การสร้างภาพ/คัดลอก/ลองใหม่อ้าง `data` ของรายการที่บันทึกแล้ว ไม่เรียกเส้นทางบันทึก
- showQuickPaymentSummary ซ่อนฟอร์มและเปิด summary-only ใน modal เดิม ซ่อน Header/Step/Receipt Card/Progress เหลือ PNG/Footer; resetQuickPayment คืน Header/ฟอร์มและ cleanup ภาพเก่า finishQuickPayment คืน focus/select ช่องค้นหา
- `transaction-summary.js` แยก `renderTransactionSummary(data,targetId)` จากการเปิด modal เพื่อ reuse ตัววาดและปุ่ม PNG/คัดลอกรูปใน `transactionSummaryPages` หรือ `paymentSummaryPages`; ใช้ generation และ URLs ชุดเดียว เพราะ UI ใช้ทีละ modal
- recordedTransactionSummaryData ยังคำนวณ receipt metadata before/after/details จาก IDจริง แต่ lines สำหรับภาพมีเฉพาะหัวลูกค้า9ข้อมูล ไม่ prepend receipt/store/ID และไม่ render receipt card ซ้ำ
- paymentHistoryHeader reuse หัวตารางลูกค้า/สัญญา มี File Icon/data-summary-contract จุดเดียว ใช้ event delegation เดิมเรียก openTransactionSummary(contractId) ทั้งสัญญา; paymentHistoryMarkup คง6คอลัมน์และไม่มี Badge/contract ID ใน date cell ส่วน transactionActionsMarkup เป็นสอง icon ใช้ handlers แก้/ยืนยันลบเดิมร่วมตารางการชำระด้วย
- customerHistoryContractId เป็น UI state เดิม: single contract เลือกให้อัตโนมัติ multi contract ต้องเลือกผ่าน customerHistoryContract ก่อนดู/สรุป filterCustomerPaymentHistory ตรวจ membership และอัปเดต rows/dataset/disabled ของปุ่ม ไม่สร้าง ledger/filter model ใหม่ และรักษาค่าที่เลือกเมื่อ showCustomerProfile(id,false) refresh หลังแก้/ลบ
- transactionHistoryNotes ใช้ transactionNotes(t,false) เดิม รวมประเภทพิเศษ/ช่องทาง/auto/manual เป็นข้อความแสดงผล ตัดว่าง/dedupe เฉพาะ UI ไม่แก้ note ใน model หรือ layout ภาพ Transaction Summary
- `renderTransactionSummaryFooter` ใช้ Footer ร่วมกันทั้งสอง popup; `transactionSummaryMedia` เก็บ Blob และลิงก์ PNG เดิมแยกหน้าให้ `downloadTransactionSummary` และ `copyTransactionSummaryImage` ใช้ ตัวเลือกหน้ารองรับหลายหน้าโดยไม่มีปุ่มซ้ำใต้ภาพ Preview/Download/Copy ใช้ PNG Blob เดียวกัน ไม่คำนวณยอดเงินใหม่
- Clipboard รูปภาพตรวจ secure context/ความสามารถและกันคัดลอกซ้อน; Toast สำเร็จแสดง 3 วินาทีและตรวจ media identity เพื่อไม่แจ้งสถานะทับ popup ใหม่ `releaseTransactionSummary` เคลียร์ media/Toast/URLs และ generation เดิม Retry อยู่ใน Footer เฉพาะสร้างภาพล้มเหลว ส่วนลูกค้าคนถัดไป reuse `finishQuickPayment` หรือปิดสรุปประวัติแล้ว focus/select ช่องค้นหา

- transactionSummaryData replay เงินต้น/หนี้ดอกเบี้ยจาก ledger ทั้งหมดตามวัน/เวลา/ID สร้างกลุ่ม displayRows ขาดส่ง/หนี้เพิ่ม/เงินจริงก่อนเลือกกลุ่มล่าสุดไม่เกิน TRANSACTION_SUMMARY_CONFIG.MAX_SUMMARY_ROWS=15 ไม่ตัดกลางกลุ่ม ส่วนลดใช้ note/ธนาคาร “-” วันเวลาจริงและประวัติเต็มคงเดิม
- transactionSummaryCanvases วาด displayRows ใน4คอลัมน์360/180/240/220px บน Canvas1080/หัว9ข้อมูล คอลัมน์แรกเทาอ่อน ขาดส่งแดงอ่อนทั้งแถว ส่งยอดเงินจริง/หนี้เพิ่มติดลบ ตัวเลขขวา/ช่องทางกึ่งกลาง ไม่มีชื่อเรื่อง/ร้าน/ID ใช้ line30/paddingบนล่าง6/middle baseline แบ่งหน้าราว6000px เฉพาะจำเป็น คง wrapSummaryText/Intl.Segmenter/generation/Blob/URLs ดู [รายละเอียดภาพ](recorded-interest.md)
### State และทรัพยากรส่วนอื่น

- UI theme แยกเป็น ui-theme.css กำหนด tokens กลางและ overrides เฉพาะ presentation ดู [Design System](ui-design-system.md); app ใช้ CSS Grid (sidebar width + minmax(0,1fr)) และ main min-width:0/max-width:none Sidebar sticky สูง100dvh มี nav flex1/overflow-y:auto แยก scroll ส่วน modal/backdrop ธุรกรรมเดิมอยู่เหนือ z-index Sidebar ไม่แก้ positioning modal
- appSidebar ใช้ appNavigation/nav-btn/data-page/SVG/go เดิม ครอบกลุ่มเดิมเรียง dashboard/products/customers/contracts/payments/reports/settings เพิ่ม nav-label/aria-label สำหรับ icon-only; go ยังสลับ .page.active/aria-current และเรียก closeSidebarDrawer โดยไม่เปลี่ยน Page ID/routing
- initializeSidebar ใน crm.js ทำเฉพาะ UI หลัง markup โหลด อ่าน installmentCRM.sidebar (collapsed/expanded) ผ่าน guarded LocalStorage; ถ้าไม่มี preference ใช้ matchMedia <=900px เป็นค่าเริ่มต้น ไม่มีการเขียนข้อมูลธุรกิจลง storage
- setSidebarCollapsed/toggleSidebarCollapse เปลี่ยน class และ preference แยกจาก Drawer; toggleAppNavigation เปิด mobile <=560px, closeSidebarDrawer ปิด/คืน focus/คืน inert เมื่อเลือกเมนู/Escape/backdrop/เปลี่ยน viewport มี Tab trap ขณะ Drawer เปิด และเปิด role dialog/aria-modal เฉพาะ Drawer
- showSidebarTooltip/hideSidebarTooltip reuse ชื่อ aria-label แสดง tooltip fixed ภายนอก nav ที่ scroll เพื่อไม่ถูก clip เมื่อ hover/focus icon-only Desktop; ซ่อนเมื่อออกจากปุ่ม/scroll/Escape/go/collapse ใช้ CSS transition 180ms และปิดเมื่อ reduced-motion
- renderFinancialOverview ใช้ยอดเงินเดิม ส่ง series ให้ renderPaymentTrend สร้าง SVG เส้น/คำอธิบาย/จุด focus ได้ กราฟบนมือถือเลื่อนภายในเพื่อรักษาขนาด label ไม่ใช่แก้ Canvas renderer ของ transaction summary
- renderDashboardFollowUp อ่าน installmentState/customerPayableBalance และสัญญาจริง แทนกล่องตัวเลขคงที่เดิมใน Dashboard/Reports ผ่าน refresh การเงินเดิม ไม่เพิ่ม timer/API/profile ผู้ใช้จำลอง

- Navigation ใช้ `.page.active`; visible profile/detail IDs ใช้ refresh หน้าที่กำลังดู ไม่มี persistence ของเส้นทาง
- Modal ใช้ `.modal.open`, `modalTriggers` และ `body.modal-open` พร้อมคืน focus, Escape, Tab loop และปิดเมื่อคลิกพื้นหลัง
- Menu สินค้า/ราคา/ลูกค้าเก็บ ID และ trigger ใช้ event delegation กับ `data-*` เพื่อรองรับ HTML ที่ render ใหม่
- Wizard ใช้ `customerFormMode`, `customerWizardStep`, `selectedPriceSnapshot` และ DOM; snapshot ที่เลือกถูก freeze และคัดลอกเป็น scalar เมื่อบันทึกสัญญา
- ฟอร์มรายการใช้ `editingTransactionId` แยกโหมดเพิ่ม/แก้ไข; เปิดเพิ่มใหม่จะ reset โหมดแก้ไข ส่วนลบใช้ `pendingDeleteTransactionId` และตรวจ modal เปิดก่อนยืนยัน
- รูปสินค้าใช้ `productImageDraft`, Object URLs และการ revoke รูปที่ไม่ถูกอ้างแล้ว; เก็บ URLs ในสินค้าเฉพาะ session
- ภาพสรุปใช้ `transactionSummaryUrls` และ `transactionSummaryGeneration` เพื่อ revoke เมื่อปิด/เปิดใหม่ และไม่แสดงผล async ของ generation เก่า

## ขอบเขตความถูกต้องและส่วนที่ยังขาด

- Prototypeเก็บเงินเป็นNumber/arrays; Serverใช้integer cents/schema/Atomic Transaction ส่วนobjectsหน้าเว็บยังเป็นviewcacheที่รักษาhelperเดิม
- การอ้างอิง ID และความเป็นหนึ่งสัญญาต่อลูกค้าตรวจผ่าน functions ไม่ใช่ข้อบังคับของ storage; helper บางตัวยังวนหลายสัญญาเพื่อแสดงข้อมูลเดิมได้
- ข้อมูลลูกค้าในภาพสรุปใช้ค่าปัจจุบัน จึงไม่ได้ snapshot ประวัติชื่อ/เบอร์ของลูกค้า
- Server เพิ่ม backend/auth/SQLite/Backup/Restore แล้ว ยังไม่มี external identity provider, bank integration หรือการส่งข้อมูลให้ลูกค้าโดยตรง
- มีชุดทดสอบ `node --test tests/transactions.test.js` ใช้ Node built-in runner และ DOM stubs ยังไม่มี build step หรือชุด browser end-to-end รายละเอียดการตรวจแต่ละครั้งอยู่ใน changes

## Payment Milestone

`customer-payments.js` เป็นเจ้าของ `paymentMilestoneConfig`, `calculatePaymentMilestones` และ renderer ของ Popup แบบอ่านอย่างเดียว ใช้ `moneyCents`, `getContractPaid` (ผ่าน `transactionPrincipal`) และ `getContractBalance` เดิม จึงแยกเงินจริง/ดอกเบี้ย/ส่วนลดและใช้ราคาสัญญา snapshot โดยไม่มีการเขียน ledger หรือแก้ Payment Gap/Interest

`paymentMilestoneButton` สร้าง trigger เท่านั้น ไม่คำนวณเป้าหมายใน Customer List/Card; event delegation เรียก `openPaymentMilestone(customerId, contractId)` ซึ่งเลือกสัญญาที่ส่งมาและ populate Dropdown เฉพาะข้อมูลหลายสัญญา `renderPaymentMilestone` คำนวณเมื่อเปิดหรือเปลี่ยนสัญญา ไม่มี cache/API ข้อมูลสถานะ UI มีเพียง customer ID และ select ปัจจุบัน

Markup `paymentMilestoneModal` อยู่ใน index.html ก่อน scripts ใช้ openModal/closeModal เดิม crm.js เพิ่มการรวม tabindex ที่ไม่ใช่ -1 ใน focus trap เพื่อให้เข้าถึงบริเวณตารางได้ด้วยคีย์บอร์ด Styles ใช้ tokens ใน ui-theme.css และไม่เปลี่ยน Modal การชำระหรือภาพสรุป
## Compact Payment Form Layout

index.html ครอบ Summary Cards/fields/errors ด้วย `.payment-form-body` ภายใน paymentForm และวาง paymentFooter เป็น sibling ใช้ flex column/max-height90dvh เฉพาะ quick-payment ที่ยังไม่ใช่ summary-only ทำให้ scroll เฉพาะ body และคง Header/Footer ในพื้นที่ Modal ภาพสรุปยังใช้ section/renderer เดิม

`syncPaymentTypeSegments` อ่าน options/selected/disabled จาก transactionType เดิม ปุ่มเรียก switchTransactionType แล้วใช้ validator/savePayment เดิม updatePaymentOverdue sync disabled state หลังคำนวณ ไม่มี calculation ชุดใหม่ Step DOM IDs คงไว้เพื่อ compatibility กับการ reset/summary แต่ซ่อนตลอดใน UI

allocation preview ที่ไม่มีดอกเบี้ยรับจริงถูกซ่อนเฉพาะ Quick Payment; เงินต้นหลังรายการยังอัปเดตจาก helper เดิม และฟอร์มแก้ไขเดิมยังแสดง allocation `savePayment` เพิ่มข้อความกำลังบันทึก/aria-busy ภายใต้ lock เดิม เปลี่ยนหมายเหตุเป็น single-line input พร้อมรักษาข้อความเก่าหลายบรรทัดเมื่อบันทึกแก้ไขโดยไม่ได้เปลี่ยนหมายเหตุ
## Server-authoritative financial path

```text
Browser (classic scripts + backend-client.js)
  → same-origin Session/CSRF/Idempotency API (server/app.js)
  → permission + currency + snapshot + legal basis validation
  → server/finance.js + shared interest-core.js / payment-gap-core.js
  → SQLite BEGIN IMMEDIATE
     business ledger + assessment + revision/adjustment + audit + idempotency result
  → COMMIT → hydrate existing arrays/UI from authoritative state
```

- `server.js`: init-admin/start/backup/restore CLI, localhost binding และ environment configuration
- `server/runtime-lock.js`: exclusive startup lock ตรวจ PID เจ้าของก่อนกู้คืนล็อกค้าง รองรับไฟล์เลข PID เดิมและ JSON พร้อม ownership token รุ่นใหม่ cleanup เฉพาะล็อกของตนเอง ก่อน createApplication สำหรับคำสั่ง start
- `server/schema.sql`, `server/migration-2.sql`, `server/database.js`: schema version2 อัปเกรดจาก v1 แบบ transaction, FK/CHECK, triggers ล็อก Policy ที่ถูกอ้างอิงและประวัติการเงิน, integer cents, WAL/FULL, tombstones และ snapshot Backup
- `server/auth.js`: salted parameter-versioned scrypt, session hashes, roles; ไม่รับ actor/role จาก client
- `server/app.js`: static whitelist, same-origin API, session/CSRF/rate limits, Atomic mutation, optimistic metadata revision และ reviewed adjustment tokens
- `server/finance.js`: Server validations/quote/ledger replay/new receipts ดึงข้อมูลจากฐานจริง ใช้ shared core แทน DOM stubs หรือ copy สูตร UI
- `interest-core.js`: pure browser/CommonJS engine, legal schedule/approval guards, exact fractions, actual paid/waived/outstanding/credit และ reconciliation; config.referenceRate=1.25/referencePeriod=daily เป็นค่าแนะนำที่ผู้ใช้ยืนยัน และ estimate ใช้ fraction/denominator เดิม ไม่มี storage/auth side effects โดยไม่แทนที่ snapshot ที่อนุมัติของสัญญา
- `payment-gap-core.js`: ย้าย calendar/gap ที่มีอยู่มาใช้ร่วมกัน Wrapper/cache ใน overdue-interest.js ยังอยู่ ทดสอบcalendar/gapเดิมทั้งหมด
- `backend-client.js`: login/hydration/persist operations/actual interest breakdown/Settings/ผู้ใช้/Audit/Backup; file modeไม่เรียกServerและเปิดActiveไม่ได้
- `policy-settings-core.js`: canonical settings/fingerprint ร่วม Frontend/Backend ป้องกันเวอร์ชันซ้ำ ไม่รวม identity/version/approval timestamp ในการเทียบค่าธุรกิจ
- `server/policies.js`: ตรวจอ้างอิงจากสัญญา ธุรกรรมรวมที่ลบแล้ว assessment และ revision เพื่อกำหนดสิทธิ์แก้/ลบและระบุรายการซ้ำ โดยไม่แก้ Reference เดิม
- `interest-settings.js`: โมดูลหน้าตั้งค่าเดิม เก็บเป็น source เดิมแต่ไม่โหลดใน index.html และไม่แสดง UI ตั้งค่า/ประวัติดอกเบี้ยแล้ว
- `interest-card-core.js`: shared defaults/review สำหรับข้อเสนอราย transaction ดึง Payment Gap/เงินต้นจริงเอง ไม่เชื่อ original values จาก client ตรวจอัตรา/วัน/ฐาน/ยอดกับสิทธิ์เรียกเก็บเดิม
- `editable-interest.js`: Pencil/edit/reset/cancel/confirm/manual override เฉพาะ popup ปัจจุบัน ย้าย input ดอกเบี้ยเดิมเข้า Card ใช้ footer และ handler รับชำระเดิม ไม่เพิ่ม Modal

Presentation ของ Summary Cards ใช้ readout แยกจาก input เดิม: โหมดปกติซ่อน editableInterestGrid และแสดงวัน/ยอด/บรรทัดอัตรากับฐานด้วย textContent; Edit Mode ใช้ IDs/input/model เดิม ไม่มีการคำนวณเงินอีกชุด ข้อผิดพลาดแสดงจากการกระทำที่ไม่ผ่านเงื่อนไข ไม่แสดงข้อความรอยืนยันค้างไว้ CSS override เฉพาะ Payment Popup ให้ 50:50/ความสูงตามเนื้อหา/24px และยกเลิก margin-top:auto ของ Progress Bar ไม่เปลี่ยน Footer หรือ Backend

ตั้งแต่ Less Clicking 2026-12-08 ถอด Checkbox/temporary confirmed state ออกจาก Card; editableInterestPayment คืนข้อเสนอให้ Footer ทันที ส่วน backend-client ขอ payload ด้วย confirm:true เฉพาะเมื่อ Submit ปุ่มหลัก ส่ง flag เดิมเพื่อยืนยันเจตนา Backend/Core guard ไม่เปลี่ยน ไม่ใช้การเช็ก Checkbox ฝั่ง client เป็นฐานอนุญาต กด Save ขณะ Editor เปิดจะอ่าน draft และส่งตรวจได้ ไม่มีเงินเข้าระบบหาก Server ปฏิเสธ

index.html โหลด interest-core/payment-gap-core/interest-card-core ก่อน crm.js คง relative order ของไฟล์เดิม เติม backend adapter หลังโมดูล UI ตามด้วย editable-interest.js แล้วเรียก initializeBackend หลัง initialize/render เดิม ไม่มีการ initialize หน้าตั้งค่าดอกเบี้ย `contract-documents.js` เป็นงานที่พักไว้ คงอยู่ตาม working tree ไม่ถูกนับว่าเสร็จ

Source `calculateInterestAccount` ใช้ Sandbox เดิมในPrototype/Preview และใช้ InterestCore ในServerActive Cache key รวม legal terms/policy/allocations แยก per-contract การกรอกจำนวนเงินไม่เรียก API ซ้ำ Server คำนวณใหม่ก่อน Commit เสมอ

ข้อมูล policy/contract snapshot/transactions เป็น authority ในSQLite ส่วน arrays หน้าเว็บเป็น view cache เท่านั้น Statements/Milestone ยังอ่าน helpers เดิมหลังhydrate ดอกเบี้ยรับจริงไม่เป็นเงินต้นการผ่อน และschema/historyเก่าไม่ถูกทิ้งเมื่อมีอัตราใหม่

JSON objects ในโมเดลหน้าเว็บยังมี Number เพื่อ compatibility แต่ Server แปลง/ตรวจและจัดเก็บเงินด้วยinteger cents พร้อมตรวจความแม่นยำก่อนเข้าledger ส่วนดอกเบี้ยใช้BigInt fractions ข้อจำกัดเก่าว่าไม่มีSQLtransactionใช้เฉพาะPrototype

สถานะสัญญาServer deriveจากเงินต้นและดอกเบี้ยที่ยังค้าง ไม่ปิดด้วยเงินต้นอย่างเดียว Runtime transaction ID ใหม่ใช้monotonic time + random nonce ไม่ใช้เลขหลังRestoreซ้ำ ส่วนLegacyIDsเดิมและCustomer/ContractIDยังคงอ้างอิงได้
