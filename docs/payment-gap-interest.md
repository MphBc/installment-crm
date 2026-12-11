หมายเหตุปัจจุบัน: คำอธิบาย Preview Only/Session ในเอกสารนี้ใช้กับ Prototype/Sandbox เท่านั้น ระบบ Server Active ใช้ฐานเงินต้นรายงวดและข้อมูลถาวรตาม [คู่มือใหม่](production-interest.md) Payment Gap ยังใช้กฎเดิม

# Payment Gap & Interest Preview

ข้อกำหนดปัจจุบัน 2026-12-06 (Asia/Bangkok) ตามไฟล์ “Refactor Payment Gap & Interest Logic” แทนกฎเครดิตงวดค้างที่เคยยืนยันก่อนหน้า ไม่เปลี่ยน technology stack หรือสร้าง transaction store ชุดใหม่

## สถานะและปฏิทิน

- ใช้ paymentGapState เป็น calculation กลางตาม Contract ID รับเฉพาะ receipt ที่มีเงินจริงตัดเงินต้น เรียงวัน/เวลา/id และจบช่วงได้ครั้งแรกในวันนั้น
- วันประจำรายสัปดาห์/วันที่ประจำรายเดือนคงตามสัญญา ปลายเดือนกลับไปวันที่เดิมได้ ไม่เลื่อนวันประจำตามวันกลับมาจ่าย; รายวันไม่นับวันกลับมาหรือวันปัจจุบันที่ยังไม่สิ้นวัน
- เมื่อกลับมาจ่าย gap เป็น 0 และกำหนดเป็นรอบปฏิทินถัดไป ไม่ใช้ installment_count หรือ minimum × missed installments เป็นหนี้ที่ต้องชำระ ไม่มี catch-up action
- installmentState ยังเป็นชื่อ adapter เดิมสำหรับ consumer: status/next_due_date/overdue_days/overdue_installments มาจาก gap; overdue_principal/due_principal และ outstandingOverdueAmount คงค่า 0 สำหรับ compatibility ไม่เพิ่มหนี้
- ข้อมูล installment_count/เหตุผล/legacy anchor/baseline เดิมยังอยู่ ไม่ลบประวัติจาก ledger หรือสร้างแถวชำระในวันว่าง หากปิดสัญญาด้วยส่วนลดจะเก็บช่วงที่ผ่านไปถึงวันปิดโดยไม่มี receipt/auto remark สำหรับส่วนลด และไม่คำนวณวันหลังจากนั้น

## ดอกเบี้ยเป็นการจำลองเท่านั้น

สูตรต่อ segment: เงินต้นคงเหลือ × (rate / 100) × days / period_days โดย rate มาจาก Settings/Contract ตาม Effective Date

- Default 1.25% อยู่ใน state ปรับได้; ต้องเปิด preview และเลือกรอบก่อนมีผลตัวเลข
- รายเดือนเลือก day_count actual_calendar (จำนวนวันจริงในแต่ละเดือน) หรือ fixed_30; รายวัน/สัปดาห์/ปีคงฐาน 1/7/365–366 วัน ไม่มีการสมมติอัตรารายเดือนหรือ 30 วันให้สัญญาที่ไม่ได้เลือก
- เฉพาะช่วง [firstMissedDueDate, endDate) ก่อนกลับมาชำระ เงินต้นเปลี่ยนจาก discount ภายในช่วงจะแยก segment ใช้นโยบายที่มีผลของแต่ละวัน ไม่ทบต้น
- เก็บ policy_id, principal_base, rate, period, period_days, day_count, gap_start/end และวัน segment; หากเปิด default และ regular พร้อมกันใช้ default ก่อน ไม่จำลองสองอัตราซ้ำบนฐานวันเดียวกัน
- ปัดผลรวมต่อ gap เป็นสตางค์และแจกยอดให้ segments รวมตรงกัน current_gap_interest คือช่วงเปิดปัจจุบัน ส่วน accrued/preview_outstanding รวมทุกช่วง ไม่ใส่ช่วงเก่าซ้ำในยอดช่วงใหม่
- policyCanCollect=false, collection_enabled=false, outstanding=0 เสมอ แม้ imported flags ระบุ true สูตรฐานเงินต้นทั้งหมดนี้ยังไม่ได้อนุมัติให้เก็บจริง ไม่มีช่องเปิดเก็บจาก UI
- interestPreviewCache และ paymentGapCache แยก Contract ID/วัน/ledger/policy signature invalidate เฉพาะสัญญาที่เกี่ยวข้อง เปลี่ยนยอด input ไม่ replay history ใหม่

ตัวอย่าง sale 30,200 จ่ายวันที่ 1 จำนวน 200 เหลือเงินต้น 30,000 แล้วขาดส่ง 2–6 กลับวันที่ 7: หากเลือก 1.25% ต่อเดือน fixed_30 จะจำลอง 62.50 บาท รับเงินจริงครั้งใหม่ 200 บาท (ไม่ใช่ 262.50) และเงินต้นเหลือ 29,800 บาท จนกว่าการเรียกเก็บได้รับการยืนยันตามกระบวนการที่เกี่ยวข้อง

## Data Model mapping

