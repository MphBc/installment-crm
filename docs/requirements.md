# ฟีเจอร์และ Business Logic ปัจจุบัน

Unpaid contract product editing (2026-12-28): supersedes the blanket existing-snapshot lock only for an explicitly reviewed product change with no historical transaction of any type (including void/deleted history), no booked interest/approved legal terms and operator confirmation that delivery has not occurred. The existing customer editor shows shared searchable Product/SKU and Price controls with current contract defaults/custom sale, live central financial preview, shared private product image and authoritative server-derived product/cost snapshots. Reasons and undelivered attestation are required for a change. Keep original terms, IDs, ledger and pinned documents; append before/after product revision plus atomic audit. Existing-history/delivered cases remain blocked pending an approved replacement/carryover workflow. Supabase is capability-gated on the separate manual SQL in [contract-product-edit](../supabase/contract-product-edit/README.md); no automatic migration/deploy or financial formula change.

Customer archive/restore update (2026-12-28, supersedes earlier deletion restrictions): Admin may archive customers in every financial status, including active contracts/debt and historical payments. One reasoned confirmation shows customer/code, contract/debt/transaction/attachment counts. Archive preserves all financial records, report scopes, files, UUIDs and reserved codes. Normal new receipt/contract workflows are blocked until Admin restores through Customer List → ลูกค้าที่ลบ. Both actions require fresh server permission, atomic audit, revision and idempotency checks. Existing customer JSON metadata/attachment count RPC suffice; no schema change. Product replacement remains pending the missing handover/revision policy decision; existing contract snapshot editing is not enabled.

Customer editor responsive correction (2026-12-28): Desktop fields use 3–4 columns, Tablet 2 and Mobile 1; long product text and searchable nationality controls must not create horizontal scrolling. Keep body-only vertical scrolling and visible header/footer. Existing contract product/price snapshots remain immutable: Git history contains read-only product/price fields, not a replacement workflow. Do not introduce editable product/price selection for an existing contract without a separately reviewed backend workflow; new-customer SKU/price selection is unchanged.

Wide Customer Edit / Admin deletion (2026-12-28): reuse the single customer editor with a 1,200px maximum width capped at 95vw, four-column desktop fields and compact read-only contract snapshot/ledger summaries. Responsive fields and body-only scrolling keep header/footer visible; contract selection and drafts remain. Only Admin may soft-delete a customer, with a required reason and one inline confirmation. The backend rejects active contracts or any financial history, including voided/deleted transactions, rechecks within the existing atomic catalog mutation and records the actor/time/reason in audit. Preserve customer IDs, contract/document references and running-number reservations. No schema/RPC/RLS change or SQL run. [Implementation and verification](customer-edit-and-deletion.md).

Inline Customer Attachments (2026-12-28): replace the upload popup/button with a purple dashed Cloud Upload area above the existing attachment table, approximately 112px at tested widths. Click/keyboard file picker and multi-file drag/drop start validated uploads automatically, with individual progress/retry/removal and no confirmation step. Reuse existing UUID/checksum, Auth/private Storage and backend validation. Queues are scoped to each customer and survive tab/customer switching in the current page; completed files update metadata/count immediately and disappear from the progress list. Customer Detail file drops outside the zone cannot navigate the browser; ordinary text drag and other pages remain unchanged. No new SQL/schema/API or financial change.

Customer Detail edit entry (2026-12-27): one Pencil + แก้ไขข้อมูล button at the top-right of the customer identity card opens the original customer/contract edit form and its existing contract selector. Removed the header More menu (its only command was edit) and duplicate product-card pencil, including unused menu/editor handlers. Preserve original payments permission for customer/contract catalog updates; Viewer cannot open the editor and the backend remains authoritative. No API/schema/financial change.

Customer Attachments (2026-12-27): Customer Detail shares its original history card with default History / Attachments (count) tabs and per-tab scroll. Lazy paginated metadata; multi-file upload up to configurable 10 MiB each; PDF/JPEG/PNG/WebP/DOC/DOCX/XLS/XLSX; note, real transfer progress and stable-UUID partial retry. Authorized preview/download/rename/note/soft deletion reuse Node/Supabase Auth and existing role permissions. Proposed private bucket and independent attachment table/RPC require separate manual SQL review. Generated contract_documents and financial logic remain unchanged. No binary/Base64 DB storage, public bucket, exposed signed URL or fallback database. [Files, tests and staging setup](customer-attachments.md).

Installment progress and lean SKU wizard (2026-12-27): displayed sending amount = actual principal paid + principal discounts/promotions, without interest or waivers; keep ledger debt and cash/revenue/profit/cost rules. Existing netAmount/netProgress now carry this derived meaning; the old delivery eligibility calculation is kept separately pending policy review. Milestones show three columns and only highest reached target is purple. Customer Wizard selects one SKU then its active tier, shows a compact summary and explicitly reviews stale quotes/custom-price replacements. No schema/RPC/RLS change or historical rewrite. See [progress rules](installment-progress.md) and [SKU workflow](lean-customer-workflow.md).

Searchable selection/images (2026-12-27): enhance existing customer product/variant/price and add/edit nationality fields with keyboard-searchable lists and client pagination. Preserve native IDs, dependent selection, form data and immutable contracts. Reuse existing product images; optional color images share metadata across capacities. Authenticated thumbnails replace full original Base64 in public state; no new table/RPC/RLS or Storage migration. See [screens, storage, tests and limits](searchable-product-images.md).

Product variants (2026-12-27): one parent model, creatable capacity/color chips, persistent UUID/SKU per combination and independent existing price tiers/costs. Active-only SKU selection creates immutable contract snapshots. Preserve old IDs, costs and financial/payment rules. Capability-gated on the reviewed 14-table Supabase schema; no automatic migration/deploy or inventory. See [usage, rollout and validation](product-variants.md).

Navigation/Settings (2026-12-26): keep seven original page IDs/routes, with Thai labels ภาพรวม, สินค้า, ลูกค้า, สัญญาผ่อน, ธุรกรรม, รายงานการเงิน, ตั้งค่า. Group data and finance separately; show only authorized navigation using server-derived permissions without changing the role matrix. Settings uses compact grouped lists and original forms in guarded subviews, with breadcrumb/back and refresh restoration. Overview is operational (no financial analysis charts); Transactions uses the central ledger display/actions; Financial Reports retains its compact analytics. Only configured existing handover policy may mark a contract ready. See [actual modules, role matrix and checks](navigation-settings.md).

Financial Reports (2026-12-26): Reports is an analytics dashboard with six KPI cards, six charts, one Thai date range filter (default current month), refresh/update time and permission-checked Excel/CSV export. Cash/paid interest/discounts are period flows; debt, cumulative net and disjoint contract status are as-of the final date. Owner approved gross profit = contract sale minus snapshot cost for contracts opened in the selected interval; cost uses that same cohort. This is not cash-realized profit. Missing snapshot costs stay unknown. Only existing Admin/Manager financials permission may access the backend aggregates. No transaction-management table/actions are added; optional existing device-profit details remain collapsed. See [formulas, data sources, tests and limits](financial-dashboard.md).

Brand Loading (2026-12-25): initial open/refresh/session restoration shows a fullscreen white, centered Future AK One loader using the existing purple token, temporary F or centrally configured PNG/SVG/WebP logo, indeterminate progress and reduced-motion support. Login/customer data stay unavailable until authorization/bootstrap completes. Hide immediately on readiness without minimum duration. Network/timeout failures stop loading and offer Retry without invalidating the session; ordinary CRUD retains local/button loading. See [Brand Loading](brand-loading.md).

Customer running codes (2026-12-25): Admin can set a nonnegative integer pointer in Settings; a new empty store starts at 0, which is a valid customer code. Existing configured values are preserved; stores with old customers but no pointer suggest max(existing)+1 until initialized. Manual codes skip occupied values without advancing the pointer; suggested codes advance only when the save commits. Exact decimal strings follow the existing 30-digit customer-ID bound. Existing customer IDs/UUIDs and contract/financial snapshots remain unchanged. No Local Storage fallback or migration is added.

Login/session (2026-12-25): eye toggle, guarded loading without a Login-success toast, same-origin HttpOnly cookie restore, current-main-page restore, and transient-network tolerance. Supabase registry lifetime is seven days with 24-hour inactivity, enforced by separately reviewed SQL 11 plus backend checks, not a seven-day JWT. This supersedes earlier memory-only normal-session limitations; Invite/Reset remain separate. Requires manual staging SQL review/run; see [session guide](session-management.md).

Transaction deletion confirmation (2026-12-25, automatic workflow): opening the compact modal automatically previews the original managed DELETE/replay without a reason or write. Backend classifies related transaction effects, historical interest, overdue-override relationships and contract status; uncomplicated removal requires one confirmation, complex effects require a separate final confirmation tied to the latest preview and reason. Reason remains required to commit. Loading/failed previews disable deletion; stale revisions trigger a fresh preview and explicit reconfirmation. No financial formula, schema/RPC/RLS/role, soft-delete or audit retention changes.

Render startup (2026-12-23): hosting/provider configuration must be validated before touching SQLite. Supabase mode must not create a SQLite administrator or fall back after a configuration/network failure. Render requires explicit production/provider settings; financial and authentication rules are unchanged. See [deployment checklist](render-deployment.md).

Forgot Password (2026-12-23): public self-service reset with neutral responses, bounded backend/UI cooldown, configured Supabase recovery redirect and the shared invite/reset page. Existing profile/RLS guards and financial logic remain unchanged. User explicitly deferred the existing memory-only Supabase reload-session limitation. See [setup, tests and limitations](forgot-password.md).

User Invitation (2026-12-23): Supabase users are invited by email and set their own passwords on `set-password.html`. Password readiness is checked in the backend and restrictive RLS; roles remain profile-owned. Requires separately reviewed SQL 10 and matching Supabase redirect/password settings. See [flow and staging tests](user-invitation.md). No live emails, SQL or production deployment were performed in this task.

Supabase Backend Phases 1-3 (2026-12-11): [current implementation, trust boundary, mapping, environment and staging gates](supabase-backend.md). Explicit provider selection now supports Supabase Auth and a 13-table server-only RPC adapter; SQLite remains available only when explicitly selected. Existing financial cores are unchanged. No live SQL, automatic data migration or production deployment was performed. Earlier Supabase diagnostics-only/adapter-not-implemented entries below describe historical stages, not this implementation.

