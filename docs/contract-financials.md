# Contract Financial Summary และกำไรรายเครื่อง

ปรับปรุง 2026-12-08 ตามไฟล์ Refactor Contract Financial Summary & Profit Analysis ผู้ใช้ยืนยันให้ **ยอดส่งสะสมเป็นเงินจริงรวมดอกเบี้ยที่รับแล้ว**: 18,143 − 1,150 + 1,707 = 18,700

## สูตรกลางและแหล่งข้อมูล

`contract-financial-core.js` ใช้ได้ทั้ง browser/Node เรียก `ContractFinancialCore.calculate(contract, ledger, interestAccount)` หรือ `aggregate(contracts, transactions, interestFor)` Frontend เรียกผ่าน `calculateContractFinancials(contractId)` ใน customer-payments.js Backend รายงานเรียก Core เดียวกัน ไม่คัดลอกสูตรกำไร/เปอร์เซ็นต์ไปแต่ละหน้า

- ราคาผ่อนและต้นทุนมาจาก snapshot สัญญา ไม่อ่าน master เพื่อเปลี่ยนยอดเก่า
- Total Payment / Actual Cash Received คือ sum(payment.amount) รวมเฉพาะเงินจริงทั้งหมด เงินต้นรับจริงคำนวณด้วย InterestCore.principalCents ส่วนลดและยกเว้นไม่ใช่เงินสด
- ดอกเบี้ยที่บันทึกจริงมาจาก interest_records ที่ผ่าน Backend เดิม นับ charge ID และ transaction ID ครั้งเดียว ดอกเบี้ยในสูตรใช้ยอดหลังยกเว้นและรักษาดอกเบี้ยรับจริงเก่าที่ไม่มี charge metadata: max(ดอกเบี้ยรับจริง, ดอกเบี้ยที่บันทึก − ยกเว้น) ไม่ดึงค่าประมาณการใน Card/preview มารวม
- Net Amount = Total Payment − Total Discount + Total Interest ตามคำยืนยันของร้าน เป็นตัวชี้วัดเฉพาะที่แยกจาก cash/principal/debt ดอกเบี้ยที่รับแล้วเป็นส่วนหนึ่งของ Total Payment ตามคำยืนยัน ไม่เอา net ไปใช้บันทึกรับเงินหรือหักหนี้
- Net Progress = Net Amount ÷ ราคาผ่อน × 100 แสดง1ตำแหน่ง เก็บค่าจริงแม้ติดลบ/เกิน100 กำหนดเฉพาะความกว้าง Bar และ aria-valuenow ให้อยู่0–100 ส่วน text/aria-valuetext แสดงค่าจริง ป้องกันราคาผ่อน0/ไม่ถูกต้อง
- เงินต้นคงเหลือ = ราคาผ่อน − เงินต้นรับจริง − ส่วนลด ยอดหนี้รวม = เงินต้นคงเหลือ + ดอกเบี้ยค้างรับจากบัญชีดอกเบี้ยเดิม สถานะปิดยอดยังพิจารณาหนี้/สถานะตรวจสอบเดิม ไม่ใช้ net หรือ progress
- กำไรขั้นต้น = ราคาผ่อน − ต้นทุน; กำไรหลังส่วนลด = ราคาผ่อน − ส่วนลด − ต้นทุน; กำไรคาดการณ์ = ราคาผ่อน − ส่วนลด + ดอกเบี้ยที่ได้รับอนุญาตและคาดว่าจะรับได้ − ต้นทุน ใช้บัญชีดอกเบี้ยเดิมแยก preview ออก ยกเว้นลดดอกเบี้ยที่คาดว่าจะรับ
- เงินสดรับหักต้นทุน = Actual Cash Received − ต้นทุน ไม่เรียกกำไรสุทธิทางบัญชี เปอร์เซ็นต์คืนทุน = Actual Cash Received ÷ ต้นทุน × 100 เปรียบเทียบสตางค์กับต้นทุนเพื่อแยกยังไม่คืนทุน/คืนทุน/รับเกินต้นทุน ต้นทุน0เป็นข้อมูลที่ทราบแต่ไม่หาร0

คำนวณเงินด้วย integer cents เดิม จัดกลุ่ม transactions ตาม Contract ID ก่อน ไม่สแกน ledger ทั้งหมดซ้ำต่อแถว มี cache สำหรับ principal/discount และ financial rows ร่วมกันในหนึ่ง snapshot Invalidate เมื่อ refreshContractTotals/initializePaymentData หลังเพิ่ม แก้ ลบ นำเข้าหรือ hydrate และตรวจวัน/จำนวนรายการ/ราคา snapshot ที่เปลี่ยน ไม่มี API แยกต่อแถว

## ต้นทุนและสิทธิ์

สัญญาใหม่เก็บ `cost_snapshot` และ `cost_breakdown_snapshot` จากรายการราคาที่ Server ตรวจตอนเปิดสัญญา ประกอบด้วยราคาซื้อ/ขนส่ง/ค่าใช้จ่ายอื่น/ส่วนลดSupplier ใช้ costSnapshot helper เดียว สัญญาเก่าที่มีเฉพาะยอดรวมยังใช้ยอด snapshot นั้น ไม่เดารายละเอียดต้นทุนเก่าจาก master

