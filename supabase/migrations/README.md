# Installment CRM — SQL Migration Pack (draft v1)

**จัดทำ SQL เท่านั้น ไม่มีการ Execute กับ Supabase หรือฐานอื่น** SQL ทั้ง5ไฟล์ใช้ใน Supabase SQL Editor โดยผู้ดูแลโปรเจกต์ เมื่อผ่านการตรวจจริงแล้วเท่านั้น

## ฐานที่ตรวจและสิ่งที่ยังไม่ยืนยัน

- เทียบกับ Source ปัจจุบัน: server/schema.sql, migration-3.sql, finance.js, transaction-management.js, interest-booking-core.js, payment-gap-core.js, contract-financial-core.js และเอกสารSchema Review
- ใช้ Context DDL 11ตารางที่ผู้ใช้ส่งเป็นฐานอ้างอิง **ยังไม่ได้เชื่อมSQL Editorไปอ่านActual catalog** PublishableKeyไม่ให้สิทธิ์อ่านCatalog/RLSทั้งหมด และผู้ใช้ระบุไม่ให้Execute SQLอัตโนมัติ ดังนั้นไฟล์01เป็นขั้นตอนที่ผู้ดูแลต้องรันเพื่อยืนยันActual Schemaก่อนใช้02
- ยังไม่ได้รับไฟล์Proposed13Tablesฉบับเต็ม ร่างนี้เสนอเพิ่ม `product_prices` และ `interest_records` ตามข้อมูลราคาหลายTierและnoncash receivableที่Sourceใช้งาน ไม่อ้างว่าเป็น13ตารางที่ผู้ใช้ยืนยันแล้ว ถ้าร่างERDของร้านใช้ชื่อ/โครงสร้างอื่น ให้หยุดและเทียบก่อน
- Schemaธุรกิจ: 11ตารางเดิม + 2ตารางใหม่ = **13 public tables** มี `crm_migration.journal` เพิ่มในprivate schemaสำหรับbaseline/rollbackเท่านั้น ไม่ใช่ตารางธุรกิจ ไม่เปิดในData APIและไม่ให้anon/authenticatedเข้าถึง

## ลำดับ Run

| ไฟล์ | วิธีใช้ / ผลที่ควรได้ | ต้องหยุดเมื่อ |
|---|---|---|
| 01_pre_migration_check.sql | อ่านActual catalog/ชนิดข้อมูล/PK/FK/Policy/Grant/Triggerและจำนวนปัญหา ไม่มีwrite; Exportทุกresult+NOTICE/WARNINGไว้ | มีBLOCKER, Auth profileไม่ตรง, รหัสซ้ำ, หลายสัญญาต่อรหัส, precisionผิด, Schemaไม่ตรงContext หรือยังไม่ได้review13Tables |
| 02_schema_migration.sql | หลังBackupและMaintenance สร้างSchemaเพิ่มเติม/แก้ชนิด/Default/Constraints/Indexes/Guard บันทึกbaselineในprivate journal; Transactionเดียว | SQLerrorทุกชนิด ไม่แก้ด้วยการลบข้อมูล/ปิดTrigger/RLS/เปลี่ยนตัวเลขมั่ว ต้องROLLBACKและreview |
| 03_rls_policies.sql | หลัง02สำเร็จในMaintenanceเดียวกัน เปิดRead-onlyตามสิทธิ์และปิดBrowserDMLทั้งหมด ไม่ลบPolicyเดิมแต่ครอบด้วยRestrictive Fence | Role mapping/RLS/Grants/Functionsเดิมยังไม่ตรวจ หรือใช้หลายร้าน/หลายTenant |
| 04_post_migration_check.sql | อ่านผลเทียบจำนวนแถว/RLS/FK/Allocation/Auditและรายการต้องreconcile | ข้อมูลเก่าหรือSnapshotยังไม่ครบ, ledger_version=0, negativebalance, RLS/actorผิด; ห้ามเปิดwriteเพียงเพราะโครงสร้างผ่าน |
| 05_rollback.sql | ใช้เฉพาะเมื่อ02/03commitแล้วและไม่มีappwriteหลังMigration ต้องใช้Maintenance | Rowhashเปลี่ยน/มีข้อมูลใหม่ ต้องใช้แผนrecoveryที่reviewจากBackup ห้ามบังคับข้ามguard |