อัปเดต ณ 2026-12-06 (Asia/Bangkok) จาก Source Code ปัจจุบัน รวม Payment Gap และ Modern Minimal UI เอกสารนี้อธิบายพฤติกรรมปัจจุบัน ไม่ใช่รายการฟีเจอร์ที่วางแผนจะทำ

## สถานะระบบและความหมายของคำว่าใช้งานได้

SQL Migration Draft 2026-12-11: ผู้ใช้ขอ5ไฟล์Copyเข้าSupabaseSQL Editorได้ จัดไว้ใน [Migration Pack](../supabase/migrations/README.md) ไม่Executeเอง อ่านActualด้วย01ก่อน 02/03อยู่ในMaintenanceและblockข้อมูลไม่พร้อม ไม่มีการลบ/เดาปรับยอดเดิม RLSไม่ถูกปิด 05เป็นoperationalrollbackที่เก็บField/Tableใหม่และปฏิเสธเมื่อมีข้อมูลเปลี่ยนหลังMigration ร่าง13ตารางใช้2ตารางเสนอจากSource ไม่อ้างว่าได้รับERD13ฉบับเต็มแล้ว

Render/GitHub Pages preparation 2026-12-11: FrontendมีAPI Base URL/CORS exactorigin/Node opaque sessiontokenเฉพาะmemoryสำหรับcross-origin โดยยังตรวจCSRF/Roleเดิม ไม่มีHTTP mock/localStoragefallback ผู้ใช้เลือกSupabase แต่CRUD/AuthยังSQLite จึงblockProduction provider=supabaseจนadapterพร้อม ไม่แอบใช้SQLiteแทน ได้ContextDDLแล้วแต่ยังขาดRLS/catalogและSnapshot/Atomic mapping ดู [Render Deployment](render-deployment.md) และ [Schema Review](supabase-schema-review.md) ยังไม่Deployจริง

Supabase Phase1 2026-12-11: ติดตั้งSDK/Config/Lazy Singleton/Read-only Diagnostics แยกจากSQLiteเดิม ไม่เปลี่ยนCRUD/UIหรือMigration ตรวจCSV99Fields/11Tablesที่ผู้ใช้ให้แล้ว แต่ยังไม่มีProject URL/Publishable Key/DDL/RLSจริง จึงยังไม่ยืนยันConnection/Schema/RLS โปรดดู [Integration Report](supabase-integration.md) และ SQLตรวจcatalogแบบอ่านอย่างเดียว ไม่สร้างTable/Field/Policyให้เอง

Quick Payment Compact Layout 2026-12-09: ตามคำแก้ไขล่าสุดคืนความกว้างเดิมผ่าน --modal-payment-width (880px) ไม่ขยายเพื่อบังคับNo Scroll; ขนาดไม่เกิน96vw/95dvh ช่องจำนวนเงิน46px ปุ่มยอดด่วน34px วันที่/เวลา/ช่องทางอยู่แถวเดียวกัน Card ขาดส่งและลูกค้าสูงเท่ากันบนDesktop คงการแก้ไขและยืนยันดอกเบี้ย ปุ่มยืนยันต้องรับการคลิกจริงโดยไม่ถูกHeaderทับ หมายเหตุเพิ่มเติมพับเริ่มต้น แต่เปิดเมื่อมีข้อความ/ข้อผิดพลาดหรือเป็นเหตุผลบังคับของส่วนลด/ยกเว้นดอกเบี้ย ซ่อนเฉพาะข้อความขาดส่งซ้ำใต้วันที่ ไม่ลบหมายเหตุอัตโนมัติ เมื่อพื้นที่ไม่พอหรือเปิดส่วนเพิ่มเติมให้เลื่อนภายในBodyจริง โดยFooterไม่ทับเนื้อหา ไม่มีการเปลี่ยนการคำนวณ/Validation/Quick Amount/Transaction Summary

Realistic Test Data / Customer List 2026-12-09: Fixture ชื่อคนไทยสมมติ/สินค้าแบบใช้งานจริง แยก Scenario/Batch ใน JSON Metadata และคง signature ยืนยันรุ่นเก่า มีเครื่องมือ offline refresh เฉพาะข้อมูลที่ยืนยันและ remove เฉพาะ batch โดยเก็บ production/shared master/audit รายชื่อลูกค้าคง7คอลัมน์ กำหนดชำระแสดงเฉพาะวันที่/ขาดส่ง ไม่มีขั้นต่ำ แต่ Contract/Detail/Quick Payment และกฎเงินคงเดิม ดู [คู่มือชุดทดสอบ](../test-data/README.md)

Clean/Test Data 2026-12-09: ตามผู้ใช้สั่งล้างข้อมูลเก่า ฐานใช้งานเริ่มว่างโดยคงบัญชี/รหัสผ่านเดิม สำรองธุรกิจและ Audit ครบชุดก่อน rotate SQLite เพิ่ม test-data/crm-demo-suite.json สำหรับ20ลูกค้า/21สัญญา พร้อม scripts/import-test-data.cjs ใช้APIเดิมและ scripts/reset-business-data.cjs แบบoffline/confirm flag ไม่ auto-import ตอนเปิดระบบ วิธีใช้ [test-data/README](../test-data/README.md)

Payment Behavior 2026-12-09: ปุ่มพฤติกรรมการส่งยอดข้างสรุปรายการหน้าลูกค้า เปิด Analytics Popup แบบอ่านอย่างเดียว ใช้ ledger ทั้งหมด มีวงกลมสุทธิ/Gaugeตรงรอบ/KPIขาดส่ง3ช่อง/กราฟแท่งหรือเส้นพร้อมช่วงเวลาภาษาไทยและกลุ่มอัตโนมัติ KPIตลอดอายุสัญญาไม่ตาม filter ตามผู้ใช้ยืนยันงวดวันนี้รอสิ้นวันเว้นแต่ชำระแล้ว รองรับ Override โดยไม่เดารอบที่แก้ ไม่ตั้ง Risk/Grade/อนุมัติรับเครื่อง และซ่อนเกณฑ์30%ถ้ายังไม่มีเงื่อนไขยืนยัน ดู [Payment Behavior](payment-behavior.md)

Editable Overdue 2026-12-09: แถวขาดส่งแก้/ลบ/ร้านยกเว้น/คืนค่าได้ ใช้ backend overdue_overrides และ audit แยกจาก ledger รองรับวัน/งวดและ review เมื่อย้อนหลังเปลี่ยนช่วง ไม่เปลี่ยนเงินจริง/เงินต้น/ยอดสุทธิ/ดอกเบี้ยบันทึกแล้ว History เพิ่ม Pagination 20/50/100 และ Summary คง 15 แถว รายละเอียด [Overdue Overrides](overdue-overrides.md)

History/Summary 2026-12-09: ใช้ buildTransactionDisplayRows ร่วมกัน ASC แยกขาดส่ง/ดอกเบี้ย/รับเงิน/ส่วนลด/โปรโมชั่น/ยกเว้น History มี 5 คอลัมน์และแสดงครบ PNG คง 4 คอลัมน์และกลุ่มล่าสุดไม่เกิน 15 แถว คำนวณหนี้จาก ledger เต็ม คลิก/คีย์บอร์ดดูรายละเอียด แก้/ยกเลิก fee แยกจาก cash พร้อม impact confirmation, revision, permissions และ audit ไม่ย้ายบัญชีเก่าอัตโนมัติ ดู [Transaction Display](transaction-display.md)

UI Customer Detail (updated 2026-12-27): Compact product header with 44px image, product name and secondary capacity/color/contract link; original status and a single shared customer-card editor entry. Primary financial summary: ราคาผ่อน / ส่งยอด / ยอดคงเหลือ / เปอร์เซ็นต์ผ่อน. Secondary: รับเงินจริง / ส่วนลด / ดอกเบี้ย / วันที่ครบกำหนดถัดไป, aligned to the same four-column grid (two columns at <=900px), thin divider without a nested gray panel. Progress is 6px with the existing Milestone button inline. Installment type, payment calendar/rule, minimum, start date and duration remain in an initially collapsed native disclosure; next due date/overdue days and periods remain immediately visible once. Smaller gaps and history rows retain original actions/pagination. Scope is Customer Detail only, without financial/API/schema changes. [Measurements, tests and limitations](compact-customer-detail.md).

ข้อกำหนดล่าสุด Financial Summary 2026-12-08 แทนเปอร์เซ็นต์เงินจริงรุ่นเดิม: ผู้ใช้ยืนยันยอดสุทธิ = เงินรับจริงรวม − ส่วนลด + ดอกเบี้ยบันทึกจริง ใช้ Net Progress ใน List/Detail/Payment/Milestone แต่คงหนี้และเงินจริงแยก เพิ่มรายงานกำไรรายเครื่อง/XLSX สำหรับ Admin/Manager และ cost breakdown snapshot เฉพาะสัญญาใหม่ ไม่เปลี่ยนภาพสรุปหรือรายการเงินเก่า ดูสูตร/สิทธิ์/ข้อจำกัดที่ [contract-financials.md](contract-financials.md)

เพิ่มเติมตามผู้ใช้ 2026-12-08: มีปุ่ม “ยืนยันดอกเบี้ย” ใน Overdue Card อ้างอิงค่าทั้ง4ช่อง ยืนยันเฉพาะ receipt โดย Admin เมื่อไม่มี Active Policy ใช้ manual_card approval snapshot/ตรวจวงเงินจากสูตรและข้อมูลจริง ตัดดอกเบี้ยก่อนตามที่ผู้ใช้เลือก ไม่เปิด Policy ทั้งระบบ เมื่อเปลี่ยนข้อมูลต้องยืนยันใหม่ บันทึกเงิน/หนี้พร้อมกันและแสดงแถวดอกเบี้ยใน PNG ดอกเบี้ย0ไม่ต้องยืนยัน สัญญาที่มี Active Policy รักษาเงื่อนไขเดิม ดู [รายละเอียด](recorded-interest.md)

ข้อกำหนดล่าสุด 2026-12-08: [ยอดรับรวมและหนี้ดอกเบี้ยที่บันทึกจริง](recorded-interest.md) แทนการรับดอกเบี้ยเพิ่มทันที ช่องจำนวนเงิน/ Footer ใช้ยอดรับจริง การเพิ่มหนี้ต้องมีเงื่อนไขอนุมัติและลำดับตัดยอดรวมชัดเจน เงื่อนไขไม่ครบยังรับเงินต้นได้โดยไม่เพิ่มหนี้ ภาพสรุปใช้แถวขาดส่ง/หนี้ดอกเบี้ย/เงินจริง จำกัด15 display rows แบบไม่ตัดกลางกลุ่ม คงประวัติเงินจริงเก่าและ Payment Gap

