# Unified Transaction Display (2026-12-09)

เพิ่มเติมภายหลังในวันเดียวกัน: overdue มีปุ่มแก้/ลบและ persistent override แล้ว (แทนข้อกำหนด read-only ของรุ่นด้านล่าง) schema 3 และกฎใหม่อยู่ใน [Overdue Overrides](overdue-overrides.md) สูตรการเงินยังใช้ raw Payment Gap เดิม

ไฟล์ในงานนี้: index.html, ui-theme.css, customer-payments.js, transaction-summary.js, interest-booking-core.js; เพิ่ม transaction-display-core.js และ transaction-management.js; Backend แก้ server/app.js, server/finance.js และเพิ่ม server/transaction-management.js; ทดสอบ tests/transactions.test.js, tests/interest-server.test.js, tests/interest-browser.cjs และเพิ่ม tests/transaction-display.test.cjs; เอกสาร docs/requirements.md, docs/architecture.md, docs/changes.md และไฟล์นี้

`buildTransactionDisplayRows(contractId)` ใน transaction-summary.js เรียก TransactionDisplayCore.build ใน transaction-display-core.js ด้วย ledger เต็มของสัญญา ผลเดียวกันใช้กับ History และ PNG ไม่ใช้ snapshot ยอดที่อาจเก่าหลังแก้ไขย้อนหลัง

DTO มี id, transactionId, contractId, groupId, rowType, dateTime, displayLabel, displayAmount, balanceBefore/After, remainingPrincipal/Interest, paymentMethod, note, editable/deletable และ source transaction/record

- ASC ตามวัน เวลา ID แบบ numeric และ overdue → interest → financial row เมื่อเวลาเดียวกัน
- overdue มาจาก payment_gap ไม่ใช่ธุรกรรม ไม่มีจำนวนเงิน/ปุ่ม ช่องทาง `-` รายสัปดาห์/เดือนแสดงงวดเมื่อมีข้อมูล
- interest มาจาก interest_records ที่ยืนยันจริง แสดงค่าติดลบและเพิ่มหนี้ ช่องทาง `-` ไม่ใช้ค่าประมาณการเป็นรายรับ
- payment แสดง gross cash รายละเอียดตัดเงินต้น/ดอกเบี้ยอยู่ในหน้ารายละเอียดแถว
- discount/promotion แสดงหมายเหตุแทนวันที่ ใช้ discount_kind metadata แต่เก็บวันเวลาจริงเพื่อเรียง ยอดลดเฉพาะเงินต้น
- interest_waiver ลดดอกเบี้ย ไม่ใช่รายรับและไม่ลดเงินต้น
- History มี 5 คอลัมน์และแสดงครบ PNG คง Header/4 คอลัมน์ เลือกกลุ่มล่าสุดทั้งกลุ่มไม่เกิน MAX_SUMMARY_ROWS=15 หลังคำนวณหนี้เต็ม ถ้ากลุ่มเดียวใหญ่กว่าเพดานจะไม่แสดงเพียงบางส่วน
- คลิกแถวหรือ Enter/Space ดูรายละเอียด ปุ่มจัดการไม่เปิดรายละเอียดซ้ำ แถวขาดส่งไม่มีการจัดการ

## Edit / Delete

transaction-management.js ใช้ Edit Payment Modal และ Delete Confirmation เดิม ดอกเบี้ยใช้ฟอร์มแยกวันเวลา/วันขาดส่ง/อัตรา/ฐาน/ยอด/หมายเหตุ/เหตุผล คำนวณเสนอใหม่ด้วย InterestCore.estimate และคงยอดที่กรอกเอง

ทุกการจัดการผ่าน UI ส่ง expected_revision/เหตุผล Backend จำลองผลใน atomic transaction แล้วตอบ EFFECTS_REVIEW_REQUIRED พร้อมหนี้ก่อน/หลังและ allocation ของ cash ที่เปลี่ยน ผู้ใช้ยืนยันอีกครั้งด้วย token ผูกกับ revision/input/ledger ก่อนบันทึก ข้อมูลหรือเหตุผลเปลี่ยนต้องตรวจผลใหม่

- Receipt PATCH ใช้ preserve_interest_records รักษา identity/ยอด/วันที่ของ fee ตรึงวันเวลาจาก receipt เดิมหาก fee ยังไม่มีวันที่แยก
- Child fee PATCH/DELETE ใช้ `/api/transactions/:sourceId/interest/:recordId` PATCH ยอดบวกต้องมีสิทธิ์ admin/policy ตรวจ gap/ฐาน/สูตร/policy เดิม การแก้ 0 ยกเลิก fee ไม่ลบ cash
- server/transaction-management.js จัดสรร gross cash เดิมใหม่ตามลำดับที่อนุมัติ หากเงินเกินหนี้ ส่วนลดเกินต้น waiver เกินดอกเบี้ย หรือเงื่อนไขไม่ผ่าน ให้ rollback ไม่ลบรายการเกี่ยวข้องให้เอง
- ลบ cash ที่มี fee คง record ID เดิมเป็น interest_anchor แบบ noncash (interest_adjustment, amount=0) พร้อม voided_payment snapshot ไม่สร้าง receipt ใหม่ Anchor ไม่แสดงเป็นแถว แต่ fee ที่ยังมีผลยังจัดการได้
- ยกเลิก fee เก็บ voided_interest_records พร้อม actor/time/reason การลบชนิดอื่นใช้ tombstone เดิม เก็บ revisions/audit ก่อนหลังรวม cash ที่เปลี่ยน allocation
- บัญชีเก่าที่ไม่ใช้ recorded mode ไม่ถูกย้ายหรือสร้าง fee ย้อนหลัง Receipt editor คงดอกเบี้ยรับจริงเดิม ใช้ validation เดิม กรณีไม่ปลอดภัยปฏิเสธ

## ข้อมูลและการรีเฟรช

SQLite schema คง version 2 ไม่ migrate เงินเก่า ใช้ JSON metadata เดิม เพิ่ม child timestamp, discount_kind และ void snapshots เฉพาะเมื่อจัดการจริง การ render ไม่เขียนข้อมูล

หลังบันทึก hydrate state และ cache invalidation เดิมรีเฟรช financials/gap/Quick Amount/หน้าที่เกี่ยวข้อง ภาพที่เปิดถูกยกเลิก generation/คืน Object URL แล้วสร้างใหม่จากข้อมูลล่าสุด Preview/Download/Copy ใช้ Blob ชุดเดียวกัน

สูตรยอดสุทธิ/เปอร์เซ็นต์/หนี้/Payment Gap/ดอกเบี้ยคง helper เดิม fee ไม่ใช่รายรับ การ reallocate เปลี่ยนเฉพาะเงินต้น/ดอกเบี้ยภายใต้ gross cash เดิมตามผลที่ผู้ใช้ยืนยัน

Unit/VM tests ตรวจ DTO/ASC/ties/group limit/full ledger/ทุกชนิด/ไม่แก้ source API tests ใช้ SQLite ชั่วคราวตรวจ independent management/review rollback/stale/roles/วงเงิน/anchor/audit Browser ใช้ Edge headless ฐานข้อมูลชั่วคราว ตรวจ keyboard/CRUD/Responsive/PNG download/native Clipboard ไม่ทดสอบ mutation บนข้อมูลร้าน
