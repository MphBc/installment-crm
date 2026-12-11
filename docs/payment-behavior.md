# Payment Behavior Analysis (2026-12-09)

## ขอบเขต / ไฟล์

เพิ่ม payment-behavior-core.js (pure UMD สำหรับ browser/Node), payment-behavior-ui.js, tests/payment-behavior.test.cjs และเอกสารนี้ แก้ index.html/ui-theme.css, server/app.js สำหรับ public static modules และ overdue-override-core.js เพื่อ reuse reference map/ข้าม replay ที่ไม่จำเป็น เพิ่ม Browser integration ใน tests/interest-browser.cjs พร้อมอัปเดต requirements/architecture/changes

เป็น analytics แบบอ่านอย่างเดียว ไม่เพิ่ม SQL table/migration/financial API/dependency ไม่เปลี่ยนสูตร Net Amount/Net Progress/Outstanding Balance, Payment Gap, ดอกเบี้ย หรือจัดเกรด/อนุมัติ/ปฏิเสธรับเครื่อง

## วิธีเปิดและการแสดงผล

ปุ่ม Outline พร้อม Bar Chart Icon อยู่ซ้ายของสรุปรายการในหัวประวัติหน้าลูกค้าเท่านั้น ไม่มี Sidebar item/Card ใหม่ Popup กว้าง 880px สูงตาม viewport เลื่อนภายในได้: Customer Header, วงกลมเปอร์เซ็นต์สุทธิ/Gauge ตรงรอบ, KPI ขาดส่ง3รายการ และกราฟแท่ง/เส้น

Dropdown สัญญาแสดงเฉพาะหลายสัญญา เลือกสัญญาตามประวัติที่เปิดอยู่ หากยังไม่ได้เลือกใช้สัญญาแรกพร้อม Dropdown ระยะเวลาคำนวณจากเปิดสัญญาถึงวันนี้/วันปิดหนี้จริง ดอกเบี้ยคงเหลือทำให้สัญญายังไม่สิ้นสุด แต่ไม่สร้างงวดเงินต้นเพิ่มหลังเงินต้นครบแล้ว

ไม่พบ mapping เดิมว่าประเภทใดรับเครื่องที่30% จึงไม่เดาจากชื่อประเภทและไม่เพิ่มเงื่อนไขให้สัญญาเก่า ใช้ explicit contract.handover_progress_percent=30 หรือ PaymentBehaviorCore.config.handoverTargetsByType ที่ยืนยันแล้วเท่านั้น มิฉะนั้นซ่อนข้อความเป้าหมาย เป้าหมายเป็นยอดสุทธิ ไม่ใช่อนุมัติส่งมอบอัตโนมัติ

## Central Functions และตัวตั้ง

- calculatePaymentBehavior(contractId, asOfDate) ใน UI ใช้ cache ตามสัญญา/data version/revision/วัน/override เรียก PaymentBehaviorCore.calculate เฉพาะสัญญาที่เปิด
- buildPaymentBehaviorTrend(contractId, dateRange) ใช้ analysis เดิม ส่ง dateRange แบบ {from,to} หรือผล PaymentBehaviorCore.range ได้
- Core รับ contract, transactions ทั้งหมด, overdue_overrides, asOfDate และ legacy account adapter ที่ใช้ calculateInterestAccount เดิม FinancialCore.calculate ใช้ ledger จริงตาม as-of ไม่ใช้แถวที่จำกัด 15/20/50/100
- ใช้ scheduledDueAt/scheduledIndexAfter/Gap.calculate และ Override.behavior เดิม ไม่กำหนดขั้นต่ำต่อยอดใหม่ ไม่ถือว่า cash ย้อนหลังหรือยอดก้อนเป็นการชำระงวดเก่าตรงเวลา
- Receipt ที่มีเงินต้นจริงตาม principalCents เท่านั้นเป็นการส่งยอด ดอกเบี้ยรับล้วน/ส่วนลด/โปรโมชั่น/หนี้ดอกเบี้ย/waiver ดอกเบี้ยไม่ใช่ receipt เงินต้น งวดเดียวหลาย receipt นับครั้งเดียว
- ตามคำตอบผู้ใช้: งวดวันนี้ยังไม่ชำระ รอประเมินเมื่อสิ้นวัน; ถ้าชำระแล้วนับได้ทันที ไม่เดาวันก่อน contract/known legacy anchor/หลังปิดเงินต้น และไม่ใช้ created_at แทนวันรับจริง
- On-time/Missed Rate ใช้ Eligible Due = งวดที่ประเมินผลแล้ว ไม่รวมยกเว้น Stacked bar ใช้ total due รวมยกเว้นเป็นฐานเดียวทุกสี ไม่เฉลี่ยเปอร์เซ็นต์ย่อย หากไม่มี eligible ให้ rate=null และแสดง “ยังไม่มีข้อมูล” พร้อม Gauge neutral