Server startup ตรวจเจ้าของ server.lock ก่อนเปิดฐานข้อมูล ถ้า Process หยุดแล้วกู้คืนล็อกค้างอัตโนมัติ หากยังทำงานหรือไม่ทราบเจ้าของจะไม่ลบล็อก ไม่แก้ข้อมูลธุรกิจ

ตามคำขอผู้ใช้ล่าสุด รหัสผ่านบัญชีรองรับความยาว 4–256 ตัวอักษร ทั้งการสร้างผู้ดูแลและฟอร์มจัดการผู้ใช้ โดยยังเก็บเป็น salted scrypt hash และตรวจสิทธิ์เดิม

มีคำสั่งนำเข้าข้อมูลทดสอบ 10 คนผ่าน `scripts/seed-mock-customers.cjs` ใช้ได้เฉพาะข้อมูลธุรกิจว่าง ไม่รันเองเมื่อเปิดแอป คนละหนึ่งสัญญา ข้อมูลระบุว่าเป็นตัวอย่างและไม่เปิด Active ดอกเบี้ย หาก API ส่งค่าว่างหรือ HTML หน้าเข้าสู่ระบบจะแนะนำให้เปิด URL ของ Node Server

ผู้ใช้ขอเพิ่มชุดใหม่โดยคงข้อมูลเดิม 2026-12-08: `scripts/add-mock-scenarios.cjs` เพิ่ม10รายผ่าน API เดิม มีชื่อระบุทดสอบ/วัน/กรณี ครบถึงกำหนด/ขาดส่ง/รอยืนยัน/ยืนยันดอกเบี้ยแล้ว/ค้างดอกเบี้ย/0/ส่วนลด/ปิดยอด/สัปดาห์/เดือน สร้างหนี้ตัวอย่างด้วย Admin Card approval เดิมเฉพาะสัญญาทดสอบ ไม่สร้าง Active Policy คำสั่งเดิมสำหรับฐานว่างยังคงอยู่ คำสั่งใหม่รันซ้ำวันเดิมไม่เพิ่มเงินซ้ำและตรวจว่า transaction เดิมไม่เปลี่ยน สำรอง SQLite ก่อนรัน

ระบบเป็นเว็บหน้าเดียวสำหรับจัดการสินค้าผ่อน ลูกค้า สัญญา รับชำระ และส่วนลด โหมดไฟล์มีตัวอย่างเริ่มต้น3สินค้า/3ลูกค้า/3สัญญา/9รายการ โหมดServerเริ่มฐานข้อมูลว่าง

มีสองโหมด: เปิด index.html โดยตรงเป็น Prototype ในหน่วยความจำ (Reload แล้วกลับตัวอย่างและเปิด Active ไม่ได้); เปิดผ่าน node server.js เป็นระบบผู้ใช้/API/SQLite ที่บันทึกข้อมูลถาวร โดยฐานเริ่มว่าง ไม่ใช้ LocalStorage/SessionStorage เก็บเงินจริง มี LocalStorage เฉพาะ Sidebar ดู [คู่มือ Backend/Active/Migration](production-interest.md) การทดสอบในเครื่องยังไม่ใช่การรับรอง Production ของร้าน

## ฟีเจอร์และสถานะการทำงาน

| ส่วน | สถานะ | ฟังก์ชัน/หลักฐานและพฤติกรรม |
| --- | --- | --- |
| เมนูและหน้ารายละเอียด | ทำงานจริงในหน้านี้ | `go`, `showCustomerProfile`, `showContractDetails`; สลับ section ไม่ใช้ URL router |
| เพิ่ม/แก้ไข/ดู/ค้นหาสินค้า | ทำงานจริงในหน้านี้ | `openProduct`, `saveProduct`, `showProductDetails`, `renderProducts`; ค้นหารหัส ชื่อ แบรนด์ รุ่น และกรองสถานะ |
| ลบสินค้า | ทำงานจริงในหน้านี้ | `requestDeleteProduct`, `confirmDeleteProduct`; ยืนยันแล้วใส่ `deletedAt` ไม่ลบ record |
| เพิ่มแบรนด์/รุ่น/สี/ความจุ | ทำงานจริงในหน้านี้ | `addProductOption`; เก็บใน `productOptions` ไม่ผูกตัวเลือกแบบลำดับแบรนด์→รุ่น |
| แนบ/ลบ/ดูรูปสินค้า | ทำงานจริงในหน้านี้ | `attachProductImage`, `removeProductImage`, `showProductImage`, `shiftProductImage`; รูปDraftเป็นObjectURL; ตอนบันทึกServerแปลงเป็นDataURLในข้อมูลสินค้า |
| จัดการหลายราคาต่อสินค้า | ทำงานจริงในหน้านี้ | `openPriceEditor`, `savePrice`, `confirmDeletePrice` และ handler `priceActionMenu`; เพิ่ม แก้ไข เปิด/ปิด ลบ และคำนวณต้นทุน/กำไร |
| เพิ่มลูกค้าและรายการผ่อน | ทำงานจริงในหน้านี้ | `openCustomer`, `initializeCustomerWizard`, `saveCustomer`; wizard 4 ขั้นและสร้างสัญญาพร้อมลูกค้า |
| ป้องกันการบันทึกซ้ำ | ทำงานจริง | การบันทึกครั้งเดียวมี latch; Server เพิ่ม revision/Idempotency/Atomic guards โดยรักษา workflow หลายสัญญาใน working tree งานที่พักไว้ |
| แก้ข้อมูลลูกค้า/เงื่อนไขผ่อน | ทำงานจริงในหน้านี้ | `openEditCustomer`, `saveCustomerEdit`; สินค้าและราคาสัญญาอ่านอย่างเดียว |
| ค้นหาลูกค้า/ดูยอด/ประวัติ | ทำงานจริงในหน้านี้ | `renderCustomerRows`, `customerFollowUpRows`, `paymentHistoryMarkup`; ค้นหา real-time กรองสถานะ/กำหนด แสดงกำหนดจริง/รอบคาดการณ์ และยอดผ่อน/เปอร์เซ็นต์เงินจริงของสัญญาที่แสดง |
| ตารางสัญญา | ทำงานจริงในหน้านี้ | `renderContractRows`; รายการและยอดสร้างจาก arrays ปัจจุบัน |
| รับชำระและส่วนลด | ทำงานจริงในหน้านี้ | `savePayment`, `recordContractTransaction`; ตรวจยอดและเพิ่ม ledger |
| แก้ไข/ลบรายการเงิน | ทำงานจริงในหน้านี้ | `openEditTransaction`, `savePayment`, `requestDeleteTransaction`, `confirmDeleteTransaction`; ปุ่มในตารางรายการและประวัติ ยืนยันก่อนลบ และคำนวณยอด/กำหนดใหม่ |
| เพิ่มช่องทางชำระ | ทำงานจริงในหน้านี้ | `addPaymentMethod`; โอนเงิน เงินสด อื่น ๆ และช่องทางที่เพิ่มเอง |
| ค้นหา/กรองรายการ | ทำงานจริงในหน้านี้ | `renderPaymentRows`; ค้นหารหัสลูกค้า ชื่อ รหัสรายการ สัญญา หมายเหตุ และกรองวัน ช่องทาง ประเภท |
| คำนวณกำหนดส่งยอด | ทำงานจริงในหน้านี้ | `computeNextDueDate`, `contractScheduleBase`, `calculateEditedDue` |
| KPI และกราฟการเงิน | ทำงานจริงในหน้านี้ | `renderFinancialOverview`; แทนค่าตัวอย่างใน HTML ด้วยยอด ledger และสัญญาปัจจุบัน |
| ภาพสรุป/ดาวน์โหลด PNG | ทำงานจริงในหน้านี้ | `transactionSummaryData`, `transactionSummaryCanvases`, `openTransactionSummary`; วาด Canvas และดาวน์โหลดแต่ละหน้า |
| คัดลอกรูปภาพ | ทำงานแบบมีเงื่อนไข | `copyTransactionSummaryImage`; ต้องมี secure context, `navigator.clipboard.write`, `ClipboardItem` และสิทธิ์เบราว์เซอร์ มีข้อความแนะนำดาวน์โหลดแทนและ Toast เมื่อสำเร็จ |
| Dashboard: รายการที่ต้องติดตาม | ทำงานจริงในหน้านี้ | `renderDashboardFollowUp`; สัญญาเกินกำหนด/ถึงกำหนดจาก state จริง สูงสุด 5 รายการ พร้อมรายละเอียดลูกค้าและยอดเงินต้นรวม |
| รายงาน: กล่องสถานะลูกค้า | ทำงานจริงในหน้านี้ | กำลังผ่อน/ปิดยอด/เกินกำหนดคำนวณจากลูกค้าและสัญญาจริง ไม่ใช้จำนวนตัวอย่าง |
| Export Excel | Mockup | ปุ่มในหน้ารายงาน ไม่มี handler ส่งออก |
| ตั้งค่าร้าน/รอบ/ขั้นต่ำ/รูปแบบรหัส | Mockup | ช่องเดิมไม่ผูก state (ยกเว้นชื่อร้านที่สรุปอ่านค่าบนจอ); ไม่รวมส่วนดอกเบี้ยที่เก็บHistoryตามโหมดPrototype/Server |
| ผิดนัดและ Payment Gap | ทำงานจริงในหน้านี้ | paymentGapState/installmentState; ไม่สะสมขั้นต่ำย้อนหลัง ไม่ใช้เครดิตงวดบังคับสถานะ กลับมารับเงินจริงแล้วจบช่วง |
| ดอกเบี้ยใน Payment Popup | Prototype หรือ Server ตามโหมด | ไม่มี UI ตั้งค่า Policy; Overdue Card แก้วัน/อัตรา/ฐาน/ยอดด้วย Pencil เฉพาะรายการ อัตราอ้างอิงกลาง1.25%ต่อวันตามสูตรที่ผู้ใช้ยืนยัน 2026-12-08 ไม่อนุมัติการเรียกเก็บเอง เก็บเงื่อนไขสัญญาเก่าและตรวจสิทธิ์/เงื่อนไขหลังบ้าน ดู editable-interest.md |
| เรียกเก็บดอกเบี้ยจริง | เฉพาะ Server + Policy/ฐานที่อนุมัติครบ | คิดเฉพาะเงินต้นงวดผิดนัด มี Atomic Payment/Allocation/Audit/Idempotency และการยกเว้นตามสิทธิ์ ไม่ใช้ whole-principal sandbox รับเงินจริง |
| Backup/Restore | ทำงานจริงตามโหมด | Server ดาวน์โหลดSQLiteผ่านAPI/CLIและRestoreแบบOffline; Prototypeส่งออกJSONสำหรับย้ายข้อมูล ไม่ใช่ข้อมูลการเงินถาวร |

