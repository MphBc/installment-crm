# Supabase Schema Review — Context DDL supplied by user

DDLที่ส่งมาระบุชัดว่าเป็นcontextและไม่ควรนำไปรัน งานนี้ไม่ได้Execute CREATE/ALTER/DROPหรือเปลี่ยนRLS/ข้อมูลใดๆ Schemaมี11ตารางตามชื่อเดิม แต่ต่างจากCSVและBackendที่ใช้งานจริงดังนี้

| สิ่งที่พบในDDL | ผลต่อระบบ | สิ่งที่ต้องตรวจ/ออกแบบก่อนเปิดCRUD |
|---|---|---|
| profiles.id default gen_random_uuid ไม่มีFKไปauth.users | ไม่รับรองว่าProfileเป็นบัญชีSupabaseAuthเดียวกัน | ใช้AuthUser UUIDที่verifyแล้วและFK auth.usersหลังตรวจ orphan records; ห้ามใส่Profile UUIDสุ่มแทนผู้ดำเนินการ |
| FKเช่นcontract_id/customer_id/product_id/method_id/created_by/related_transaction_id default gen_random_uuid | ไม่ได้สร้างrecordปลายทางให้อัตโนมัติ อาจทำให้insertผิดFKหรือAuditผิดคน | ต้องส่งFKจริงจากContext/Actor ไม่ใช้สุ่ม; optional related/methodควรNULLเมื่อไม่มีอ้างอิง ต้องreviewก่อนเปลี่ยนDefault |
| customer_code/sku/contract_no/idempotency_keyไม่มีUNIQUEในDDLที่ส่ง | รหัสซ้ำ/Retryซ้ำอาจเกิดขึ้น | ตรวจactualIndexesจากSQLcatalogและข้อมูลซ้ำก่อนเพิ่มconstraint; idempotencyยังต้องactor+request hash+response ไม่ใช่UUIDสุ่มต่อrow |
| transactions.interest_basis/rate/daysเป็นtext | ต่างจากDictionary numeric/integer และใช้คำนวณโดยตรงไม่ได้อย่างปลอดภัย | Validate/แปลงข้อมูลเดิมโดยไม่เดาสูตรหรือทิ้งค่า ก่อนเลือกnumeric/integer และเก็บapproval/calculation snapshotsครบ |
| จำนวนเงินnumericไม่มีprecision/scale, enum/checksไม่แสดง | ไม่รับรองทศนิยม2ตำแหน่ง/Type/Status/Allocation | รักษาmoneyCentsและtransactionPrincipalเดิม ใช้DB constraints/RPCที่ตรวจรวมcash/principal/interest/discount/waiverอย่างatomic |
| productsมีราคาเดียว ไม่มีprices[]/รายละเอียดต้นทุน/รูป | ไม่พอกับPriceTierและรูปสินค้าปัจจุบัน | เลือกmetadata JSONBหรือnormalized schemaที่รักษาSnapshotและinactive prices โดยแจ้งเหตุผลก่อนเพิ่มField/Table |
| contractsไม่มีproduct/price snapshot names, cost breakdown, calendar anchor/baseline, interest policy/history/legal terms | การอ่านกลับจะเปลี่ยนสถานะ/การคำนวณ/เอกสารย้อนหลัง | ต้องมีMappingและที่เก็บMetadataที่lossless ไม่deriveจากMasterล่าสุด |
| transactionsไม่มีreceipt/entry mode/fee approval snapshots/revision/void metadataและtyped noncash anchorsเดิม | เปลี่ยนFinancial LedgerและAuditโดยไม่ตั้งใจ | ออกแบบrelation/metadata+atomic write/replayร่วมกับCoreเดิมก่อนย้าย |
| payment_gap_overridesไม่มีsource_transaction_id/gap_reference/แยกdays-periods/updated_by | Overrideไม่สัมพันธ์กับช่วงเดิมเมื่อย้อนหลัง | ต้องรักษาคีย์อ้างอิงและReview/Restore/actorก่อนสร้างCRUD |
| audit_logs actor/entity defaultsสุ่มและไม่มีimmutable triggersในข้อความ | ไม่รับรองAppend-onlyหรือActorจริง | Backend/DBต้องสร้างAuditในtransactionเดียวกับเงินและห้ามผู้ใช้แก้/ลบActor/ประวัติเอง |
| บทบาทprofileเป็นtext ไม่มีCHECK/role mapแสดง | admin/staffไม่เท่ากับadmin/manager/cashier/viewerเดิม | ยืนยันRole mapping ไม่เพิ่มสิทธิ์staffโดยอัตโนมัติ ไม่ให้ผู้ใช้แก้role/is_activeตนเอง |
| RLS/POLICY/GRANT/TRIGGER ไม่อยู่ในContextDDL | สรุปไม่ได้ว่าเปิดRLSหรือถูกต้อง | ส่งผล scripts/inspect-supabase-schema.sql เพื่อreview actualCatalog และทดสอบanon/ผู้ใช้2บทบาท/disabled/หมดอายุ |

ยังไม่มีการสร้างTable/Fieldใหม่และไม่มีMigration การเพิ่มMetadata/Constraints/Atomic RPCและSupabaseAuth adapterต้องมีขอบเขตที่ชัดเจนจากผลCatalog/ข้อมูลจริงก่อน เพื่อรักษาสูตรการเงินทั้งหมด ไม่แก้ตัวเลขเก่าหรือปิดRLSเพื่อให้เข้าได้