วิธีรัน: เปิดไฟล์ทั้งไฟล์ในSQL Editorทีละไฟล์ อย่ารันทุกไฟล์รวมกัน อย่ารัน05ต่อจาก04เมื่อไม่ได้ต้องการRollback ทุกไฟล์มีBEGIN/COMMITของตนเอง ถ้าเกิดerrorในtransactionให้ใช้ `ROLLBACK;` ก่อนตรวจ/รันใหม่ **02/03ไม่ใช่สคริปต์สำหรับรันซ้ำ** journalกันเขียนทับbaseline

กรณีERROR42701จากคอลัมน์ที่มีอยู่ก่อน เช่น `transactions.entry_mode` หรือ `payment_gap_overrides.source_transaction_id`: 02ฉบับแก้ตรวจครบทุก47คอลัมน์ที่จะเพิ่ม แล้วใช้ADD COLUMN IF NOT EXISTSเฉพาะเมื่อชนิดข้อมูลตรง เป็นplain writable column และFKเดิมไม่มีtarget/delete actionขัดกัน ข้อมูล/defaultของคอลัมน์เดิมไม่ถูกลบหรือเขียนทับเพื่อแก้collision หากมีหลายจุดไม่ตรงจะรายงานร่วมกันก่อนดำเนินการ ไม่ใช่ปล่อยให้errorทีละคอลัมน์

Required NOT NULLทั้ง11คอลัมน์ถูกตรวจว่ามีNULLเดิมหรือไม่ก่อน แล้วenforceหลังADD; ถ้ามีNULLจะหยุดไม่เติมให้เอง FKทั้ง3ช่องที่เคยอยู่ในinline ADDถูกตรวจ/เพิ่ม/validateชัดเจนอีกครั้ง เพราะIF NOT EXISTSข้ามinline FKด้วย ถอดdefaultสุ่มUUIDของFKตามแผนเดิม และตั้งsequenceใหม่ให้สูงกว่าเลขsequenceเดิมโดยไม่เปลี่ยนลำดับเก่า Baselineเก็บโครงสร้างก่อนแก้ทั้งหมดให้05คืนได้ คอลัมน์เดิมเช่นentry_mode/source_transaction_idไม่ถูกDROP

ให้รัน `ROLLBACK;` เพื่อออกจากtransactionที่errorก่อน แล้วคัดลอก02ฉบับใหม่ทั้งไฟล์มารันจากต้น ไม่รันต่อจากบรรทัดที่error หากjournalระบุว่าMigrationcommitแล้วให้หยุดตรวจ ไม่ข้ามjournalguard ไม่ลบtable/columnหรือรัน05เพียงเพราะ02ครั้งแรกerror การรองรับexistingcolumnsนี้ไม่ทำให้02/03เป็นสคริปต์ที่รันซ้ำได้หลังcommit

## ก่อนเริ่ม