ตัวเลขและแถวตัวอย่างใน HTML ของลูกค้า สัญญา การชำระ และ KPI/กราฟจะถูก render ทับหลังเริ่มระบบ จึงต้องดูทั้ง HTML และ JavaScript ก่อนตัดสินว่าเป็น Mockup

## Quick Payment บนหน้ารายชื่อลูกค้า

Global UI ใช้ Light Theme/soft purple tokens ใน [Design System](ui-design-system.md) ร่วมทุกหน้า Left Sidebar แนวตั้งครบ 7 หน้า ไม่ซ้ำ Top Navigation กราฟ Dashboard/รายงานเป็น SVG เส้นจากเงินจริง ไม่มีข้อมูลผู้ใช้หรือ KPI จำลองเพิ่ม ไม่เปลี่ยนธุรกิจหรือ PNG renderer

Navigation แบ่ง 4 กลุ่ม: ภาพรวม (Dashboard), ข้อมูลพื้นฐาน (สินค้า → ลูกค้า), ธุรกรรม (สัญญาผ่อน → การชำระเงิน), การจัดการ (รายงาน → ตั้งค่า) มีชื่อกลุ่มสีเทาเหนือเมนู ไม่เพิ่ม dropdown ย่อย Dashboard ไม่มีปุ่มเพิ่มลูกค้า คงปุ่มนี้ในหน้าลูกค้าและคงปุ่มดูลูกค้าทั้งหมดในส่วนติดตาม

Sidebar สีขาวสูงเต็ม viewport กว้าง 220 px ย่อเป็น 64 px ด้วยปุ่มด้านล่าง เมนูเลื่อนแยกจากเนื้อหา Main ใช้พื้นที่ที่เหลือและ min-width:0 โดยไม่จำกัด max-width เมื่อย่อซ่อนชื่อ/กลุ่มเหลือ SVG และมี Tooltip สำหรับ hover/focus พร้อม aria-label; จำสถานะใน LocalStorage โดยไม่ reset เมื่อเปลี่ยนหน้า หาก storage ใช้ไม่ได้ยังใช้งานได้ใน session

เมื่อไม่มี preference Tablet <=900 px เริ่มย่อ ส่วน Mobile <=560 px ใช้ Hamburger เปิด Drawer ซ้ายแสดงชื่อครบ ปิดเมื่อเลือกเมนู/Escape/backdrop มี focus trap/คืน focus และ inert เนื้อหาด้านหลัง สถานะ desktop ที่บันทึกไว้ไม่ทำให้ชื่อใน Drawer หาย Transition 180 ms เคารพ reduced-motion Sidebar/backdrop อยู่ใต้ modal เดิมซึ่งยังกึ่งกลาง viewport

### ตัวกรองและข้อมูลติดตามในตารางลูกค้า

- ค่าเริ่มต้นตัวกรองกำหนดคือ “ถึงกำหนดแล้ว” รวมวันนี้และรายการเกินกำหนด โดยดูสัญญาที่ยังมียอดเหลือและ `next_due_date <= todayBangkok()`; เลือกเฉพาะวันนี้ เกินกำหนด ยังไม่ถึงกำหนด หรือทั้งหมดได้ ร่วมกับ search/status แบบ AND
- เลือกสถานะปิดยอดแล้วจะตั้งตัวกรองกำหนดเป็นทั้งหมด เพราะสัญญาปิดไม่มีวันครบกำหนด; ไม่มีวันหรือวันผิดรูปแบบไม่ถูกนับว่าเกินกำหนด แสดงได้เมื่อเลือกทั้งหมด ปุ่มดูทั้งหมดใน empty state ล้างเฉพาะกำหนด/สถานะ ไม่ล้างคำค้น
- หน้าลูกค้าไม่มี subtitle/ปุ่มค้นหาซ้ำ ใช้ input real-time และตัวกรองเดิม แสดงจำนวน “พบ X ราย”; ตาราง Compact มี 7 คอลัมน์: ลูกค้า / สินค้า / กำหนดชำระ / รอบถัดไป / ยอดผ่อน / สถานะ / จัดการ
- ตารางไม่แสดงชำระล่าสุดหรือเลขสัญญาใต้สินค้า ข้อมูลธุรกรรมและเลขสัญญายังคงดูได้ในรายละเอียดและประวัติเดิม หากมีหลายสัญญาแสดงจำนวนเพิ่มใต้สินค้าโดยไม่สร้างสัญญาใหม่
- กำหนดที่ต้องชำระอ่านจาก `next_due_date` จริง แยกป้ายวันนี้/เกินกำหนด/ยังไม่ถึงกำหนด ส่วนรอบคาดการณ์เรียก `computeNextDueDate` จากกำหนดจริงและรอบ/วันตามสัญญา เพิ่มหนึ่งรอบเท่านั้น ไม่เลื่อนข้ามจนถึงวันนี้ และไม่เขียนค่ากลับสัญญาหรือ ledger
- รายวันคาดการณ์ +1 วัน รายสัปดาห์ใช้วันส่งยอดถัดไป รายเดือนใช้วันที่ตามสัญญาและรองรับปลายเดือน เช่น 31 ม.ค. → 28 ก.พ. → 31 มี.ค.; สัญญาปิดหรือไม่มีวันครบกำหนดไม่แสดงรอบคาดการณ์
- เรียงกำหนดเก่าที่สุดก่อน วันเดียวกันเรียงรหัสลูกค้า ข้อมูลเก่าที่มีหลายสัญญาจะเลือกสัญญาเปิดที่ตรงตัวกรองและมีกำหนดเก่าสุดเพื่อแสดงวันที่/ขั้นต่ำ และ Wallet เลือกสัญญาที่แสดงให้; ยอดชำระ/ส่วนลด/คงเหลือ/เปอร์เซ็นต์ในช่องยอดผ่อนอ้างอิงสัญญาเดียวกับสินค้าในแถว มี Tooltip ระบุสัญญาเมื่อมีหลายสัญญา ส่วนสถานะ/ตัวกรองลูกค้ายังคงใช้ยอดลูกค้ารวมตามเดิม
- วันเกินกำหนดแสดงสีแดงพร้อม “เกิน X วัน” นับวันปฏิทินโดยเทียบวันไทยผ่าน UTC midnight เพื่อไม่ขึ้นกับ DST และแสดง “ขั้นต่ำ ฿...” แบบกระชับทั้ง Desktop/Mobile ไม่ได้บังคับขั้นต่ำรับชำระ
- รอบถัดไปแสดงเฉพาะวัน คำอธิบายคาดการณ์อยู่ใน title/aria-label ของ Info Icon ที่หัวคอลัมน์ ไม่มีข้อความซ้ำในแถวหรือเหนือทั้งตาราง
- ยอดผ่อนแสดงรับชำระสะสมสีเขียว (payment เท่านั้น) และคงเหลือตัวหนาสีเข้ม โดย label ชิดซ้าย/ยอดชิดขวา รวมผ่าน moneyCents และ helpers เดิม; Progress Bar ขนาดเล็กและเปอร์เซ็นต์ทางขวาทศนิยม 1 ตำแหน่ง = payment / ราคาขายตามสัญญาที่แสดง × 100 จำกัด 0–100% หากไม่มีสัญญาหรือราคา <= 0 ใช้ 0.0% เพื่อไม่หารด้วยศูนย์
- ส่วนลดไม่เพิ่มเปอร์เซ็นต์เงินจริง แต่ยังลดหนี้ตามกฎเดิมและอธิบายใน Tooltip แยกต่างหาก สัญญาที่ปิดด้วยส่วนลดจึงมีสถานะปิดยอด/ยอดเหลือ 0 พร้อมเปอร์เซ็นต์ต่ำกว่า 100% ได้ บันทึก/แก้/ลบธุรกรรมแล้ว render ยอด/เปอร์เซ็นต์/แถบใหม่ทันที
- ลด padding เฉพาะตารางลูกค้า ใช้ตัวอักษรหลัก 14 px/ข้อมูลรอง 13 px; จอแคบเลื่อนเฉพาะตาราง ไม่สร้าง card ซ้ำหรือซ่อนข้อมูลกำหนด/ยอดผ่อน
- การ refresh หลังรับชำระ/ส่วนลด/แก้ไข/ลบใช้ตัวกรองปัจจุบัน แถวอาจออกจากรายการเมื่อกำหนดเปลี่ยนหรือปิดยอด แต่ไม่ปิด popup สรุปหรือล้างคำค้น/ตัวกรอง

### Popup รับชำระและสรุป