| ความหมาย | Field/แหล่งข้อมูลที่ใช้ |
| --- | --- |
| principalPaid | principal_amount / transactionPrincipal(t) |
| interestPaid | interest_amount; รายการใหม่เป็น 0 |
| totalReceived | amount; รายการใหม่เท่ากับเงินต้นที่กรอก |
| principalBalanceBefore / After | principal_balance_before / principal_remaining_after |
| missedDays / Installments | payment_gap.missedDays / missedInstallments |
| gapStart / End | payment_gap.firstMissedDueDate / endDate |
| Applied policy | interest_policy_at_save และ interest_snapshot_at_save.segments (rate/period/base/day count) |
| auto / manual remark | auto_note / note แยกเก็บ รวมแสดงด้วย renderer เดิม |
| current recalculated preview | interest_snapshot และ contract.payment_gap; ไม่เขียนทับ snapshot at_save |
| audit | transactionAuditTrail before/after/action/time ใน session |

รับเงินจริงเก่าที่มี interest_amount ยังคง amount/interest/principal เดิม แม้ preview เปลี่ยนจากการย้อนหลัง การแก้ยอด/วัน/เวลา receipt ดังกล่าวถูกปฏิเสธพร้อมข้อความให้ตรวจสอบก่อน อนุญาตแก้หมายเหตุและบันทึก audit โดยคง interest_snapshot_at_save ไม่เพิ่มระบบอนุมัติจริงขึ้นมา

## UI และเอกสารสรุป

- Customer List ยัง 7 คอลัมน์ สถานะจาก gap; หลังกลับมาจ่ายไม่ต้องชำระขั้นต่ำย้อนหลังเพื่อกลับปกติ ยอด/progress นับเงินต้นเงินจริงเหมือนเดิม
- Gap Card แสดงเฉพาะช่วงเปิด: Alert/ขาดส่ง จำนวนวันตัวใหญ่ กำหนด/rate/ดอกเบี้ยช่วงนั้นติดป้ายจำลอง ไม่มีงวดค้าง/ยอดเคลียร์/ปุ่มเคลียร์; เงินต้นอยู่ใน Customer Card คู่กัน ไม่แสดงซ้ำใน Gap Card กรณีไม่มี gap ใช้ Customer Card เต็มแถวพร้อมกำหนดและ Badge
- Footer แสดงเงินต้นครั้งนี้ ดอกเบี้ยเก็บได้ 0 (เมื่อมี gap), ยอดรับจริงรวม และเงินต้นหลังรายการ ข้อมูล preview ไม่บวกยอดรับ
- History คงห้าคอลัมน์ข้อมูลและคอลัมน์จัดการ วันที่มีเฉพาะวันเวลา ประเภทพิเศษ/ช่องทาง/auto/manual note รวมในหมายเหตุโดยไม่ซ้ำและไม่เติมขีดว่าง ดอกเบี้ยที่ไม่มีแสดงขีด; ปุ่มสรุปเต็มสัญญาอยู่หัวตารางครั้งเดียว ใช้สัญญาเดียวกับประวัติที่เลือก ปุ่มแก้/ลบเป็น icons ตามเดิมธุรกิจ
- ภาพสรุปใช้หัวข้อมูลลูกค้า9บรรทัด/ตาราง5คอลัมน์ตามคำขอ Transaction Summary Image ล่าสุด จำนวนส่งยอดเป็นเงินต้นและดอกเบี้ยรับจริงเก่าแยกในหมายเหตุ คงตัวสร้าง Canvas/PNG/สาม action เดิม ไม่แสดง preview เป็นรายรับ ดู [รายละเอียดภาพ](transaction-summary-image.md)

## การตรวจสอบและข้อจำกัด

- Node built-in tests 63 กรณี ครอบคลุมปกติ/กลับมาจ่าย/หลายช่วง/วันซ้ำ/รายสัปดาห์/เดือน/ปลายเดือน/ล่วงหน้า/ย้อนหลัง/แก้/ลบ/ส่วนลด/หลายสัญญา/ปิดยอด/auto remark/ไม่มี row วันว่าง/ตัวอย่าง 62.50/เปลี่ยน rate/base/effective date/snapshot/audit/preview ไม่เป็นรายรับ
- Edge Headless ผ่าน Settings fixed_30, Gap Card 62.50, real total 200, status ปกติหลังกลับมา, เปลี่ยนวันเกิด gap ใหม่, ส่วนลด, History แยกคอลัมน์, PNG/สาม action/focus ที่ 1440/1280/768/390; ไม่มี modal/footer overflow หรือ runtime exception
- ยังเป็นข้อมูลและ audit ในหน่วยความจำ ไม่ใช่ฐานข้อมูล/audit ถาวร และยังไม่มีขั้นตอนอนุมัติเปลี่ยนดอกเบี้ยรับจริง ระบบจึงปฏิเสธการแก้ทางการเงินของ receipt ที่เกี่ยวข้อง
- ไม่ได้ทดสอบอุปกรณ์จริงทุก browser หรือ clipboard ข้ามแอป/OS download dialog และไม่ถือว่าผลทดสอบเป็นการยืนยันอัตราหรือฐานที่อนุญาตให้เรียกเก็บจริง
