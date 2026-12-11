# Supabase Integration — Phase 1 (2026-12-11)

สถานะล่าสุด: ผู้ใช้ให้Project URL/Publishable Keyแล้ว ตั้งใน.envด้วยชื่อ SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY (โปรเจกต์นี้ไม่ใช่Next.jsจึงไม่ใช้NEXT_PUBLIC_ prefix) และทดสอบผ่าน scripts/check-supabase-connection.cjs: Auth settings HTTP200, OpenAPI metadata HTTP401 ไม่มีการอ่านแถวธุรกิจ/บันทึก/ย้ายข้อมูล ยังไม่ตรวจ authenticated table reads หรือยืนยันSchema/RLS จนมีSupabase sessionและSQLcatalogจริง ข้อความผลPhase1ด้านล่างที่ระบุว่าขาดURL/Keyเป็นสถานะก่อนรับConfigครั้งนี้

ทดสอบซ้ำด้วย `node scripts/check-supabase-connection.cjs` ใช้.envที่ไม่เข้าGit อ่านเฉพาะ /auth/v1/settings และ /rest/v1/ OpenAPI ไม่ส่งqueryตารางลูกค้า/ธุรกรรม ผล401ไม่ยืนยันว่าRLSถูกต้องหรือKeyใช้ได้ทุกAPI ห้ามแก้เป็นanon/public accessเพื่อให้ตรวจผ่าน เปิดแอปพร้อมConfigด้วย `node --env-file=.env server.js` บัญชีNodeเดิมไม่ได้เป็นSupabase Authโดยอัตโนมัติ

## 1. Architecture ที่ตรวจจาก Source

- HTML/CSS/JavaScript แบบ global scripts ใน index.html ไม่มี Framework หรือ Bundler ลำดับเริ่มต้นและ UI เดิมคงอยู่
- browser arrays เป็น working state; backend-client.js ใช้ /api/session และ hydrateBackendState เติมข้อมูลจาก Node Server ไม่ใช่ฐานหลักใน LocalStorage
- HTTP production path: Node.js + native node:sqlite ใน server/app.js และ server/database.js (Schema migrations 1–3) มี users/sessions, salted scrypt password, HttpOnly SameSite cookie, CSRF, role permissions และ optimistic revision
- SQLite เก็บ customers/products เป็น data_json; contracts/transactions มี relational keys และจำนวนเงิน integer cents ควบคู่ JSON Ledger; payment_methods อยู่ใน settings; overdue_overrides มี FK ไป Contract/Source Transaction/User
- server/finance.js และ shared interest/payment-gap/financial/display cores เป็นแหล่ง Validation/Calculation; การบันทึก receipt, ดอกเบี้ย, allocation/replay, assessment, audit, revision และ idempotency เป็น atomic transaction
- ประวัติ interest_policies, interest_assessments, transaction_revisions, audit_events และ idempotency_keys มีจริง ไม่ได้ครอบคลุมด้วยชื่อ 11 ตารางอย่างเดียว
- Document module ใช้ documentTemplates ในหน่วยความจำ และ document_versions เป็น Snapshot ใน Contract Object; Snapshot ที่อยู่ใน Contract จะถูก serialize ผ่านเส้นทางบันทึก Contract แต่การสร้าง Preview/แก้ Template ไม่ใช่ระบบจัดเก็บไฟล์หรือเทมเพลตบน Backend ถาวรอัตโนมัติ
- file:// เป็น prototype แยก ไม่ใช่ silent fallback เมื่อ API ล้มเหลว

ข้อกำหนดเก่าใน AGENTS.md ที่กล่าวว่าไม่มีฐานข้อมูล/package manager ไม่ตรงกับ Source ปัจจุบัน: มี Node/SQLite อยู่ก่อนงานนี้ ส่วน package.json/lockfile เพิ่มใน Phase นี้เพื่อ SDK ตามคำขอ ไม่เปลี่ยน Technology Stack

## 2. Connection ที่เตรียมไว้