- คอลัมน์จัดการเรียง Wallet / Percent / Eye / Pencil พร้อม title/aria-label; Percent สีม่วงอ่อนเปิดตารางเปอร์เซ็นต์โดยตรงและไม่เพิ่มคอลัมน์ ส่วน Wallet ปิดใช้งานเมื่อไม่มีสัญญาที่ยังมียอดให้ชำระ แยกเงินต้นและดอกเบี้ยที่เปิดให้เก็บได้
- `openQuickPayment` ใช้ฟอร์มและ validator รับชำระเดิมใน modal เดียว มี 2 ขั้น: บันทึกยอด → สรุปรายการ โดยไม่เปลี่ยนหน้า ไม่ reload ไม่ล้างคำค้น/ตัวกรอง
- Customer Summary แสดงชื่อ รหัส/ชื่อสินค้าในบรรทัดเดียว “ชำระแล้ว” และยอดคงเหลือในแถวสองคอลัมน์ พร้อม Progress Bar/เปอร์เซ็นต์ต่อจากยอดทันที ไม่แสดง Badge หรือกำหนดชำระใน Card นี้ ไม่รวมส่วนลดใน progress ลูกค้าเดิมหลายสัญญายังเลือกสัญญาได้ตามเดิม
- เมื่อขาดส่ง Customer/Overdue Cards วาง50:50/stretchสูงเท่ากันบน Desktop ตามเนื้อหา ไม่ตั้ง fixed/min-height; มือถือซ้อนกัน มี Warning/Pencil วัน/ดอกเบี้ย24px และอัตรา/ฐานบรรทัดเดียว ไม่มี Checkbox ยืนยันดอกเบี้ย ไม่แสดงคำอธิบายเงื่อนไขค้างไว้ Edit Mode มีสี่ช่อง Grid2×2/Manual/Reset/Cancel และเสร็จสิ้นแบบเลือกใช้ กดบันทึกตรงจาก Editor ได้ Footer แสดงเงินต้น+ดอกเบี้ย+ยอดรวมข้อเสนอทันที ปุ่มบันทึกและสรุปรายการเป็นการยืนยันครั้งเดียว Backend ยังตรวจและปฏิเสธก่อนบันทึกจริง หากไม่ผ่านแก้เป็น0แล้วลองใหม่ได้ตามเงื่อนไขเดิม
- ค่าเริ่มต้นเป็นชำระเงิน วันที่/เวลาปัจจุบัน Bangkok และจำนวนเงินว่าง; เลือกสัญญาแล้ว focus จำนวนเงิน ปุ่มยอดเงินแนะนำใช้ Smart Quick Amount สูงสุด 3 ยอดไม่ซ้ำ ตามประวัติสัญญานั้น พร้อมยอดขั้นต่ำ/ปิดยอดเดิม ซ่อนปุ่มลัดและช่องทางเมื่อเป็นส่วนลด
- Smart Quick Amount จัดกลุ่มหน่วยสตางค์จาก payment ที่มีเงินต้นจริงล่าสุดไม่เกิน 30 รายการที่เข้าเงื่อนไขของสัญญาที่เลือก เรียงความถี่มากก่อน หากเท่ากันใช้วัน/เวลา/รหัสล่าสุดตาม Payment History; ไม่ใช้ส่วนดอกเบี้ย ไม่รวม discount/interest_waiver/รายการดอกเบี้ยล้วน หรือ payment ที่ทำให้เงินต้นเหลือ 0
- หลังเลือก Top 3 และเติม defaults ตามกฎเดิมแล้ว เรียงเฉพาะตัวเลขที่จะแสดงแบบ numeric ascending ก่อน render ไม่เปลี่ยน frequency/recency/cache และไม่เรียงประวัติก่อนคัด Top 3 ปุ่มขั้นต่ำ/ปิดยอดอยู่ต่อท้ายตามลำดับ
- วิเคราะห์จาก ledger ที่โหลดในหน่วยความจำอยู่แล้วเฉพาะตอนเปิดฟอร์มใหม่/เลือกสัญญา ใช้ Cache แยก Contract ID; เพิ่ม/แก้/ลบรายการผ่านเส้นทางเดิมจะ invalidate เฉพาะสัญญานั้น ไม่วิเคราะห์ใน Customer List หรือเมื่อพิมพ์จำนวน/เปลี่ยนวัน/สลับประเภท
- เลือกยอดที่ไม่เกินวงเงินปัจจุบันก่อน แล้วเติม 200/500/1,000 ตามลำดับเมื่อประวัติไม่พอ โดยไม่ซ้ำกับยอดแนะนำที่มี; หากไม่มีค่าเข้าเงื่อนไขครบ 3 (เช่น ยอดเหลือ 150 และไม่มีประวัติยอดเล็ก) แสดงเฉพาะยอดที่ใช้ได้ ไม่สร้างยอดสมมติหรือแสดงยอดเกินวงเงินเพื่อเติมให้ครบ
- วันที่เปลี่ยนแล้วกรองยอดจากอันดับ Cache ตามวงเงินใหม่ได้โดยไม่วิเคราะห์ประวัติซ้ำ ยอดขั้นต่ำ/ปิดยอดยังอยู่ตามเดิม (ขั้นต่ำ disabled ถ้าเกินวงเงิน) กดปุ่มเพียงกรอกจำนวนเงิน ไม่บันทึกและไม่เปลี่ยนจำนวนงวด/เงื่อนไขเดิม
- แสดงยอดหลังรายการทันทีด้วยหน่วยสตางค์ กฎเหตุผลส่วนลด วงเงิน และทศนิยมใช้ `savePayment` เดิม ไม่มีการบังคับขั้นต่ำเพิ่ม
- Popup เรียง Header พร้อมปิด/ขั้น 1–2 → Summary grid → ฟอร์มเดิม → หมายเหตุ → Sticky Footer เดิม; เมื่อมี gap ใช้ Customer/Overdue Card 50:50 สูงเท่ากัน ไม่แสดง Badge เกินกำหนดซ้ำหรือกำหนดซ้ำใน Card ลูกค้า เมื่อไม่มี gap เหลือ Card ลูกค้าเต็มแถวโดยไม่จองพื้นที่ว่าง
- Overdue Card พื้นแดงอ่อนแสดง Alert/หัวข้อขาดส่ง จำนวนวันตัวใหญ่ กำหนด rate และดอกเบี้ยช่วงปัจจุบัน (จำลอง/รอยืนยันตาม engine เดิม); Padding 16/gap 12/progress สูง 6 px และ container query ที่พื้นที่ modal <= 600 px วาง Card ซ้อนกัน ไม่พิจารณา viewport อย่างเดียว เปลี่ยนลูกค้า/สัญญา/วันแล้วปรับ class/layout/กำหนดทันที
- ไม่มีปุ่มเคลียร์งวดค้างหรือยอดขั้นต่ำสะสมย้อนหลัง คง Smart Quick Amount/ขั้นต่ำ/ปิดยอดโดยกรอกเงินต้นเท่านั้น ไม่บันทึกทันที
- Remark อัตโนมัติสีแดงแบบอ่านอย่างเดียวแสดงสำหรับรับชำระที่ผิดนัด และแยก Input หมายเหตุเจ้าหน้าที่แบบบรรทัดเดียว; บันทึก auto_note กับ note แยกตาม model เดิม ประวัติ/Summary รวมให้แสดง ไม่สร้างรายการสำหรับวันที่ไม่มีการรับเงิน
- Footer แสดงเงินต้นครั้งนี้ ยอดรับจริงรวม และเงินต้นหลังรายการทันที ดอกเบี้ยยัง Preview Only ไม่บวกกับยอดรับจริง
- บันทึกสำเร็จเก็บรหัสธุรกรรมก่อน render เพื่อกันกดซ้ำ เปลี่ยนเป็นขั้นสรุปใน modal เดิมซึ่งแสดงเฉพาะภาพ Preview และ Footer 3 ปุ่ม ซ่อน Header/Step/Receipt Card/Progress ที่ซ้ำ ข้อความสำเร็จยังประกาศต่อ screen reader เมื่อปิดแล้วเปิดฟอร์มใหม่ Header/ฟอร์มคืนตามเดิม โดยไม่แสดง Step Indicator
- ภาพไม่มีชื่อร้าน Transaction ID หรือหัวข้อใหญ่เหนือข้อมูลลูกค้า Metadata receipt/details ยังเก็บไว้ภายใน ไม่ลบข้อมูลออกจากโมเดล การตั้งค่าร้านเดิมไม่มีการบันทึกข้อมูลธุรกิจถาวร
- Footer ของ popup สรุปทั้ง Quick Payment และประวัติใช้ชุดเดียว: ดาวน์โหลดแบบ Outline และคัดลอกรูปภาพสีน้ำเงินด้านซ้าย ลูกค้าคนถัดไปสีเขียวด้านขวา พร้อมไอคอน; มือถือจัดปุ่มส่งออกสองปุ่มแถวบนและลูกค้าคนถัดไปเต็มแถวล่าง
- Popup รับชำระและสรุปมี motion เปิดแบบ fade 140 ms และเลื่อนขึ้น 8 px ภายใน 180 ms ขั้นสรุป fade 120 ms และ Toast เข้า 160 ms ใช้เฉพาะ opacity/transform; เคารพ `prefers-reduced-motion: reduce` โดยปิด animation ทั้งหมดนี้ การปิด popup ยังทันทีเพื่อคืน focus โดยไม่รอ animation
- ไม่มีปุ่มคัดลอกข้อความหรือสร้างภาพซ้ำถาวร; Retry แสดงใน Footer เฉพาะเมื่อสร้างภาพล้มเหลว ดาวน์โหลด/คัดลอกปิดใช้งานจนภาพพร้อม หากมีหลายหน้าจะมีตัวเลือกหน้าสำหรับทั้งสองปุ่มใน Footer โดยไม่เพิ่มชุดปุ่มใต้ภาพ
- ลองสร้างภาพใหม่ไม่บันทึกเงินใหม่ ปิด modal หลังสำเร็จไม่ย้อนรายการ; บันทึกไม่สำเร็จคงฟอร์มและข้อมูล หาก Clipboard รูปภาพใช้ไม่ได้จะแนะนำดาวน์โหลดแทน เมื่อคัดลอกสำเร็จแสดง Toast 3 วินาที และไม่แจ้งทับ popup ใหม่หลังปิดของเดิม
- เสร็จสิ้นปิด popup แล้ว focus และเลือกข้อความเดิมในช่องค้นหาโดยไม่เลื่อนหน้า; การปิดด้วย Escape/พื้นหลังใช้กลไก modal เดิม
- ประวัติในรายละเอียดลูกค้า/สัญญามีปุ่ม File Icon “สรุปรายการ” จุดเดียวที่หัวตาราง ใช้สัญญาที่เลือกสร้างประวัติทั้งหมด ไม่ใส่ปุ่มสรุปซ้ำใน row หรือ card สัญญา เมื่อมีหลายสัญญาต้องเลือกก่อน และประวัติ/ยอดคงเหลือในตารางอ้างอิงสัญญาเดียวกัน เลือกแล้วคงไว้เมื่อ refresh หลังแก้/ลบ สรุปยังคำนวณจาก ledger ปัจจุบัน ไม่ใช่เอกสารเก็บถาวร

## กฎลูกค้าและสัญญา

หน้ารายละเอียดลูกค้าใช้ Compact presentation เฉพาะ #profileBlock: ข้อมูลลูกค้า5ช่องในแถวเดียวเมื่อกว้างพอ ยอดสัญญา4ช่อง (ราคาขาย/รับชำระ/คงเหลือ/กำหนดถัดไป) และข้อมูลรองราคา/ส่วนลด/ยอดตัดรวม/วันเริ่มแบบแถว wrap ไม่มีปุ่มชำระหรือปุ่มดูรายละเอียดบนการ์ด เลขสัญญาเป็นลิงก์ไปหน้ารายละเอียด คงแก้ไขข้อมูล/สรุปที่หัวประวัติ/ไอคอนแก้ลบเดิม มือถือยุบ2คอลัมน์ ไม่เปลี่ยนข้อมูลหรือสูตร Progress ยอดตัดรวมของหน้ารายละเอียด