1. ExportSchema+Data/Backupภายนอกที่คืนค่าได้จริง รวมAuth user mapping และStorage objects; journalไม่ใช่Backupฐานทั้งหมด
2. หยุดBackend/Scheduled jobs/Realtime writers/Importทั้งหมด ใช้Maintenance window ดำเนินการ01→02→03→04โดยยังไม่เปิดwrite
3. รัน01และบันทึกActual schema/RLS/Grants/Triggers/Views/Security Definers/Storage policiesเพิ่มเติมตาม [SQL inspector เดิม](../../scripts/inspect-supabase-schema.sql) ร่างนี้ไม่สามารถเดาสิ่งที่ไม่อยู่ในContextDDL
4. ตรวจProfile UUIDกับAuthUser UUID หากไม่ตรงให้จัดทำmapping/ความสัมพันธ์ด้วยข้อมูลจริง **ไม่สร้างAuthUserปลอม ไม่สุ่มUUIDแทนactor ไม่ลบProfileเก่าเพื่อให้FKผ่าน** `profiles.id`จะไม่มีrandomDefaultและผูกFK auth.usersแบบRESTRICT
5. กฎ1รหัสลูกค้า1สัญญารวมปิดยอดใช้Unique contracts.customer_id หากข้อมูลเก่ามีหลายสัญญาต้องreviewรหัสก่อน ไม่ลบสัญญาอัตโนมัติ
6. ต้องไม่มีUnknownเงิน/ดอกเบี้ยที่ใช้Text/NaN/ค่าBlank/ทศนิยมเกินกำหนด การCastจะabortถ้าสูญเสียprecision ไม่roundยอดเงินจริงให้ผ่าน

## Schema/Model Mapping และเหตุผลที่เพิ่ม

| กลุ่ม | สิ่งที่เพิ่มหรือแก้ | เหตุผลจากSource |
|---|---|---|
| Identity | UUIDเดิมทุกแถวคงเดิม; customer_code/contract_no/legacy_product_id/legacy_price_id/legacy_transaction_id | sourceใช้รหัสตัวเลข/P/PR/C/TXNไม่ใช่UUID ต้องadaptermappingแบบคงที่ ไม่castUUIDเป็นรหัสเดิม |
| product_prices | ราคา/ต้นทุน/ชื่อTier/สถานะ/legacyPriceIDและFKproduct | Productมีprices[]หลายราคา ไม่เปลี่ยนSnapshotสัญญาจากMasterล่าสุด |
| Contracts | product/price/details/cost snapshots, calendar_snapshot, legal terms, policy history, accounting mode, revision, metadata | ป้องกันชื่อราคา/ต้นทุน/Calendar anchor/Policyเก่าเปลี่ยนเมื่อแก้Master เก็บmetadataเดิมแบบlosslessในJSONB ไม่สร้างSnapshotย้อนหลังจากราคาปัจจุบัน |
| Transactions | amountเดิมคงเดิม; canonical principal_amount/interest_amount/type/date/time/sequence/revision/notes/metadata/softvoid | เงินสด=เงินต้น+ดอกเบี้ยที่รับจริง ส่วนลดไม่ใช่เงินจริง ยกเว้นไม่ใช่รายรับ เหตุผล/วัน/ลำดับต้นฉบับต้องอยู่ครบ |
| interest_records | NONCASH approved debt, gap/source references, approval/calculation/policy/terms snapshots, actor/void/revision | หนี้ดอกเบี้ยไม่ใช่เงินสด ไม่รวมเป็นเงินต้น; FK/Deferred checksตรวจsourceสัญญาเดียวกันและยอดจ่าย/ยกเว้นไม่เกินหนี้ที่อนุมัติ |
| Overrides | sourceTransaction, stable gap key, original/adjusted days+periods, updated_by, metadata | หลังreplay/backdateต้องใช้Overrideเดิม ไม่เปลี่ยนวันจริงหรือเงินต้น |
| Audit | เพิ่มreason/request/entity text key/metadata; ป้องกันUPDATE/DELETE/TRUNCATE | รองรับRevision/Impact snapshotsและentityที่เดิมเป็นtext ไม่แต่งactor UUID |
| Defaults | ถอดgen_random_uuidจากทุกFK/actor/relation/idempotency; คงไว้เฉพาะPrimary UUIDของentityใหม่ | FKต้องอ้างrecordจริง คำขอRetryต้องใช้keyเดิม ไม่สร้างidempotencyใหม่ทุกครั้ง |
| Types | เงินnumeric(14,2), rate numeric(9,4), days integer | ใช้exact decimalเทียบmoneyCentsเดิม ไม่มีrounding/เปลี่ยนสูตรดอกเบี้ย |