ติดตั้ง @supabase/supabase-js **2.120.0** แบบตรึงเวอร์ชันใน package-lock.json ใช้ UMD bundle ที่ copy มา vendor/supabase.js พร้อม LICENSE/sha256 ไม่มี CDN/Bundler และไม่มี install lifecycle script

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run vendor:supabase
Copy-Item .env.example .env
# กรอก SUPABASE_URL และ SUPABASE_PUBLISHABLE_KEY ใน .env
node --env-file=.env server.js
```

ไม่จำเป็นต้องติดตั้ง SDK ใหม่ทุกครั้งที่เปิดระบบ ไม่มีการอ่าน .env อัตโนมัติเมื่อใช้ node server.js โดยไม่ใส่ --env-file ต้อง restart server หลังเปลี่ยน env หากมี Server เปิดอยู่ให้หยุดตัวเดิมตามปกติก่อน ไม่แก้ไฟล์ SQLite/Lock เพื่อเปิดซ้ำ

- supabase-config.js เป็น Central Config/รายชื่อ 11 ตาราง ตรวจ URL แบบ HTTPS origin และรับเฉพาะ sb_publishable_ ไม่รับ Secret/JWT service_role หรือ URL ที่ฝังรหัสผ่าน
- /api/supabase/config เปิดเผยเฉพาะ public connection configuration ไม่มีบัญชี/JWT/ข้อมูลธุรกิจ; env และ node_modules ไม่อยู่ใน static allowlist
- CSP เปิด connect-src ให้เฉพาะ HTTPS Project Origin ที่กำหนด ไม่เปิด wildcard; SDK โหลดจาก same-origin เท่านั้น Phase นี้ไม่ใช้ Realtime/WebSocket
- supabase-client.js เป็น lazy singleton: ไม่มี SDK load/request จนเรียกใช้อย่างชัดเจน ไม่เรียกจาก initializeBackend ไม่ hydrate หรือเขียนทับ arrays และไม่ผูกกับ savePayment
- Session Supabase อยู่ในหน่วยความจำ: persistSession=false, autoRefreshToken=false, detectSessionInUrl=false รีโหลด/หมดอายุต้องเข้าสู่ Supabase ใหม่ใน Phase นี้ ไม่เก็บข้อมูลธุรกิจหรือ token ใน LocalStorage
- getStatus()/subscribe() แจ้ง idle/loading/disabled/ready/authenticating/authenticated/checking/checked/error; ready แปลว่า Client พร้อม ไม่ใช่ผ่าน Connection/RLS แล้ว Network request มี timeout15วินาทีและแสดง error ไม่ fallback ไป SQLite

ตัวอย่างสำหรับผู้พัฒนาใน DevTools (ไม่เพิ่มหน้า Login/ปุ่มให้ผู้ใช้ใน Phase นี้):

```javascript
const unsubscribe = CRMSupabase.subscribe(state => console.log(state));
await CRMSupabase.getClient();
// Supabase Auth ใช้บัญชี Supabase แยกจาก username/password ของ Node เดิม
await CRMSupabase.authenticate(email, password); // ไม่ log รหัสผ่าน/Token
const result = await CRMSupabase.checkConnection();
console.table(result.tables);
await CRMSupabase.signOut();
unsubscribe();
```

checkConnection ตรวจ user กับ Supabase Auth ก่อนส่ง HEAD select PK ของแต่ละตาราง ไม่ดึง record ลูกค้า/การเงิน; app_settings ใช้ key ตารางอื่นใช้ id ผล readable หมายถึง endpoint/column query ใช้ได้เท่านั้น ไม่มีการรับรอง FK/RLS/สิทธิ์ทุกแถว ไม่มีการอ่านแบบไม่Loginจาก service นี้ การมีแถวว่างหรือ HEAD สำเร็จไม่พิสูจน์ RLS

## 3. Data Dictionary v2 เทียบกับระบบเดิม

แหล่งข้อมูลผู้ใช้: Installment_CRM_Supabase_Data_Dictionary_v2.csv (99 Fields / 11 Tables) สำเนา [CSV](supabase-data-dictionary-v2.csv) เป็นเอกสาร Schema ที่ตั้งใจใช้ **ไม่ใช่ introspection จากฐานจริง** ไม่มี nullability/defaults/DDL CHECK/Policies/Grants/Triggers จึงยังยืนยันสิ่งเหล่านี้ไม่ได้

| Table Supabase | Source เดิม / สิ่งที่สัมพันธ์กัน | จุดต่างที่ต้องออกแบบก่อน CRUD |
|---|---|---|
| profiles | users + Auth.has/roles | UUID FK auth.users.id ถูกระบุใน CSV; เดิม4บทบาท admin/manager/cashier/viewer เทียบกับ admin/staff ไม่เท่ากัน ไม่ลดสิทธิ์หลายบทบาทเป็น staff โดยอัตโนมัติ ต้องมีบทบาทและ disabled mapping ที่ยืนยัน และห้ามผู้ใช้แก้ role/is_active ของตนเองเพื่อเพิ่มสิทธิ์ |
| customers | customers.data_json: id/name/age/nationality/phone | UUID id ต่างจากรหัสลูกค้าเดิมแบบข้อความ ใช้ customer_code เป็น display code; name ไม่แยก first/last เดิม, age ไม่สามารถแปลงเป็น birth_date แน่นอนได้ ห้ามเดาวันเกิด/แยกชื่อโดยไม่ตรวจ |
| products | products.data_json: name/status/prices[]/cost breakdown/images | CSV มีราคาเดียว/sku/capacity/is_active แต่ระบบเดิมมีหลายPrice Tier/ต้นทุนหลายส่วน/รูปสินค้า ต้องรักษาTier/การปิดใช้งานและตัวอ้างอิงเดิม ไม่แทนทุกสัญญาด้วย master price ล่าสุด |
| contracts | Contract JSON + sale_price_cents/customer_id | sale_price/cost_snapshot/frequency/minimum/start_date ใกล้เคียง แต่ id เป็นUUID, contract_no แยก; installment_type↔contract_type, due_day↔due_weekday/monthday/end-of-month ต้องมี adapter; first_due_date ไม่เท่ากับ next due ที่ derive เสมอ CSVขาด product/price name snapshots, base_price/cost_breakdown_snapshot, overdue_schedule baseline, interest policy/history/legal terms/accounting mode, handover config และ document_versions ที่ใช้จริง |
| transactions | transactions + nested interest_records + revisions | CSV type payment/interest/discount/waiver ไม่ตรง payment/discount/interest_waiver/interest_adjustment และ nested noncash fees เดิม ต้องแยกเงินจริง/หนี้ดอกเบี้ย/ยกเว้น/ส่วนลดกับ allocation ให้เท่าเดิม principal_delta/interest_delta ต้องตกลงsignและmeaning; amount/effective_at ไม่พอแทน snapshot/entry_mode/transaction_time/auto_note/approval/policy/void/replay history |
| payment_gap_overrides | overdue_overrides + OverdueOverrideCore | CSV original_count/adjusted_count ไม่แยก days/periods; ไม่มี source_transaction_id/gap_reference/updated_by; action correction/waiver เทียบ edit/waive; status revoked/review เทียบ restored + derived needs_review ต้อง mapping ที่ไม่ทำให้รายการลบกลับมา |
| payment_methods | settings.payment_methods map เช่น cash/transfer | UUID id แทน text method key ต้องคงความหมายใน receipt เก่า/ช่องทาง inactive รวม sort_order โดยไม่แก้ประวัติย้อนหลัง |
| contract_templates | documentTemplates[].versions[].body | CSV storage_path/version ไม่มี body; ต้องตกลงเก็บ template body ใน private file หรือข้อมูลมีเวอร์ชัน ไม่แต่งข้อความหนังสือยินยอมขึ้นใหม่ |
| contract_documents | contract.document_versions / document snapshots / Blob exports | CSV snapshot jsonb เหมาะสำหรับ snapshot ได้ ต้องคง customer/contract/template/variables; path ต้อง private Storage + signed URL ไม่ใส่ public customer document; ยังไม่ upload/storage CRUD Phase นี้ |
| app_settings | settings + UI/Policy/Milestone configurations | key/value jsonb ใกล้เคียง แต่ policy version/history กับ revision concurrency ต้อง immutable/atomic ตามเดิม ไม่เปลี่ยน policy ไปทับสัญญาเดิม |
| audit_logs | audit_events + transaction_revisions + override audits | entity_id UUID ขณะที่ entity เดิมมีทั้ง text/setting keys; before/after JSONตรงแนวทาง แต่ต้อง server-generated actor/time และ append-only, เก็บ request/revision/reason/financial impact ให้ครบ ผู้ใช้ต้องแก้/ลบ audit ไม่ได้ |

## 4. สิ่งที่จำเป็นต้องตกลงเพิ่ม — ยังไม่สร้าง Field/Table

1. **Identifiers/ความสัมพันธ์**: UUID ใหม่และ legacy codes ต้องมี mapping คงที่สำหรับทุก FK/Reference/Blob Snapshot; ห้าม cast รหัส C001/TXN... เป็น UUID หรือผูกแถวคนละสัญญา กฎ1รหัสลูกค้า1สัญญาต้องตรวจเส้นทางwriteเหมือนเดิม ข้อมูลเก่าที่มีหลายสัญญาต้องตรวจแยกก่อนบังคับ constraint
2. **Snapshot metadata ที่ยังขาด**: ราคาหลายTier/ชื่อสินค้า-ราคา/ต้นทุนย่อย/Calendar baseline/Policy approval/interest_records/void/revision/เหตุผลต้นฉบับ ต้องมีที่เก็บ เช่นเพิ่ม JSONB payload ที่กำหนดSchemaชัดเจนในตารางเดิม หรือ normalized structures หลังทบทวนร่วมกัน ยังไม่เลือกหรือเพิ่มให้เอง
3. **Overrides**: อย่างน้อยต้องรักษา Source Transaction Reference, stable Gap Reference, original/adjusted days และ periods แยกกัน, updated_by, restore/review status เหตุผลคือรองรับ replay/backdate และคืนค่าที่ผู้ใช้ขอไว้ ไม่ใช่เพียงจำนวนงวดเดียว
4. **เงิน/วันที่**: numeric(14,2) ควรเก็บเงินจริงแบบexact decimal; JS adapter ต้องผ่าน helper cents เดิม ไม่ใช้ floating arithmetic ใหม่ ค่าprincipal_delta/interest_delta ต้องพิสูจน์reconciliationกับcoreก่อนwrite วันที่ effective_at ต้องรักษา Asia/Bangkok + เวลาไม่ทราบ + tie-breaker/sequence เดิม UUID random ไม่แทนลำดับรายการที่เวลาเท่ากันได้โดยอัตโนมัติ
5. **Atomic/idempotency**: transactions.idempotency_key UNIQUEอย่างเดียวไม่แทน actor+key+request_hash+response เดิม และคำขอเดียวสร้างหลายrow ต้องกำหนด transactional request registry/optimistic revision/replay/audit เช่น Postgres RPC/Backend transaction ก่อนย้ายการเงิน ห้ามใช้หลาย .insert แยกกันแล้วนับว่าสำเร็จ
6. **Auth/Audit/Policy**: ต้องออกแบบการแทน interest_policies/assessments/revisions/idempotency ใน11ตารางหรือยอมรับตารางเฉพาะพร้อมเหตุผลภายหลัง ตอนนี้ไม่เสนอSQLสร้างจริง ไม่เปิดActiveดอกเบี้ยหรือเปลี่ยนสูตร

## 5. ตรวจ Schema และ RLS บนโปรเจกต์จริง

1. รัน [inspect-supabase-schema.sql](../scripts/inspect-supabase-schema.sql) ใน Supabase SQL Editor ด้วยสิทธิ์ผู้ดูแล เป็น SELECT catalog-only ไม่อ่านแถวธุรกิจ/ไม่สร้างTable/ไม่ปิดRLS ได้JSONของ Columns/Type/PK/FK/Constraints/Indexes/Triggers/Policies/Table+Column Grants/Public Security Definers
2. Export JSONคอลัมน์ report เป็นไฟล์ แล้วรัน:

```powershell
node scripts/validate-supabase-schema.cjs path/to/exported-report.json
```

3. Validator เทียบกับCSV: Table/Column/Type/PK/FK/Unique/RLS flag/การมีPolicy ไม่มีการแก้ฐาน; แม้ไม่พบ issue จะคืน crudReady:false และ rlsVerified:false เสมอ เพราะยังต้อง review CHECK/NULL/Default/Functions/Policies จริง
4. ทบทวนทุกตาราง: RLSเปิด, ไม่มี anon/public policy ให้เข้าข้อมูลลูกค้า/การเงิน, authenticatedถูกจำกัดตามสิทธิ์ร้าน, profiles.role ไม่self-escalate, audit append-only, FKไม่cascadeลบเงินจริง/ประวัติ, Security Definer/search_path/EXECUTE grants ไม่เปิดช่อง bypass และตรวจ private Storage แยกจากTableRLS
5. ทดสอบจริงด้วยบัญชีอย่างน้อย2สิทธิ์ + ผู้ไม่Login + ผู้ถูกdisabled ให้ยืนยันการปฏิเสธต่างสิทธิ์/ข้ามขอบเขต และทดสอบหมดอายุSession ฝั่งRLS/Backendโดยไม่ใช้service_role ไม่ถือว่าการLoginบนNodeเดิมทำให้ auth.uid() มีค่าในSupabase

## 6. แผน CRUD ตาม Module

| ลำดับ | Module | ขั้นตอนและเงื่อนไข |
|---|---|---|
| 0 | Connection/Schema/Auth design | Phaseนี้: Config/SDK/Read-only diagnostics/catalog review; รอURL/Key/Metadataจริง |
| 1 | Authentication/Profiles | Supabase Auth + approved role mapping + Node JWT verification/session strategy + RLS tests ก่อนเปิดใช้แทนระบบเดิม ห้ามใช้รหัสผ่าน/hash users เดิมเป็น Supabase identity |
| 2 | Payment Methods/Settings | Read-only adapter เปรียบเทียบkey/valueกับเดิม แล้วเลือกcutoverเป็นรายmodule หลังอนุมัติ ไม่dual-write ไม่fallback |
| 3 | Products/Customers | Adapter UUID↔legacy code, price tiers, birth_date/age, image/private metadata; ทดสอบRLS/constraintsก่อนเปิดwrite |
| 4 | Contracts/Documents | Immutable sale/cost/product/calendar/policy snapshots; template versions/private Storage; Contract CRUDผ่านvalidationเดิม |
| 5 | Overrides | Gap/Source references, reason/restore/review/actor/audit พร้อม replay/backdate tests |
| 6 | Financial Transactions | ทำหลังสุด ใช้Server/RPCแบบatomicรวมallocation/fee/audit/idempotency/revision ตรวจold-vs-new cents/interest-first/discount/waiver/backdate/delete/ปิดยอด/ปลายเดือน/การแข่งขันบันทึกก่อนcutover |
| 7 | Reports/Behavior/Summary | derive จาก DTO/ledgerเดียว ใช้ core/render เดิม ป้องกันข้อมูลไม่ครบจาก pagination; ทดสอบPNG/Download/Copy/กำไร/ทุกสิทธิ์ |

ไม่ย้ายข้อมูลเก่าโดยอัตโนมัติ ไม่dual-write ไม่อ่านSupabaseแล้วบันทึกลงSQLiteผสมกัน เมื่อwriteระบบใหม่ล้มเหลวต้องแจ้งErrorและไม่บันทึกแหล่งอื่นแทน การย้ายจริงต้องมีBackup/Reconciliation/Cutoverที่ผู้ใช้อนุมัติแยก

## 7. ผลตรวจและขอบเขตที่ยังไม่ยืนยัน

- ยืนยันจากSource/CSV: SQLite+Node architecture, 99Fields/11Tablesและจุดต่างในตารางข้างบน; SDKติดตั้งและvendorhashตรวจแล้ว
- Automated tests ใช้ configสมมติ/SDK mocks/SQLiteชั่วคราว: singleton, deny unauthenticated query, no persistence/fallback, timeout option, error/loading state, public-only config/CSP, server dataยังต้องLogin, schema mismatch detection
- ยังไม่ยืนยัน: ConnectionกับSupabaseจริง, Tables/DDL/Indexes/Triggersจริง, Auth providers/users/rolesจริง, RLS/Storage policyจริง ไม่มีURL/KeyหรือผลSQLcatalogจึงยังรายงานPASSไม่ได้
- Authฝั่งNodeและกฎการเงินเดิมยังเป็นระบบใช้งาน ไม่มีMigration/แก้ไขข้อมูลร้านหรือSchemaในPhaseนี้
- ผลรันจริง: `node --no-warnings --test tests/*.test.js tests/*.test.cjs` ผ่าน169/169; `node --no-warnings tests/interest-browser.cjs` จบexit0 โหลดUMD SDKจริงผ่านCSPและsingleton/no-anonymous-queryในEdge พร้อมFlowเดิม; `node --check` ผ่านไฟล์JSที่แก้/เพิ่ม SQLcatalogเป็นเครื่องมือที่เตรียมไว้ ยังไม่ได้รันบนPostgreSQLจริง

## 8. ไฟล์ที่สร้างและแก้ไข

- Connection: เพิ่ม .env.example, supabase-config.js, supabase-client.js; แก้ server/app.js (public config/CSP/static allowlist), index.html (เพิ่มscriptsโดยไม่initializeหรือเปลี่ยนUI)
- SDK: เพิ่ม package.json, package-lock.json, scripts/vendor-supabase.cjs, vendor/supabase.js, vendor/supabase-LICENSE, vendor/supabase-package.json; เพิ่มignoreสำหรับ.env/node_modules
- Schema review: เพิ่ม docs/supabase-data-dictionary-v2.csv, scripts/inspect-supabase-schema.sql, scripts/validate-supabase-schema.cjs และรายงานฉบับนี้
- Verification/docs: เพิ่ม tests/supabase.test.cjs; แก้ tests/interest-browser.cjs สำหรับSDKจริงกับConfigสมมติ; อัปเดต README.md, docs/requirements.md, docs/architecture.md, docs/changes.md

Sourceการเงิน, Data Model, Payment Popup CSS/handlers และ Transaction Summary ไม่ได้แก้ในPhaseนี้

อ้างอิงวิธีติดตั้ง/Session/RLS: [Supabase JS installation](https://supabase.com/docs/reference/javascript/installing), [Client initialization](https://supabase.com/docs/reference/javascript/initializing), [API keys](https://supabase.com/docs/guides/getting-started/api-keys), [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