- 1 รหัสลูกค้า ต่อ 1 รายการผ่อนสูงสุด รวมรายการที่ปิดยอดแล้ว คนเดิมผ่อนใหม่ต้องเพิ่มลูกค้าเพื่อได้รหัสใหม่ ไม่มีการตรวจชื่อหรือเบอร์ซ้ำเพื่อรวมตัวบุคคล
- เส้นทางปกติสร้างลูกค้าและสัญญาพร้อมกันผ่าน wizard: ข้อมูลลูกค้า → สินค้าผ่อน → ของแถม/หมายเหตุ/ส่วนลด → สรุปยืนยัน
- ลูกค้าต้องมีชื่อ อายุถ้าระบุต้องเป็นจำนวนเต็ม 0–120; สัญชาติเริ่มต้นไทย เบอร์โทรเป็นข้อมูลติดต่อ ไม่มีระบบตรวจยืนยันเบอร์
- รหัสลูกค้าเป็นเลขมากสุดใน array + 1 โดยมีฐาน 2500; สินค้า `P` + เลขอย่างน้อย 4 หลัก, สัญญา `C` + เลขอย่างน้อย 3 หลัก
- `openContract()` เลือกได้เฉพาะลูกค้าที่ยังไม่มีสัญญา ถ้าไม่มีให้เปิดเพิ่มลูกค้าใหม่ ถ้าระบุรหัสที่มีสัญญาจะกลับไปแสดง profile; `saveCustomer` ตรวจซ้ำก่อนเพิ่ม array
- หน้าลูกค้าที่มีสัญญาไม่มีปุ่มเพิ่มผ่อนซ้ำ หน้าว่างยังมีปุ่มเพิ่มรายการแรก
- สัญญาเก็บสินค้า/รายละเอียด ชื่อราคา ราคาตั้งต้น ต้นทุน เป็น snapshot และเก็บราคาขายจริงแยกต่างหาก ราคาขายต้องมากกว่า 0
- ประเภทการผ่อนคือ “ผ่อนไปใช้ไป” หรือ “ผ่อนครบรับของ” เป็นเงื่อนไขที่บันทึก/แสดง ยังไม่มี workflow ส่งมอบสินค้าเฉพาะประเภท
- แก้ลูกค้าและเงื่อนไขได้ ได้แก่ วันเริ่ม ประเภท รอบ วันส่งยอด ยอดขั้นต่ำ การแก้ครั้งนี้ไม่แก้สินค้า ราคาขาย snapshot หรือ ledger

## สินค้า ราคา และรูปภาพ

- สถานะสินค้า: `available`, `reserved`, `sold`, `cancelled` เลือกเปิดสัญญาได้เมื่อไม่ถูกลบ ไม่ขายแล้ว/ยกเลิก และมีราคาที่ใช้งาน; สถานะจองยังเลือกได้
- เปิดสัญญาไม่เปลี่ยนสถานะสินค้าอัตโนมัติ และไม่จำกัดว่าสินค้า master หนึ่งรายการใช้ได้กับสัญญาเดียว
- สินค้าต้องมีชื่อและรายการราคาอย่างน้อยหนึ่งรายการ ราคาแต่ละรายการต้องมีชื่อ ราคาเป็นบวก และต้นทุนรวมไม่ติดลบ ไม่จำเป็นต้องมีราคา active เสมอเพื่อบันทึกสินค้า
- ต้นทุนรวม = ราคาซื้อ + ค่าขนส่ง + ค่าใช้จ่ายอื่น − ส่วนลด Supplier; กำไรคาดการณ์ = ราคา − ต้นทุนรวม; Margin = กำไร / ราคา × 100
- ราคาแนะนำของสินค้าใช้ราคา active ที่เป็นบวกรายการแรก; `effective_date` เก็บและแสดงผล แต่ไม่ได้ใช้กรองวันเริ่มใช้งาน
- แก้ราคาจากฟอร์มสินค้าใช้ draft และยืนยันพร้อมสินค้า; แก้จากรายละเอียดสินค้าเปลี่ยน master เมื่อบันทึกราคา
- ลบราคาที่ถูกใช้ในสัญญาแล้วเป็นการปิด active; ราคาที่ไม่เคยใช้ลบจาก array ได้ การเปลี่ยน master ไม่ย้อนแก้ snapshot
- รูปหลายรูป รองรับ JPEG/PNG/WebP/GIF ไม่เกิน 5 MB ต่อรูป รูปแรกเป็นรูปหลัก มี preview และเลื่อนรูปได้ ไม่มี upload ถาวร

## Ledger และการเงิน

`transactions` เป็นแหล่งคำนวณหลัก มี `payment`, `discount` และ `interest_waiver`; `payments` เป็น alias ของ array เดียวกัน รายการเก่าที่ไม่มี interest_amount ถือว่าทั้ง amount เป็นเงินต้น

```text
รับเงินจริง = ผลรวม payment.amount (เงินต้น + ดอกเบี้ยที่รับจริง)
ชำระเงินต้น = ผลรวม transactionPrincipal(payment) = amount − interest_amount
ส่วนลด = ผลรวม discount.amount
ยอดตัดเงินต้น = ชำระเงินต้น + ส่วนลด
เงินต้นคงเหลือ = contract.sale_price − ยอดตัดเงินต้น
interest_waiver ลดดอกเบี้ยค้างเท่านั้น ไม่ลดเงินต้นและไม่ใช่รายรับ
```

- คำนวณรวม/เปรียบเทียบผ่านหน่วยสตางค์ด้วย `moneyCents` สัญญาปิดเมื่อไม่มีเงินต้นและดอกเบี้ยที่เรียกเก็บได้ค้าง ปิดยอดแล้วล้างวันครบกำหนด/จำนวนวันผิดนัด; ดอกเบี้ยตัวอย่างไม่ขัดขวางการปิดยอด
- รายการใหม่ต้องมีสัญญาของลูกค้าที่เลือกและมียอดเหลือ วันที่ถูกต้อง เวลา `HH:mm` จำนวนบวกไม่เกินยอดเหลือและไม่เกิน 2 ทศนิยม
- รับชำระต้องเลือกช่องทาง; ส่วนลดต้องมีเหตุผล ไม่ใช้ช่องทางชำระ และไม่นับเป็นรายรับ
- ส่วนลดเริ่มต้นใน wizard อนุญาต 0; ถ้ามากกว่า 0 ต้องมีเหตุผล ไม่เกินราคาสัญญา และสร้าง ledger แยก โดยใช้วันเริ่มสัญญาและไม่มีเวลารายการ
- `minimum_payment` ถูกบันทึกและแสดง แต่ `savePayment` ไม่บังคับจำนวนรับชำระขั้นต่ำนี้
- ไม่มีกฎห้ามวันอนาคตหรือวันก่อนเริ่มสัญญาใน `savePayment` นอกเหนือจาก validity ของช่องวันที่
- UI เพิ่ม แก้ไข และลบรายการได้ รวมรายการสัญญาปิดยอด มี allocation แยกเงินต้น/ดอกเบี้ยและเหตุผลยกเว้นดอกเบี้ยเมื่อมีดอกเบี้ยที่เปิดให้ทำรายการจริง (ค่าเริ่มต้นยังปิด) ไม่มี flow คืนเงินหรือค่าปรับ
- แก้วัน เวลา จำนวนเงิน ประเภท ช่องทาง และหมายเหตุได้ โดยคงรหัสรายการ วันสร้าง ลูกค้า และสัญญาเดิม เก็บ `updated_at` เมื่อแก้ไข
- ยอดที่แก้ได้สูงสุดคำนวณจาก ledger ที่ไม่รวมรายการเดิม แยกวงเงินต้น/ส่วนลด/ดอกเบี้ย; ตรวจลำดับรายการใหม่ก่อน mutate หากย้อนแก้ทำให้ดอกเบี้ยที่รับ/ยกเว้นภายหลังเกินยอดที่ควรค้างจะปฏิเสธพร้อมข้อความให้ตรวจรายการเกี่ยวข้อง รายการเก่าที่ไม่มีเวลายังคงว่างได้
- ลบต้องผ่านหน้าต่างยืนยันที่แสดงรหัส ลูกค้า สัญญา ประเภท จำนวน และวันที่/เวลารายการ ยกเลิกแล้วไม่เปลี่ยน ledger; ยืนยันแล้วลบ object จาก array เดิม ไม่มีถังขยะหรือประวัติกู้คืน
- หลังแก้ไข/ลบ คำนวณยอด สถานะ และวันครบกำหนดจาก ledger ที่เหลือใหม่ สัญญาปิดยอดอาจกลับมากำลังผ่อน อัปเดตตาราง รายละเอียด KPI/กราฟ และปิดภาพสรุปเก่าที่เปิดอยู่เพื่อให้สร้างใหม่จากข้อมูลล่าสุด
- รหัสรายการใหม่เพิ่มตาม sequence ใน session จึงไม่ใช้รหัสล่าสุดที่ลบแล้วซ้ำ
- ประวัติบนหน้าจอเรียงใหม่ไปเก่าตามวันที่ เวลา และรหัสรายการ; ภาพสรุปเรียงเก่าไปใหม่และใช้ลำดับเดิมใน array เมื่อตรงวันเวลา เพื่อแสดงยอดคงเหลือต่อรายการ

## ดอกเบี้ยและ Payment Gap ปัจจุบัน

เพิ่มเติม 2026-12-07: หน้าตั้งค่า Interest Policy ถูกนำออก แก้ข้อเสนอใน Overdue Card เฉพาะรายการแทน โดยไม่แก้ Payment Gap/กำหนดจริง/เงินต้นจริง ค่าประมาณการไม่เป็นรายรับจนเจ้าหน้าที่ยืนยันและผ่านเงื่อนไขเดิม ฝั่ง Server เก็บ interest_calculation metadata พร้อมเหตุผลและผู้ดำเนินการใน transaction เดียว ใช้โครงสร้าง JSON เดิม ไม่เพิ่มตารางหรือ migration ดู [รายละเอียดปัจจุบัน](editable-interest.md)

ข้อกำหนด “Refactor Payment Gap & Interest Logic” วันที่ 2026-12-06 แทนกฎเครดิตงวดค้างเดิม: ไม่มีการสะสมขั้นต่ำย้อนหลัง ไม่มีการบังคับ catch-up และสถานะเกินกำหนดใช้ Payment Gap เท่านั้น ดู [รายละเอียดการคำนวณและ mapping](payment-gap-interest.md)

