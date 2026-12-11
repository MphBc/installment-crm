# Customer List แบบ Minimal & Compact

Written against: `fb66a86180b1c26f00cfae73fd37fda794950395` และ working tree ณ 2026-12-05 (Asia/Bangkok)

สถานะ: แก้ Source Code และตรวจสอบแล้วตามคำขอ Compact Table ล่าสุด แผนนี้อธิบาย implementation ปัจจุบันแทนแบบตารางก่อนหน้า

## Design language

- Audited surface: `#customers` ใน `index.html` และ runtime `renderCustomerRows` ใน `customer-payments.js`
- Design sources: คำขอผู้ใช้ให้เหลือ 7 คอลัมน์ ลดข้อมูลซ้ำ คงกำหนดจริง/รอบคาดการณ์ รวมยอดเงิน และรักษา Quick Payment/Summary
- Documented decisions: ใช้ Theme/tokens/table/badges/Wallet/Eye/Edit เดิม เงินจริงแยกส่วนลด ข้อมูลเฉพาะ session ไม่เปลี่ยนการสร้างสัญญาหรือกฎกำหนดส่ง
- Governing owners and consumers: index.html เป็นเจ้าของ header/filter/table/CSS; customerFollowUpRows/customerInstallmentTotals/renderCustomerRows อ่าน contracts/transactions และ refresh ผ่านเส้นทาง save/edit/delete เดิม
- Explicit exceptions: None documented

## Evidence chain

- Surface: ตารางใน #customers ถูกสร้างใหม่จาก customer-payments.js หลัง bootstrap และทุกครั้งที่ค้นหา/กรอง/ยอดเปลี่ยน
- Problem: ผู้ใช้ระบุให้ลดคอลัมน์ชำระล่าสุด เลขสัญญาและคำอธิบายซ้ำ รวมเงินเป็นช่องเดียวเพื่อติดตามยอดผ่อน
- Design evidence: customerStatusFilter/customerDueFilter เดิม, .customer-actions, .badge, .progress และ money helpers
- Owner: index.html, customer-payments.js, tests/transactions.test.js
- Scope and affected surfaces: เฉพาะ Customer List; รายละเอียด/ประวัติยังมีข้อมูลธุรกรรมและเลขสัญญา ไม่แก้ Canvas/Summary หรือ business logic การบันทึก
- Uncertainty: ตรวจแบบ headless ไม่ใช่อุปกรณ์จริง; native Tooltip มีพฤติกรรมตามเบราว์เซอร์

## Design decision

ส่วนหัวมี “ลูกค้า” กับเพิ่มลูกค้า ไม่มี subtitle ค้นหา real-time โดยไม่ต้องกดปุ่ม ตัวกรองกำหนดและสถานะคงเดิม แสดง “พบ X ราย”

| ลูกค้า | สินค้า | กำหนดชำระ | รอบถัดไป | ยอดผ่อน | สถานะ | จัดการ |
| --- | --- | --- | --- | --- | --- | --- |
| สมชาย / #2501 | iPhone | 18/10/2026 / เกิน 48 วัน / ขั้นต่ำ ฿200 | 25/10/2026 | ชำระแล้ว ฿17,400 / คงเหลือ ฿32,500 / Progress | กำลังผ่อน | Wallet / Eye / Edit |

ตัวอย่างเป็นข้อมูลอธิบาย UI โดยจำนวนวันต้องคำนวณตามวันไทยจริงขณะใช้งาน ไม่ hardcode

