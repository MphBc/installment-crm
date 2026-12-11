# ลดพื้นที่ว่างในหน้ารายละเอียดลูกค้า โดยคงข้อมูลครบ

Written against: HEAD `fb66a86180b1c26f00cfae73fd37fda794950395` และ working tree วันที่ 2026-12-06 ห้าม reset การเปลี่ยนแปลงเดิมเพื่อกลับไป HEAD

สถานะ: Implement และตรวจสอบแล้วตามคำยืนยันผู้ใช้ รวมการตัดปุ่มชำระ/ดูรายละเอียดออกจากการ์ดและใช้ลิงก์เลขสัญญาแทน Source อยู่ใน customer-payments.js/ui-theme.css

## Design language

- Audited surface: `#customerDetail > #profileBlock` เมื่อเปิดรายละเอียดลูกค้า เช่นรหัส2509
- Design sources: คำขอ Modern Minimal/Compact เดิม, `docs/ui-design-system.md`, tokens ใน `ui-theme.css` และภาพหน้ารายละเอียดลูกค้าที่ผู้ใช้แนบพร้อมระบุว่าใช้พื้นที่มากเกินจำเป็น
- Documented decisions: Light/Soft Purple, body14/secondary12–13, เส้นบาง/ไม่มีเงาหนัก, ใช้ tokens กลางและคงข้อมูลการเงิน/ฟังก์ชันเดิม
- Governing owners and consumers: `showCustomerProfile`, `contractCardMarkup` ใน customer-payments.js; `.detail-customer-info`, `.contract-price-grid`, `.contract-totals` ใน index.html และ theme overrides ที่โหลดจริงจาก ui-theme.css
- Explicit exceptions: None documented สำหรับความกระชับของหน้าที่ตรวจนี้ อย่างไรก็ตาม contractCardMarkup ถูกใช้ร่วมกับ Contract Detail ซึ่งอยู่นอกขอบเขตการปรับครั้งนี้

## Findings ก่อนแก้ (แก้ไขแล้ว)

| # | Problem | Evidence | Proposed change | Scope | Confidence |
| --- | --- | --- | --- | --- | --- |
| 1 | ข้อมูลสั้นถูกแยกหลายแถวและหลาย grid ที่เติมไม่เต็ม ทำให้การ์ดสูงและมีพื้นที่ว่างมาก | ผู้ใช้ชี้ปัญหาจากภาพรหัส2509; showCustomerProfile สร้าง5fieldใน .detail-customer-info ที่มี3columns ส่วน contractCardMarkup แยกกลุ่ม2fieldไว้ใน .contract-price-grid ที่มี3columnsหลายครั้ง และมีกลุ่มยอดเงิน/Progress/วัน/Actions แยกด้วย margin แต่ละชุด; โครงสร้างนี้ตรงกับภาพที่ให้มา | จัดองค์ประกอบเฉพาะ Customer Detail เป็นแถวข้อมูลกระชับที่ใช้พื้นที่ครบ แทน grid หลายกลุ่มที่เติมไม่เต็ม | ข้อมูลลูกค้าและการ์ดสัญญาใน #profileBlock | สูง |

## Improve first

แก้การจัดกลุ่มข้อมูลและช่องว่างภายใน Customer Detail ก่อนลดตัวอักษรหรือเปลี่ยน Theme รากปัญหาคือการแยกแถว/กลุ่มที่ใช้พื้นที่ไม่เต็ม โดยเฉพาะการ์ดสัญญา

## Evidence chain

- Surface: เปิด `showCustomerProfile('2509')` → สร้าง `#profileBlock` → เรียก `contractCardMarkup` สำหรับรายการผ่อน
- Problem: ภาพผู้ใช้แสดงข้อมูลลูกค้าสองแถวซึ่งมีช่องว่างท้ายแถว และการ์ดสัญญาที่แยกชื่อสินค้า/ราคา/ยอดหลัก/ส่วนลดเป็นหลายชั้นกว้างเต็มหน้า
- Design evidence: ผู้ใช้ระบุโดยตรงว่าใช้พื้นที่เยอะโดยไม่จำเป็น และ Design System ปัจจุบันกำหนด Compact Layout/Consistent Spacing
- Owner: `customer-payments.js` ฟังก์ชัน showCustomerProfile/contractCardMarkup; `ui-theme.css` สำหรับ presentation เฉพาะหน้า
- Scope and affected surfaces: Customer Detail เท่านั้น ต้อง verify Contract Detail เพราะใช้ renderer ร่วม
- การวัดหลัง implement: Edge Headless viewport1440 ข้อมูลรหัส2509 เทียบ rendererเดิม/compact ในความกว้างเดียวกัน การ์ดสัญญา577.875→196.156px ข้อมูลลูกค้า215.656→132.828px ไม่ใช้ตัวเลขนี้เป็นเป้ารับประกันทุกข้อมูล ภาพต้นฉบับอยู่ในบทสนทนาผู้ใช้