- Payment Gap ตรวจ receipt ที่มี transactionPrincipal > 0 ตาม Contract ID และวัน/เวลา/id; discount/interest_waiver/interest-only ไม่จบช่วง ไม่สร้าง row วันว่าง วันชำระซ้ำวันเดียวไม่สร้างช่วงซ้ำ
- รายวันไม่นับวันกลับมาจ่ายหรือวันปัจจุบันที่ยังไม่สิ้นวัน รายสัปดาห์/เดือนอ้างอิงวันประจำตามสัญญา รวมปลายเดือน/ปีอธิกสุรทิน หลังกลับมาชำระ กำหนดใหม่เป็นรอบปฏิทินถัดจากวันชำระ ไม่ใช้ installment_count หรือขั้นต่ำย้อนหลัง
- installmentState เป็น adapter ของ paymentGapState เพื่อให้ consumer เดิมใช้ได้ overdue_principal/due_principal เป็น 0 สำหรับ compatibility; installment_count/เหตุผลเดิมยังอยู่ในประวัติแต่ไม่ควบคุมสถานะหรือยอดที่ต้องชำระ
- คืน current/total missed days/installments, gap count, lastPaymentDate, firstMissedDueDate, nextScheduledDueDate และ periods แยกช่วง กลับมาจ่ายแล้ว gap ปัจจุบันเป็น 0 สถานะกลับปกติและไม่ทำหมายเหตุซ้ำ
- Settings อัตราเริ่มต้น 1.25% ยังคง snapshot/history/Effective Date รายสัญญา ค่าเริ่มต้นปิดและรอบไม่ยืนยัน; รายเดือนเลือกฐานจำนวนวันจริงหรือ fixed_30 ได้สำหรับการจำลองเท่านั้น
- จำลอง simple interest เฉพาะ [วันเริ่มขาดส่ง, วันกลับมาจ่าย) จากเงินต้นคงเหลือในแต่ละวันและอัตราที่มีผล แยก segments เมื่อฐาน/อัตรา/ฐานวันเปลี่ยน ปัดต่อช่วงเป็นสตางค์ ไม่มีทบต้นหรือคิดวันเดิมซ้ำ หากเปิด default/regular พร้อมกัน ใช้ default ก่อน ไม่คิดซ้ำ
- ใน Prototype/Sandbox Interest Engine เป็น Preview Only: collection_enabled=false/outstanding=0 เสมอ แม้ imported flags จะระบุเป็น true ยอดจำลองไม่เพิ่มวงเงิน/totalReceived และไม่บันทึกเป็น interest_amount; ยังไม่เปิดการเรียกเก็บจากฐานเงินต้นทั้งหมดนี้จนกว่าจะยืนยันเงื่อนไขที่เกี่ยวข้อง
- current_gap_interest แสดงเฉพาะช่วงปัจจุบัน ส่วน accrued/preview_outstanding เป็นผลจำลองรวมทุกช่วง ไม่เอาดอกเบี้ยช่วงแรกมาทบในช่วงใหม่ ปิดยอดด้วยเงินจริงหรือส่วนลดหยุดการจำลองต่อจากวันปิด
- รับเงินใหม่เป็นเงินต้นตาม input: amount=principal_amount, interest_amount=0; ยอดคงเหลือและ progress ใช้เงินจริงส่วนเงินต้น ไม่รวมส่วนลด/ดอกเบี้ย
- ข้อมูลดอกเบี้ยรับจริงเก่าไม่ถูก replay เขียนทับ การแก้ยอด/วัน/เวลาของ receipt ที่มีดอกเบี้ยจริงจะถูกปฏิเสธพร้อมให้ตรวจสอบก่อน อนุญาตแก้หมายเหตุโดยคงยอดและ interest_snapshot_at_save เดิม Prototype audit อยู่ใน session; Server มี audit/revision ถาวรและ review-token/Adjustment สำหรับผลต่าง
- แก้/ลบ/ย้อนหลัง replay gap/auto_note/สถานะ/interest preview รายสัญญา เก็บ snapshot at_save ไว้ ไม่สร้างรายการชำระซ้ำ ข้อมูล legacy baseline ไม่เดาประวัติหายไปจากยอดรวม
- Popup แสดงเฉพาะ Gap Card: วันขาดส่ง ชำระล่าสุด กำหนด เงินต้น rate และดอกเบี้ยจากช่วงนั้นที่ติดป้ายจำลอง ไม่มีงวดค้างหรือปุ่มเคลียร์ Smart Quick Amount/ขั้นต่ำ/ปิดยอดยังอยู่ และกดเพื่อกรอกเท่านั้น
- Quick Payment Footer แสดงเฉพาะยอดรับจริง ไม่แสดงเงินต้นหลังรายการหรือบวกดอกเบี้ยใน Card อัตโนมัติ ไม่มี gap/ดอกเบี้ยเดิมให้ซ่อน Overdue Card/หมายเหตุอัตโนมัติ
- ประวัติคง6คอลัมน์ วันที่/ชำระเงินต้น/ดอกเบี้ยรับจริง/คงเหลือ/หมายเหตุ/จัดการ วันที่มีเฉพาะวันเวลา ไม่มี Badge/เลขสัญญาซ้ำ; ประเภทพิเศษและจำนวนส่วนลด/ยกเว้นอยู่ในหมายเหตุ พร้อมช่องทาง/auto/staff note โดย dedupe ข้อความและไม่แสดงขีดแทนหมายเหตุว่าง
- Row actions ใช้ Pencil สีเทาและ Trash สีแดงอ่อน ขนาด34px/gap8/title/aria-label คงยืนยันก่อนลบ ลด padding และความกว้างคอลัมน์จัดการ เงินชิดขวา/ตาราง scroll ภายในบนมือถือ ข้อมูลประเภทและเลขสัญญายังเก็บใน model และหน้ารายละเอียดตามเดิม
- PNG ใช้หัวลูกค้า9บรรทัดและ4คอลัมน์เดิม ส่งยอดเป็นเงินจริงรวม แถวขาดส่งไม่มีจำนวนเงิน แถวหนี้ดอกเบี้ยจริงแสดงจำนวนติดลบ/หนี้รวมเพิ่ม Replay ทั้ง ledger ก่อนเลือกกลุ่มล่าสุดไม่เกิน15 display rows ไม่แสดง preview เป็นหนี้/รายรับ คงสาม action และ Flow เดิม

## วันครบกำหนดและรายงาน

- กำหนดรายวัน/สัปดาห์/เดือนยึด calendar contract และวันปลายเดือน ไม่เปลี่ยนวันประจำเป็นวันรับเงินจริง กำหนดที่แสดงเมื่อขาดส่งคือ firstMissedDueDate; เมื่อไม่มี gap คือ nextScheduledDueDate สัญญาปิดไม่มีวันถัดไป
- รอบคาดการณ์ในตารางลูกค้ายังคงหนึ่งรอบถัดจากกำหนดที่แสดง ตารางยังมีเจ็ดคอลัมน์ สถานะ/ตัวกรองอิงกำหนดจาก Payment Gap ไม่ใช้ยอดขั้นต่ำย้อนหลัง
- วัน/เวลาปัจจุบันอิง Asia/Bangkok มี refresh เมื่อเที่ยงคืน/กลับแท็บ ไม่สร้างรายการวันว่าง
- KPI/กราฟใช้ยอดรับเงินจริง amount ของ payment รวมดอกเบี้ยรับจริงเก่าถ้ามี ไม่รวมส่วนลด/ยกเว้น/preview; รายสัปดาห์เริ่มจันทร์ รายวัน/เดือนนับถึงวันนี้
- รายงานยอดขาย/รับเงิน/คงเหลือ/อัตราปิดยอดใช้ arrays จริงเช่นเดิม กราฟ Dashboard 7 วัน รายงาน 6 เดือน ตัวกรองรายการไม่กรอง KPI รวม
## ภาพสรุปสำหรับลูกค้า

ส่วนหัวกึ่งกลางเรียงชื่อ/รหัส, อายุพร้อมวันเปิด, สัญชาติ, โทร, รุ่น, ความจุ, ราคาขายสัญญา, ประเภทผ่อน, รอบพร้อมขั้นต่ำ รวม 9 บรรทัดข้อมูล ไม่เพิ่มชื่อร้าน/หัวข้อ/ID/ยอดสรุปซ้ำ สินค้าและราคายึด snapshot สัญญา โดยความจุใช้ details และ fallback Product เมื่อไม่มี ข้อมูลของแถม/หมายเหตุสัญญายังอยู่ในโมเดลและหน้ารายละเอียด ไม่แสดงซ้ำในหัวภาพ

ตาราง4คอลัมน์ต่อจากหัว เรียง ledger วัน/เวลา/id คำนวณยอดหนี้รวมครบประวัติแล้วเลือกกลุ่มล่าสุดไม่เกิน15 display rows ตาม TRANSACTION_SUMMARY_CONFIG.MAX_SUMMARY_ROWS ไม่ตัดกลางกลุ่มขาดส่ง/ดอกเบี้ยจริง/รับเงิน ชำระเงินใช้ DD/MM/YYYY HH:mm บรรทัดเดียว (เวลาเก่าไม่ทราบไม่แต่งเวลา) ส่วนลด/โปรโมชั่นใช้ staff note จริงแทนวันเวลา หรือ “ส่วนลด” ธนาคาร “-” ส่งยอดไม่มีประเภทต่อท้ายและเป็นเงินจริงรวม ตัวเลขชิดขวา/ช่องทางกึ่งกลาง ไม่ลบหมายเหตุหรือเวลาจริง คอลัมน์แรกเทาอ่อน ขาดส่งแดงอ่อนทั้งแถว ไม่มี KPI/Progress/Card ในภาพ

Canvas กว้าง1080 px ตารางใช้สัดส่วน36/18/24/22% วันเวลาบรรทัดเดียวและข้อความไทยตัดบรรทัดได้ จัดกึ่งกลางแนวตั้ง ลด padding เหลือ6px บน/ล่าง แบ่งหน้าราว6000 px เฉพาะเมื่อข้อความยาวจำเป็น พร้อมหัวซ้ำและ visual continuation ของ transaction เดิม ไม่เติม row ว่าง Preview/Download/Copy ใช้ Blob PNG ชุดเดียวกัน ไม่ส่งแชตอัตโนมัติ ดู [รายละเอียดภาพสรุป](transaction-summary-image.md)

## ข้อจำกัดและความคลาดเคลื่อนที่พบ