- กำหนดชำระจาก installmentState adapter ของ Payment Gap (sync เป็น next_due_date): ช่วงขาดส่งใช้ firstMissedDueDate เมื่อกลับมาจ่ายใช้รอบ calendar ถัดไป วันเป็นสีแดงพร้อม “ขาดส่ง X วัน” และสถานะ “เกินกำหนด” เฉพาะ gap ปัจจุบัน ไม่สะสมขั้นต่ำย้อนหลัง คงขั้นต่ำแบบสั้นทั้ง Desktop/Mobile
- รอบถัดไปเป็นหนึ่งรอบคาดการณ์จากกำหนดจริงผ่าน computeNextDueDate ไม่เขียนกลับสัญญา อาจยังอยู่ในอดีตเมื่อค้างหลายรอบ คำอธิบายอยู่ใน Info Icon ที่หัวเท่านั้น
- ยอดผ่อนอ้างอิงเฉพาะสัญญาเดียวกับสินค้าในแถว: ชำระแล้ว = payment เท่านั้น, ส่วนลด = discount แยกใน Tooltip, คงเหลือ = balance ของสัญญานั้นตาม helper เดิม
- Progress และเปอร์เซ็นต์ = เงินจริง / ราคาขายตามสัญญาที่แสดง × 100 จำกัด 0–100 ไม่รวมส่วนลด; ไม่มีสัญญาหรือราคาศูนย์ใช้ 0.0% สถานะปิดยอดด้วยส่วนลดจึงถูกต้องแม้เงินจริงไม่ถึง 100%
- Label เงินชิดซ้าย ตัวเลขชิดขวา เงินจริงสีเขียว น้ำหนักปกติ/กลาง คงเหลือสีเข้มตัวหนา แถบ progress สูง 4 px พร้อมเปอร์เซ็นต์ทศนิยม 1 ตำแหน่งทางขวาในบรรทัดเดียว; Tooltip อธิบายส่วนลดเมื่อมี
- ถ้าหลายสัญญาเก่า ชื่อสินค้าแสดงสัญญาที่เลือกตาม filter พร้อมจำนวนสัญญาเพิ่ม วัน/ขั้นต่ำ/ยอดผ่อน/เปอร์เซ็นต์/Wallet อ้างสัญญาเดียวกัน Tooltip ระบุสัญญาที่แสดง ส่วนสถานะและการกรองระดับลูกค้ายังใช้ยอดลูกค้ารวมเดิม
- ไม่มีคอลัมน์ชำระล่าสุด เลขสัญญาใต้สินค้า หรือคำอธิบาย forecast ซ้ำ แต่ข้อมูลทั้งหมดอยู่ในรายละเอียดและประวัติเหมือนเดิม
- สัญญาปิดไม่มี forecast Wallet disabled เมื่อไม่มีเงินต้น/ดอกเบี้ยที่เปิดให้ชำระ เงินจริงส่วนเงินต้น/ส่วนลด/ดอกเบี้ยยังแยกกัน เปอร์เซ็นต์ไม่นับดอกเบี้ยหรือส่วนลด
- ระบบผิดนัดรุ่นใหม่ใช้ปฏิทินคงที่ ปกติหนึ่ง payment นับส่งหนึ่งครั้งตามคำยืนยันผู้ใช้ เจ้าหน้าที่แก้จำนวนงวดพร้อมเหตุผลได้ งวดเก่าที่เหลือไม่ถูกรีเซ็ตตามวันรับเงิน ส่วนสัญญาเดิมมี anchor/baseline รักษากำหนดค้างที่ทราบ

ตัวกรองคงค่าเริ่มต้นถึงกำหนดแล้ว (วันนี้+รายการค้าง) และตัวเลือกวันนี้/เกินกำหนด/ยังไม่ถึงกำหนด/ทั้งหมด ร่วมกับ search/status แบบ AND เลือก closed เปลี่ยนกำหนดเป็นทั้งหมด ปุ่มดูทั้งหมดใน empty state ล้างเฉพาะวัน/สถานะโดยไม่ล้างคำค้น

## Reuse

- Theme: --text/--muted/--line/--accent/--green/--red, .card/.badge/.progress/.customer-actions
- Money: moneyCents/getContractPaid/getContractDiscount/getContractBalance/money
- Dates: todayBangkok/displayDate/computeNextDueDate/customerDueDate/matchesCustomerDue
- Interactions: Wallet/Eye/Edit event delegation, openPaymentForm, savePayment, generation/URLs ของ Summary และ finishQuickPayment เดิม
- ไม่มี dependency หรือ data-model field ใหม่ ไม่แก้ยอดใน renderer

## Changes