## Design decision

เก็บข้อมูลทุก field ให้มองเห็นตามเดิม แต่รวมเป็นแถวที่กระชับ:

1. ข้อมูลลูกค้า: หัวข้อ/ปุ่มแก้ไขแถวเดียว ข้อมูล5ช่องวางแถวเดียวเมื่อกว้างพอ มือถือ2คอลัมน์ ไม่บังคับชื่อหรือเบอร์ให้แคบจนถูกตัด
2. สัญญา: รวมเลขสัญญา/ชื่อสินค้า/ความจุไว้ใน Header เดียวกับสถานะ
3. ยอดหลัก: ราคาขายจริง / รับชำระแล้ว / คงเหลือ / กำหนดถัดไป อยู่ grid เดียวบน Desktop มือถือ2คอลัมน์ เน้นยอดคงเหลือและยอดเงินจริง
4. ข้อมูลรอง: รายการราคา ราคาตั้งต้น ส่วนลด ยอดตัดรวม และวันเริ่ม อยู่แถวรองที่ wrap ได้ ไม่แยกเป็นการ์ดหรือ grid3คอลัมน์ที่มีเพียง2ค่า
5. Progress/ป้ายตัดยอดอยู่ด้านล่างด้วย gap เดิม ไม่มีปุ่มชำระหรือปุ่มดูรายละเอียดใน Customer Detail card ใช้เลขสัญญาเป็นลิงก์ไป Contract Detail ตามคำยืนยันเพิ่มเติมของผู้ใช้ คงปุ่มแก้ข้อมูลและสรุปที่หัวประวัติ

นี่เป็นการจัดตำแหน่งเท่านั้น ไม่เปลี่ยนสูตร Progress ในรายละเอียดเดิม ซึ่งใช้ยอดตัดรวมและมี label “ตัดยอดแล้ว” ไม่สลับไปใช้สูตรเงินจริงของ Customer List โดยอ้างว่าเป็นงาน Design

## Reuse

- `--space-2`, `--space-3`, `--space-4` สำหรับ gap/padding และ `--text-sm`, `--text-base`, `--text-section` จาก ui-theme.css
- `.card`, `.badge`, `.btn-payment`, `.detail-actions`, `.progress` และสี Success/Muted ปัจจุบัน
- getContractPaid/getContractBalance/getContractDiscount/getContractReduction/contractPayableBalance/displayDate/escapeHtml เดิม
- Exemplar: การจัด Header/meta และยอดใน Customer Summary ของ Quick Payment ใช้เป็นแนวทางความกระชับ แต่ไม่ใช้ state หรือ logic Popup มาแทนข้อมูลหน้ารายละเอียด
- ไม่สร้าง component framework หรือ calculation helper ใหม่

## Changes

1. `customer-payments.js` — showCustomerProfile
   - Change: เพิ่ม class เฉพาะการ์ดข้อมูลลูกค้า จัด5fieldsเป็นแถวเดียวเมื่อมีพื้นที่ และใช้ gap/padding tokens ที่กระชับ
   - Preserve: ข้อมูลชื่อ/รหัส/โทร/อายุ/สัญชาติครบ ปุ่ม openEditCustomer และเมนูจัดการเดิม
   - Verify: ชื่อ/เบอร์ยาวยัง wrap อ่านได้ ไม่มี field หาย และ desktop ไม่เหลือแถวที่มีช่องว่างจากการแบ่ง3คอลัมน์เดิม