## Override / คุณภาพข้อมูล

Reuse matched override และ raw references เดิม เก็บจำนวนขาดส่งแบบ raw/ปรับแยกตาม OverdueOverrideCore โดยไม่แก้ข้อมูลเงินจริง:

- waive ใช้ช่วงวันที่ที่ยืนยันแน่นอน เป็นงวดยกเว้น ไม่เป็นเงินชำระและไม่นับใน eligible denominator
- void ถอนรอบขาดส่งนั้นออกจากสถิติวิเคราะห์ ไม่กลับนับเอง และไม่แต่งว่าลูกค้าชำระตรงรอบ ไม่เท่ากับร้านยกเว้น มีข้อความจำนวนงวดที่ถอน
- edit ที่เปลี่ยนจำนวนงวดแต่ยังไม่ระบุว่าเป็นรอบใด ไม่เลือกวันที่แทนเจ้าหน้าที่: คง KPI วัน/งวดหลังปรับตาม engine เดิม แต่ Gauge แสดงรอยืนยันรอบและกราฟเว้นช่วงที่ยังระบุไม่ได้
- stale/orphan reference ให้ตรวจสอบความสัมพันธ์ก่อนใช้ช่วงนั้น ไม่ย้าย override เก่าไปช่วงใหม่เงียบ ๆ หากกระทบช่วงกราฟให้เว้นว่างแทนเส้นเชื่อม/ข้อมูลสมมติ
- ข้อมูลดิบและ audit ไม่ถูกเขียนโดย analytics เงื่อนไข legacy anchor ที่ไม่มีประวัติก่อนหน้ายังคงแสดงข้อจำกัด ไม่สร้างงวดก่อน anchor ขึ้นใหม่

## ช่วงเวลา / การจัดกลุ่ม

ช่วงกราฟภาษาไทย: วันนี้/7วัน/30วัน/เดือนนี้/ปีนี้/ตั้งแต่เริ่ม/กำหนดเอง 7และ30วันรวมวันนี้ย้อนอีก6/29วัน Custom native Calendar จำกัด start≤from≤to≤end และแสดง caption DD/MM/YYYY ใช้การคำนวณวัน Asia/Bangkok เดิม

Filter มีผลเฉพาะกราฟ ไม่เปลี่ยน Header/KPI/Gauge ตลอดสัญญา สลับ Bar/Line คงช่วงเวลา ไม่ fetch API ซ้ำ

1–31วันเป็นรายวัน, 32–90รายสัปดาห์, มากกว่า90ถึงก่อนครบปีเป็นรายเดือน, ครบปีขึ้นไปเป็นรายปี รอบ weekly/monthly ไม่แสดงความละเอียดต่ำกว่ารอบสัญญา สัปดาห์เริ่มจันทร์ เดือน/ปีปฏิทิน และ clip ช่วงแรก/ท้ายตามวันที่เลือก ไม่ตัดประวัติเก่าทิ้ง

ใช้ SVG ไม่เพิ่ม library: 100% stacked bar (ตรงรอบ/ขาดส่ง/ยกเว้น), line2เส้นมีจุดและแยก path เมื่อไม่มีข้อมูล Tooltip รองรับ hover/tap/focus/keyboard บอกจำนวนและฐาน eligible/total ชัดเจน กราฟยาวเลื่อนภายใน ไม่ย่อตัวอักษรหรือทำ pagination ซ้ำ

## Cache / ความปลอดภัยและผลกระทบ

คำนวณเฉพาะเปิด popup/เปลี่ยนสัญญา render list/header เพิ่มเฉพาะปุ่ม ไม่มี analysis ของทุกลูกค้า Cache ล้างเมื่อ invalidateContractFinancials หรือ hydrateBackendState; ถ้าเปิดอยู่จะ render ใหม่จาก state ล่าสุด แยก generation guard สำหรับ load ไม่เปิด popup ที่ถูกปิดแล้วกลับมา

OverdueOverrideCore.references reuse timeline ที่คำนวณแล้วและไม่ replay prefix ของ receipt เงินต้นปกติที่ไม่เกิดช่วงขาดส่ง ยังคง fallback เดิมสำหรับ interest-only/legacy baseline พร้อม parity test เทียบผลกับ implementation ก่อนปรับ เตรียม reuse core กับ PostgreSQL/Supabase DTO ได้ ไม่ย้าย storage รอบนี้

การทดสอบใช้ Node/VM/API และ Edge headless กับ SQLite ชั่วคราว ไม่สร้าง/แก้/ลบข้อมูลร้านจริง ทดสอบ >100 receipts/หลายปี, date filters, manual overrides, today/end-of-day, end-of-month/leap-year, close/interest, cache/ไม่มีAPIตอนสลับกราฟ, responsive และ export เดิม