- เฉพาะโหมดไฟล์เท่านั้นที่ไม่มีการบันทึกถาวร ส่วน Server ใช้ SQLite/Session/Roles/Audit; ยังต้องทำ UAT/security/load review และติดตั้ง HTTPS/Backup ของร้านก่อน Production
- Backendรองรับหลายสัญญาต่อลูกค้าตามSourceที่พักไว้ ป้องกันการส่งคำขอซ้ำและตรวจFK/ยอดเงิน ไม่ merge ข้อมูลซ้ำจากPrototypeให้อัตโนมัติ
- กฎ1รหัส1สัญญาใน AGENTS/เอกสารเก่าต่างจาก Source งาน Contract Center ที่พักไว้ซึ่งรองรับหลายสัญญาตามคำขอใหม่ Backend รักษาความสัมพันธ์หลายสัญญานี้โดยไม่ประกาศให้งานเอกสารเสร็จ
- ข้อความในฟอร์มแก้ไขที่แนะนำ “เปิดสัญญาใหม่” ต้องอ่านร่วมกับกฎสร้างรหัสลูกค้าใหม่ ไม่ใช่เพิ่มสัญญาให้รหัสเดิม
- กล่องติดตาม Dashboard/สถานะรายงานอ่านข้อมูลจริงแล้ว แต่ยังไม่มีระบบเอกสารแนบ จึงไม่สร้างจำนวนเอกสารไม่ครบขึ้นมา
- การตรวจรุ่นล่าสุดมี Node tests และ Edge headless smoke ตาม changes ไม่ใช่ browser end-to-end ทุก flow/อุปกรณ์จริง และยังไม่ได้ส่ง Clipboard ไป LINE หรือยืนยันไฟล์จากหน้าต่างดาวน์โหลด OS

## ตารางเปอร์เซ็นต์การผ่อน (Payment Milestone)

- เปิด Popup เดียวจาก Percent ในรายชื่อลูกค้า หรือปุ่มข้าง Progress ใน Customer Detail/Contract Detail โดยส่งสัญญาที่แสดง ไม่เปลี่ยนหน้าและไม่บันทึกธุรกรรม
- แสดงลูกค้า/รหัส/สินค้า ราคาขาย snapshot สัญญา เงินจริงที่ตัดเงินต้น คงเหลือตาม ledger และเปอร์เซ็นต์เงินต้นจริงทศนิยมหนึ่งตำแหน่ง ไม่รวมส่วนลดหรือดอกเบี้ยในยอดชำระ
- เป้าหมายกลาง `paymentMilestoneConfig.targets` เริ่มที่ 30/35/40/45/50/55/60 เปอร์เซ็นต์ ปรับได้โดยไม่แก้ renderer
- คำนวณเป็นสตางค์: ยอดเป้าหมาย = ปัดเศษ(ราคาขายเป็นสตางค์ × เปอร์เซ็นต์ ÷ 100); จ่ายเพิ่ม = Max(0, เป้าหมาย − เงินต้นที่รับจริง); คงเหลือเมื่อถึง = Max(0, คงเหลือปัจจุบัน − จ่ายเพิ่ม) คงเหลือปัจจุบันรวมผลส่วนลดตาม helper เดิม
- ถึงเป้าหมายแสดง “ถึงแล้ว” สีเขียว เป้าหมายถัดไปที่ยังชำระถึงได้ใช้สีม่วงอ่อน หากจ่ายเพิ่มเกินเงินต้นคงเหลือ ให้แจ้งว่าไม่สามารถถึงเป้าหมายด้วยการชำระเงินจริงเพิ่มได้ กรณีปิดด้วยส่วนลดเปอร์เซ็นต์เงินจริงจึงอาจไม่ถึง 100%
- ราคาขายศูนย์/ไม่ถูกต้องแสดงข้อความแทนตาราง ป้องกันหารด้วยศูนย์และค่าติดลบ
- สัญญาเดียวเลือกอัตโนมัติและซ่อน Dropdown; ข้อมูลเดิมหลายสัญญาเลือกสัญญาได้ รวมสัญญาปิดยอด โดยยอดและตารางแยกขอบเขตสัญญา Milestoneไม่สร้างสัญญา การสร้างใช้workflowปัจจุบันและสิทธิ์Server
- คำนวณเฉพาะเปิด Popup/เปลี่ยนสัญญา อ่าน arrays ล่าสุดทุกครั้ง ไม่คำนวณตารางเป้าหมายระหว่าง Render Customer List ไม่เรียก API หรือเก็บผลถาวร
- Popup 700px ใช้ Modal/การคืน focus/Escape เดิม ตารางสี่คอลัมน์เงินชิดขวา รองรับมือถือโดยไม่ล้นทั้งหน้า
## Compact Quick Payment Popup

- ใช้ Modal เดิม กว้างตาม token 880px สูงไม่เกิน90dvh Header กระชับ ไม่แสดง Step Indicator; Customer/Overdue Cards คู่กัน 50:50 เมื่อขาดส่ง และเต็มแถวเมื่อปกติ มือถือเรียงแนวตั้ง
- ภายใน form แยก payment-form-body ที่ scroll ได้จาก Footer ซึ่งเป็น flex sibling อยู่ด้านล่างตลอด ไม่ทับข้อมูลหรือเลื่อนหายไปกับเนื้อหา ยอดรับเงินจริงด้านซ้าย ปุ่มยกเลิก/บันทึกและสรุปด้านขวา มือถือจัดสองแถว
- Segmented Control สร้างจาก options ของ transactionType เดิม รวม disabled state และ aria-pressed ส่งการเปลี่ยนกลับ switchTransactionType เดิม ไม่เพิ่มกฎส่วนลดหรือยกเว้นดอกเบี้ย ในฟอร์มเพิ่ม/แก้แบบปกติยังใช้ select เดิม
- จำนวนเงินสูง48px Smart Amount36px/เรียงเดิม วันที่ เวลา ช่องทางอยู่แถวเดียวบน Desktop และวันที่/เวลาแสดงตลอด Default Asia/Bangkok/แก้ย้อนหลังได้ตามเดิม
- หมายเหตุเจ้าหน้าที่เป็น Input บรรทัดเดียว พร้อม Auto Remark อ่านอย่างเดียวเมื่อเกี่ยวข้อง หมายเหตุหลายบรรทัดจากรายการเก่าที่เปิดแก้จะแสดงเป็นบรรทัดเดียว แต่คงค่าเดิมใน ledger หากผู้ใช้ไม่ได้แก้ข้อความ
- แสดงกำลังบันทึก/aria-busy ระหว่าง save เดิมพร้อม lock ป้องกันซ้ำ ไม่เปลี่ยน Preview Only/Interest Policy/Gap/Smart Amount/PNG หรือข้อมูลที่บันทึก
## Server Interest / Persistent Ledger

ส่วนนี้ระบุพฤติกรรม Server ปัจจุบันแทนข้อความ Prototype/Sandbox ข้างต้นเมื่อใช้ผ่าน node server.js:

- Node.js + SQLite และบัญชีผู้ใช้จริง admin/manager/cashier/viewer ตรวจสิทธิ์/CSRF/validation บน Server เก็บเงินเป็นสตางค์และคิดดอกเบี้ยด้วย BigInt fractions
- ค่าเริ่มต้นDisabled/1.25%/รอบว่าง Active ต้องมีคำยืนยันประเภทสัญญา อัตรา/รอบ ฐาน เงื่อนไขผิดนัด ลำดับตัดชำระ เอกสารอ้างอิง วันที่ และผู้ดูแลที่อนุมัติ ไม่ยอมรับ imported approval flags
- ส่วนกลางเป็นค่าเริ่มต้นสำหรับสัญญาใหม่ สัญญาเดิมมี snapshot แยก เปลี่ยนเวอร์ชัน/ปิดคิดในอนาคตโดยไม่ลบยอดเดิม ผู้ดูแลเลือกข้อยกเว้นรายสัญญาใน Advanced ได้
- เงินต้นรายงวดต้องมาจากสัญญาจริง รวมเท่าราคาขาย snapshot และไม่มี due date ก่อนเปิดสัญญา; ใช้ช่วงผิดนัดที่ยืนยันแล้ว หรือกฎวันถัดจาก due ที่ตรวจแล้ว ไม่เดาฐานจาก minimum/จำนวนครั้ง/ราคาปัจจุบัน
- Payment Gap ยังคงเดิมและแยกจากฐานหนี้ผิดนัดทางกฎหมาย ไม่มี receipt วันว่าง ไม่มี catch-up minimum และไม่ทบต้น
- Popup ใช้ input ยอดรับรวม/Quick Amount เดิม แบ่งเงินต้นและดอกเบี้ยตามเงื่อนไขที่อนุมัติ บันทึกหนี้ใหม่เฉพาะ recorded และผ่านเงื่อนไขครบ ภาระไม่ครบยังไม่ปิดสัญญา ส่วนลด/ยกเว้นไม่ใช่เงินรับหรือ progress
- บันทึก Payment/Allocation/Assessment/Audit/Idempotency แบบAtomic การแก้/ลบย้อนหลังที่ทำให้ accrued เปลี่ยนต้องแสดงผลต่าง ยืนยัน review token ของ snapshot และมีเหตุผล จึงเพิ่ม Adjustment ที่ไม่ใช่เงินรับโดยไม่แก้ actual cash เอง
- History6คอลัมน์/ไอคอนเดิม Adjustment อ่านอย่างเดียว ภาพสรุป4คอลัมน์ใช้แถวขาดส่ง/หนี้ดอกเบี้ยที่บันทึกจริง/ยอดรับรวม ไม่ใช้ Preview เป็นหนี้หรือรายรับ Milestone นับเฉพาะเงินต้นจริง
- Dashboard/Reports แยก principal cash, actual interest, total cash, interest receivable, waived interest และ principal remaining ใช้ข้อมูลจริง ไม่รวม Preview หรือ waiver เป็นรายรับ
- Reload/Restart เก็บข้อมูลในSQLite Backup ใช้ SQLite API จริง Restore แบบOfflineตรวจ integrity/schema/เก็บฐานเดิม/ยกเลิกSessions; ImportPrototypeทำเฉพาะฐานว่างพร้อมจำนวน/confirmationและPolicyถูกลดเป็นPreview/Disabled

ดู schema/API/activation/ข้อจำกัดใน [production-interest.md](production-interest.md) และ [test matrix](interest-test-matrix.md) ยังไม่รับรองกฎหมายหรือสภาพแวดล้อม Production ด้วยผล Unit/Headless tests เพียงอย่างเดียว