JSONB metadataมีไว้เก็บdata_json/approval/revision/assessmentsที่Sourceเดิมใช้ ยังไม่Backfillให้อัตโนมัติ Immutable policy versions และactor+idempotency request hash/responseต้องใช้atomic backendที่ออกแบบไว้ เช่นreserved private app_settings keys `crm.internal/...`, `crm.request/...` โดยBrowserอ่านไม่ได้ ไม่ได้เพิ่มTableที่14เพื่อบังคับรูปแบบเกินร่างนี้ และยังไม่ติดตั้งRPC/session/auth-adapterหรือแอบใช้service_roleเขียนแทน

## Financial Ledger: สิ่งที่ทำและสิ่งที่ไม่เดา

- Transactionเดิมอยู่ `ledger_version=0` ทั้งหมด ข้อมูล type/amount/deltas/status/เวลา/UUIDไม่ถูกลบ/แก้ให้เข้ากฎใหม่ ฟิลด์canonicalใหม่ยังNULL จะไม่เดาว่าdeltaเป็นบวกหรือลบ หรือแยกดอกเบี้ยที่รวมอยู่ในยอดให้เอง
- `ledger_version=1`ใช้เมื่อadapterผ่านCoreเดิมแล้ว: payment amount=principal+interest; discount principal=amount+เหตุผล; interest_waiverไม่ลดเงินต้น/ไม่ใช่cash; interest_adjustmentเป็นnoncash anchoramount0; date/effective_at/sequence/idempotencyต้องครบ ไม่มีการassignsequenceย้อนหลังให้รายการUUIDที่เวลาเท่ากัน
- Deferred constraint triggersตรวจเมื่อจบtransactionหลังล็อกContract: เงินต้นรวมไม่เกินราคาสัญญา, ดอกเบี้ยรับ+ยกเว้นไม่เกินหนี้noncashที่อนุมัติ และfee sourceต้องเป็นสัญญาเดียวกัน ทำให้receipt+feeบันทึกในtransactionเดียวได้ ไม่มีสูตรคำนวณอัตราดอกเบี้ยใหม่ในSQL
- Canonical writeถูกblockหากยังมีLegacy rowsในสัญญาหรือaccounting_modeยังไม่ใช่recorded เป็นcutover gate ไม่ใช่การเปลี่ยนยอดเก่า Legacy credit/Policy/เวลาที่ไม่ทราบต้องreconcileด้วยCoreเดิมก่อน ไม่แก้ดอกเบี้ยรับจริงเก่าให้ศูนย์เพื่อให้constraintผ่าน
- Sourceกฎยอดสุทธิ/เปอร์เซ็นต์/PaymentGap/Interest-firstยังอยู่ในJS Coreเดิม SQLไม่รับรองการแบ่งจ่ายหรือคำนวณดอกเบี้ยที่Clientส่ง การรับชำระต้องผ่านBackend/RPCที่verifyAuth/Role/CSRFและตรวจidempotency request hash+revision+ledger+auditในtransactionเดียว
- ไม่ลบFinancial row ใช้softvoid/anchorตามSource ห้ามUpdateContractID/FinancialIdentity และAuditเป็นappend-only การแก้ไขFeeยังต้องactor/reasonและผ่านCoreเดิม

## RLS / Authorization