สัญญาที่ไม่มี cost_snapshot แสดง “ไม่พบข้อมูลต้นทุน” ไม่ตั้งเป็น0 ไม่คำนวณกำไรหรือคืนทุน รายงานรวมกำไรเฉพาะสัญญาที่มีต้นทุน พร้อมแจ้งเมื่อมีข้อมูลไม่ครบ ต้นทุนที่ทราบเป็น0ไม่ถูกปะปนกับต้นทุนที่ไม่ทราบ

Admin และ Manager มีสิทธิ์ financials เท่านั้น Backend ตรวจสิทธิ์ทุกครั้งที่อ่านรายงาน/รายละเอียด/XLSX และตัด cost/profit fields ออกจาก API state/session/login/mutation ของ Cashier/Viewer ไม่พึ่งซ่อนปุ่มอย่างเดียว การเปิดสัญญาของ Cashier ให้ Server กำหนดต้นทุนจริงแทนค่าที่ client ไม่ได้รับ สัญญาเดิมป้องกันการแก้ scalar และ breakdown snapshots

## UI และ Excel

- Customer List คง7คอลัมน์ เปลี่ยน label เป็นยอดสุทธิ คงเหลือเป็นหนี้จริง Bar/เปอร์เซ็นต์สุทธิและ Tooltip สูตร ไม่ใช้ net เปลี่ยนยอดใน Wallet
- Customer/Contract Detail ใช้4ข้อมูลใน Card เดิม: ส่งยอดมา/ส่วนลด/ดอกเบี้ย/ยอดสุทธิ Desktop4ช่อง Mobile2×2 คงราคาผ่อนและหนี้จริง ไม่มี cost/profit ใน Card ลูกค้า
- Payment Popup ใช้ยอดสุทธิใน Summary/Progress ส่วนช่องรับเงิน/Footer/การแบ่งตัดเงินต้น-ดอกเบี้ยใช้ ledger เดิม
- Milestone ใช้ net ในเป้าหมาย30–60% ยอดเพิ่มเป็น max(0, target − net) ยอดหนี้ประมาณการหลังเป้าหมายใช้หนี้จริงลบยอดเพิ่ม แจ้งสมมติฐานไม่มีส่วนลดหรือดอกเบี้ยใหม่ และระบุไม่สามารถถึงเป้าหมายเมื่อยอดเพิ่มเกินหนี้จริง
- Reports เพิ่ม “กำไรรายเครื่อง” ในเมนูเดิม KPI4ค่าและตาราง9คอลัมน์ ค้นหาลูกค้า/สินค้า/สัญญา สถานะสัญญา/คืนทุน/วันที่เปิดสัญญา เรียงกำไร/ต้นทุน/%คืนทุน Eyeเปิด financial detail modal เดียว มีข้อมูลภายในและ breakdown snapshot เมื่อมี
- Dashboard/Reports คงเงินจริงรับ เงินต้นรับ ดอกเบี้ยรับ หนี้จริง แสดงกำไรคาดการณ์เป็นข้อมูลกระชับสำหรับผู้มีสิทธิ์ คงกราฟรับเงินจริง ไม่มีการนำ net หรือดอกเบี้ยค้างไปเป็น cash
- Excel เป็น XLSX จริงจาก `/api/reports/contracts.xlsx` ใช้ข้อมูล/ตัวกรอง/สูตรร่วม รายงานและรายละเอียดใช้ `/api/reports/contracts` และ `/api/reports/contracts/:id` Server สร้าง OOXML/ZIP ด้วย Node built-ins ไม่เพิ่ม runtime dependency ค่า text เป็น inlineStr ป้องกันสูตรจากข้อมูลผู้ใช้

ภาพ Transaction Summary ใช้ renderer/PNG Blob เดิม 4คอลัมน์/จำกัดกลุ่มประมาณ15แถว หนี้จริง ส่วนลด/แถวขาดส่ง/ดอกเบี้ยจริงยังเหมือนเดิม ไม่เพิ่ม cost/profit/ตัวชี้วัดภายในลง PNG

## ข้อมูลเดิมและการทดสอบ

ไม่เพิ่ม Database table หรือ schema migration ใช้ JSON snapshot field สำหรับสัญญาใหม่ ไม่ backfill ต้นทุนที่ไม่ทราบ ไม่ replay เปลี่ยนเงินจริงหรือสูตร Payment Gap/Interest และไม่เปลี่ยน Document Generator

Unit/Integration: ตัวอย่าง18700/75.1/7457, payment/discount/promotions/interest/waiver, duplicate IDs, net<0/>100, price/cost0, ไม่ทราบต้นทุน, snapshot isolation, contract isolation, edit/delete/reverse order, milestone, role redaction/403 และการเปิดสัญญาโดย Cashier

Edge Headless: Payment/confirmation/Summary/reload/discount/รายงาน/ค้นหา/ตัวกรองวันที่และคืนทุน/detail/Customer–Contract Summary ที่1440/768/390 รวม Popup1366/1920 ทดสอบ download XLSX จริง และ PNG/Clipboard pixels เทียบ Preview ตรวจ XLSX เพิ่มด้วย openpyxl ที่ติดตั้งอยู่แล้ว ไม่ได้เปิดแอป Microsoft Excel หรือ LINE จริง
