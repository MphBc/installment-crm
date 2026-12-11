# การตรวจระบบดอกเบี้ย

ผลล่าสุดหลัง Editable Overdue Card วันที่ 2026-12-07: Node 105 ข้อผ่าน รวม interest-card 4 และ interest-server 12 ข้อ Browser เดิมเปลี่ยนจาก Policy Settings เป็นการแก้ใน Card ครอบคลุม Manual/Reset/Cancel/0/Date Reset/Unapproved/Reopen ดู [การตรวจและข้อจำกัดปัจจุบัน](editable-interest.md) รายการผลด้านล่างของ Settings เป็นหลักฐานรุ่นก่อนหน้า

ผลตรวจรอบสุดท้าย 2026-12-06: ชุด transactions/interest-core/interest-server ผ่าน 86 ข้อ และ regression ของ Document Generator ที่พักไว้ผ่านอีก 6 ข้อ รวม 92 ข้อ; Browser smoke ผ่านทุกขนาดด้านล่าง พร้อมตรวจ JavaScript syntax และ diff whitespace แล้ว

หลังปรับ Lean Settings เพิ่ม integration อีก 3 ข้อ รวม 95 ข้อผ่าน: ป้องกันค่าซ้ำ/แก้และลบรายการไม่ถูกอ้างอิง/สิทธิ์และการล็อก Reference/อัปเกรด v1 และ restart เพิ่ม Browser flow สวิตช์, dirty state, no-op, ประวัติสี่คอลัมน์, แก้ ID เดิม และลบหลังยืนยัน ดู [รายละเอียด](interest-settings.md)

คำสั่ง Unit/Integration/Financial Reconciliation:

```powershell
node --test tests/transactions.test.js tests/interest-core.test.js tests/interest-server.test.js
```

Browser smoke: `node tests/interest-browser.cjs` ใช้ Node + Edge Headless + SQLite ชั่วคราวแยกจากข้อมูลร้าน Credentials และ Policy ที่อยู่ใน tests เป็นข้อมูลทดสอบ ไม่ใช่บัญชีหรืออัตราเริ่มต้นสำหรับใช้งานจริง

| ข้อ | กรณี | หลักฐานที่รัน |
| --- | --- | --- |
| 1 | ตรงกำหนด ไม่มีดอกเบี้ย | interest-core: on-time และ transactions regression |
| 2 | ขาดส่งหนึ่งวัน | interest-core: one-day |
| 3 | ขาดส่งห้าวัน | interest-core: five-day และ browser quote |
| 4 | ขาดส่งหลายช่วง | interest-core: multiple verified periods และ Payment Gap regression |
| 5 | กลับมาจ่าย | Gap regression, browser รับเงินต้นจริงและสรุป |
| 6 | เงินต้นบวกดอกเบี้ย | Server API และ Browser 200 + 12.50 = 212.50 |
| 7 | ดอกเบี้ยบางส่วน/ดอกเบี้ยอย่างเดียว | Server API partial interest / interest-only |
| 8 | ยกเว้นทั้งหมด | Server API payoff มีดอกเบี้ยค้าง แล้วยกเว้นยอดค้างทั้งหมด |
| 9 | ยกเว้นบางส่วน | Server API partial waiver |
| 10 | ย้อนหลัง | Server API / transaction regression |
| 11 | แก้ไข | Server API review-token/Revision/Adjustment และ legacy note edit |
| 12 | ลบ | Server API tombstone, Audit, ไม่ใช้ ID ที่ลบซ้ำ |
| 13 | เปลี่ยนอัตรา | interest-core effective versions, Server central snapshot, Browser Settings |
| 14 | ปิดยอด | Server API ยัง Active เมื่อมีดอกเบี้ยค้าง และปิดหลังรับ/ยกเว้นครบ |
| 15 | หลายสัญญา | Core contract isolation, Server policy snapshot และ Browser เปิดสัญญาเพิ่มให้ลูกค้าเดิม |
| 16 | รายวัน/สัปดาห์/เดือน | Payment Gap/calendar regression กับ shared core |
| 17 | ข้ามเดือน/ปี | Calendar regression, fixed/actual month และ weekly ข้ามปี |
| 18 | Leap Year | Core yearly 366 / February 29 และ calendar regression |
| 19 | ไม่คิดซ้ำ/ไม่ทบต้น | Core multiple periods / settled amounts / effective segments |
| 20 | ไม่บันทึกซ้ำ | Server Idempotency และ concurrent overpayment; Browser กดบันทึกสองครั้งได้รายการเดียว |
| 21 | Reload/Restart | Browser cookie+reload ยอดเดิม, SQLite reopen, Backup/Restore integrity |
| 22 | Policy/ฐานไม่ครบ | Core/API ปฏิเสธ Active ไม่ครบ/remaining-principal basis/ไม่มีตารางงวด |
| 23 | ผู้ไม่มีสิทธิ์ | API cashier เปลี่ยน Policy/ยกเว้น/Backup ไม่ได้; ปิดบัญชีแล้ว Session ใช้ต่อไม่ได้ |
| 24 | ยอดตรงกัน | Browser receipt/PNG/Milestone/Reports และ API integer-cents reconciliation |
| 25 | ไม่แก้เงินรับเดิมเอง | API ผลต่าง 409 ก่อน Commit, ยืนยัน snapshot ด้วย token, revision before/after, actual interest/time เดิมรักษาได้ |

Edge Headless ตรวจ 1366×768, 1920×1080, 768×1024 และ 390×844: Footer อยู่ใน viewport, ไม่ล้นแนวนอน, current amount/interest/total ถูกต้อง และไม่มี Runtime exception/console error ใน flow ที่ทดสอบ

ทดสอบจริงผ่าน API/SQLite และ browser ไม่ใช่แค่ DOM stubs ส่วน transactions.test.js ยังคงเป็น Node VM + DOM stubs ดังเดิม ชุดทดสอบ Document Generator แยกต่างหากใช้สำหรับ regression ของงานที่พักไว้ ไม่ถือว่างานเอกสารเสร็จ

ไม่ได้ทดสอบ Production infrastructure, อุปกรณ์จริงทุกชนิด, bank integration, load test/penetration test หรือการคัดลอกภาพข้ามแอปจริงในงานนี้ Unit regression ของ Clipboard/Download เดิมยังรันผ่าน ไม่ใช้ผลทดสอบเป็นการอนุมัติอัตราหรือกฎหมาย