1. index.html
   - Header/filter/count กระชับ; header/placeholder ตรง 7 คอลัมน์
   - Info Icon มี title/aria-label อธิบาย forecast
   - Scoped CSS: padding ตาราง 9 × 10 px, ตัวอักษรหลัก 14 px รอง 13 px, min-width 970 px, จัดสัดส่วนคอลัมน์และปุ่ม 36 px เดิม
   - Viewport แคบเลื่อนเฉพาะตาราง ไม่สร้าง card อีกชุดและไม่ซ่อนขั้นต่ำ
2. customer-payments.js
   - customerInstallmentTotals รวมผ่านหน่วยสตางค์ภายในขอบเขตที่รับ โดย renderer ส่งเฉพาะสัญญาที่แสดง และ progress ใช้เงินจริง/ราคาสัญญา
   - customerFollowUpRows รักษาการเลือกสัญญา/กรองเดิมและส่ง totals ไม่คำนวณรับล่าสุดที่ไม่แสดงแล้ว
   - renderCustomerRows แสดง count/วันค้าง/ข้อมูลย่อ/ยอดเงิน/Tooltip/Progress พร้อมเปอร์เซ็นต์ toFixed(1); empty colspan 7 และ refresh หลัง save/edit/delete เหมือนเดิม
   - refresh หลัง save/edit/delete ยังใช้ renderer เดิม ไม่แตะกฎเงินหรือกำหนดจริง
3. tests/transactions.test.js
   - ปรับ assertions ของแถวจาก 8 เป็น 7 คอลัมน์
   - ตรวจหลายสัญญาที่แสดงคนละแถวตาม filter, payment ไม่รวม discount, ราคาเป็นศูนย์/ไม่มีเงินรับ, วันค้าง/ปิดยอด/แก้/ลบ และข้อมูลประวัติยังอยู่

## Scope

- Inherit: Customer List และ refresh ตามเส้นทางรับชำระ/ส่วนลด/แก้/ลบเดิม
- Verify: ข้อมูลหลายสัญญาเก่า สัญญาปิด ไม่มีกำหนด ไม่มีสัญญา ส่วนลด ทศนิยม ย้อนหลัง ชื่อยาว คีย์บอร์ด และการคงคำค้น/filter
- Exclude: หลายสัญญาใหม่ต่อรหัส ตารางงวด ยอดค้างรายงวด บังคับขั้นต่ำ เอกสาร Canvas Dashboard/รายงานตัวอย่าง reminder และ persistence

## Validation

- node --check customer-payments.js ผ่าน
- node --test tests/transactions.test.js ผ่าน 40 tests รวม engine ผิดนัด/ดอกเบี้ยรุ่นใหม่; รายละเอียดผลตรวจล่าสุดอยู่ใน docs/changes.md
- Edge headless: header/rows 7 คอลัมน์ count ใหม่ real-time search ไม่มี subtitle/ปุ่มค้นหา/ข้อมูลที่นำออก วันค้างแดง/จำนวนวัน Info/ส่วนลด Tooltip ยอดหลายสัญญา และ Progress ถูกต้อง
- Wallet เลือกสัญญาที่แสดง รับชำระแล้วเงินอัปเดตทันที Summary PNG ยังสร้างได้ คืน focus ช่องค้นหา Eye แสดงเลขสัญญา/ประวัติ Edit เปิดฟอร์มเดิม
- ตรวจภาพและ layout ที่ 390/768/1440 px: ไม่มี page horizontal overflow จอแคบเลื่อนตารางได้ label ซ้าย/เงินขวา ขั้นต่ำแสดงครบ; row ตัวอย่างประมาณ 73 px Desktop และ 79 px จอแคบ
- git diff --check ผ่าน

## Stop conditions

- ไม่เปลี่ยนกำหนดคาดการณ์เป็นวันบันทึกจริงหรือคิดหนี้รายงวดโดยอ้างการปรับ UI
- ไม่เปลี่ยนสัญญา snapshot/payment/discount หรือเพิ่มหลายสัญญาใหม่ต่อรหัส
- หากต้องเปลี่ยนรายละเอียด/Summary/ข้อมูลถาวร ให้แยกขอบเขตจากงานตารางนี้

## Design documentation

อัปเดต docs/requirements.md, docs/architecture.md และ docs/changes.md ให้ตรงพฤติกรรมปัจจุบันและผลตรวจจริงแล้ว