2. `customer-payments.js` — contractCardMarkup และ call site ใน showCustomerProfile
   - Change: เพิ่ม compact presentation option เฉพาะ call site ของ Customer Detail เพื่อรวม Header, main metrics และ secondary metadata ตาม decision ข้างต้น
   - Preserve: เส้นทาง showContractDetails ที่เรียก contractCardMarkup(c,false) ต้องใช้ presentation เดิม ไม่เปลี่ยนข้อมูล snapshot/Progress/ยอด/วัน/handlers
   - Verify: ราคาตั้งต้น/ราคาขาย/ส่วนลด/ยอดตัดรวมยังเป็นคนละค่าแม้บังเอิญเท่ากัน ไม่ลบหรือรวมความหมายข้อมูล
3. `ui-theme.css`
   - Change: ใช้ selectors ภายใต้ #profileBlock และ compact modifier เท่านั้น padding `--space-4`, gap `--space-2`/`--space-3` ตามกลุ่มข้อมูล; Desktop5ช่องสำหรับข้อมูลลูกค้า และ4ช่องสำหรับยอดหลัก เมื่อแคบลงยุบตามพื้นที่จริง
   - Preserve: body14, labels12–13, ตัวเลขสำคัญขนาดเดิม, สี/Radius/Button/Footer/Sidebar/Popup เดิม
   - Verify: ไม่สร้าง horizontal page overflow ที่1440/1280/768/390 และไม่ทำให้ Contract Detail เปลี่ยนรูปแบบตามโดยไม่ตั้งใจ

## Scope

- Inherit: Customer Detail รวมลูกค้าที่มีสัญญาเดียว/legacyหลายสัญญา/ปิดยอดแล้ว/ยังไม่มีสัญญา
- Verify: Contract Detail ที่ใช้ renderer ร่วม ปุ่มแก้ไข/ลิงก์สัญญาใน Customer Detail และ Wallet/Quick Payment จากหน้ารายชื่อลูกค้า
- Exclude: Customer List, Payment Popup, Payment Gap, Interest, Ledger, Smart Quick Amount, Transaction Summary PNG, Sidebar, History Table6คอลัมน์และตัวเลือกสัญญาที่เพิ่งปรับ

## Validation

- Product: เปิดรายละเอียด ดูข้อมูลครบ กดแก้ลูกค้า/ลิงก์สัญญาได้ ประวัติและสัญญาที่เลือกไม่ถูก reset เพิ่ม การชำระยังทำจาก Wallet/Quick Payment เดิม
- Interface: ตรวจ Desktop/Tablet/Mobile, Sidebarทั้งย่อและขยาย, ข้อมูลสั้น/ชื่อยาว/จำนวนเงินยาว/ส่วนลด0และมีส่วนลด/ปิดยอด/หลายสัญญา เทียบภาพก่อนหลังว่าช่องว่างจากแถวที่เติมไม่เต็มลดลงโดยไม่ลดความอ่านง่าย
- System: ใช้ tokens/renderer/helpers เดิม เปลี่ยนเฉพาะ presentation ไม่มี dependency หรือ CSS global ใหม่ที่รั่วไปหน้าอื่น
- Repository: `node --check customer-payments.js`, `node --test tests/transactions.test.js`, `git diff --check` → ผ่าน รายงานแยกผล Node กับการตรวจ browser จริง

## Stop conditions

- หยุดขยายขอบเขตถ้าต้องเปลี่ยนสูตรเงิน/Progress/วันหรือซ่อนข้อมูลที่ผู้ใช้ต้องใช้ ให้แยกเป็นงานใหม่
- ถ้า compact option กระทบ Contract Detail ให้แยก presentation branch ก่อน ไม่แก้ทุก consumer เพื่อให้ test ผ่าน

## Design documentation

อัปเดต docs/requirements.md, docs/architecture.md, docs/ui-design-system.md และ docs/changes.md แล้ว Node65 tests ผ่าน พร้อม syntax/diff whitespace; Edge Headless1440/1280/768/390 ผ่านข้อมูลครบ/financial parity/Progressเดิม/link/edit/history/หลายสัญญา/ปิดยอด/empty/ข้อความยาว/PNG/Quick Payment ไม่พบ overflow/runtime exception ตรวจภาพจริง Desktop/Mobile แล้ว