- Modelนี้สำหรับร้านเดียวตามSource ไม่ใช่Multi-tenant ถ้ามีหลายร้านต้องเพิ่มtenant ownershipและreviewPoliciesก่อน
- 02เริ่มdeny-allทันทีและ03เปิดเฉพาะreadของactiveprofilesที่role admin/manager/cashier/viewer; staffเดิมไม่ถูกpromoteและไม่ได้สิทธิ์เอง
- No anonymous access; frontendห้ามINSERT/UPDATE/DELETE/TRUNCATEผ่านฐานโดยตรง รวมProfile role/is_activeและAudit ต้องใช้auditedauthorized backendหลังreview การให้DMLผ่านPolicyอย่างเดียวไม่รับรองBusiness Logic/Atomicity
- 03ใช้Restrictive FenceครอบPolicyเดิม ไม่ลบUnknown policyเพื่อให้เข้าได้ และRevokeColumn grantsเดิมด้วย กันสิทธิ์เดิมหลุดจากTable revoke
- Costs/ArbitraryMetadata/Snapshot/StoragePathไม่เปิดให้Browserอ่านครบผ่านselect(*) ส่วนต้นทุนAdmin/Managerให้Backendredact/authorizeตามSourceเดิม `product_prices`/`audit_logs`/settingsจำกัดAdmin/Manager แม้มีTable grants
- Definer helperอ่านเฉพาะroleของauth.uidตนเอง fixed search_path ไม่มีuser-controlledparameter ไม่ทำDatabasewrites ห้ามแก้เป็นservice_roleหรือปิดRLSเพื่อแก้permission
- SQLEditoradministrator/Rolesที่BYPASSRLSไม่เหมือนการทดสอบFrontend ต้องทดสอบreal Supabase sessions: anon, active admin/manager/cashier/viewer, disabled, missingprofile, unmappedstaff และอย่างน้อย2บทบาท ตรวจด้วยคำขอจริงไม่ใช้SQLEditorpostgresSELECTแล้วสรุปRLSผ่าน
- Views/Storage/buckets/Definer functionsเดิมนอก5ไฟล์ยังต้องreviewแยก สคริปต์ไม่ได้รับรองว่าไม่มีทางเข้าผ่านวัตถุอื่นที่ไม่อยู่ในSchemaที่ส่งมา

## Rollback แบบไม่ทำข้อมูลหาย

05เป็น**operational/security rollback** ไม่ใช่การล้างทุกObjectให้เหลือ11ตาราง:

- ย้อนชนิดข้อมูล/Default/NOT NULLของcolumnเดิมจากcatalogbaseline และคืนtextเดิมของinterest_basis/rate/days ไม่เดาหรือปัดเศษ
- **คง2ตารางใหม่/columnใหม่/privatejournalและข้อมูลไว้** ไม่DROP TABLE/COLUMN/CASCADE ไม่ปิดRLS
- คืนMaintenance deny-all ไม่คืนGrant/Policyที่อาจเปิดข้อมูลเก่าให้anon และคงAudit immutabletrigger ต้องตรวจสิทธิ์ก่อนเปิดระบบรุ่นเก่า
- Rowhashguardทุก13ตาราง หากมีwriteหลัง02แม้1แถวจะabort ไม่ลบเงินใหม่/คืนBackupทับAuditใหม่โดยอัตโนมัติ
- การคืนค่าตัวอักษรเดิมอาจเกี่ยวข้องกับTriggerที่มีอยู่ก่อน ต้องreviewActualTriggersจาก01ก่อนรัน05 ไม่ใช้CASCADE/disabletriggerเพื่อฝืนผ่าน
- การrestoreทั้งฐานแบบexact/รวมAuth/Storageต้องใช้externalBackupที่ตรวจคืนค่าแล้ว ไม่ใช้05แทนBackup

## ผลตรวจไฟล์

ตรวจด้วยPostgreSQL18 native parserในWASMและPL/pgSQL parserแบบ**parseเท่านั้น** ไม่Execute statement ไม่สร้างPostgresหรือเชื่อมSupabase ไม่เพิ่มparserdependencyในpackage.json ตรวจscopeว่ามี5ไฟล์, ไม่มีDROP TABLE/COLUMN/CASCADE/disableRLS, มีtransactionguardและRLSdenywrite

**ยังไม่มีผลExecution/Staging/ActualRLS/ConcurrencyบนPostgreSQLของร้าน** ต้องรัน01เองและนำActual result/Proposed13Tablesฉบับเต็มมาเทียบก่อนอนุมัติ02; ยังไม่แก้NodeSupabaseadapterหรือDeploy/Pushจากงานนี้

อ้างอิง: [PostgreSQL ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase Roles](https://supabase.com/docs/guides/database/postgres/roles)
