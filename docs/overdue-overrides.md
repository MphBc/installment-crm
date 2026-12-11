# Editable Overdue Row (2026-12-09)

## ขอบเขตและแหล่งข้อมูล

PaymentGapCore และข้อมูลรับชำระเงินจริงยังเป็นแหล่งคำนวณวันขาดส่งและดอกเบี้ยจริง OverdueOverrideCore เป็น projection สำหรับ History, Summary และสถิติพฤติกรรมเท่านั้น ไม่ส่งค่า override กลับไปแก้ปฏิทินหรือสูตรทางการเงิน ไม่สร้าง financial transaction

ไฟล์ใหม่: overdue-override-core.js, overdue-overrides-ui.js, server/overdue-overrides.js, server/migration-3.sql, tests/overdue-override.test.cjs ไฟล์เชื่อมต่อที่แก้: index.html, ui-theme.css, customer-payments.js, transaction-display-core.js, transaction-summary.js, overdue-interest.js, server/app.js, server/database.js, server.js และชุดทดสอบ/เอกสารที่เกี่ยวข้อง

## Storage / API

Migration 3 เพิ่มตาราง overdue_overrides แยกจาก transactions แบบ relational มี UUID, contract/source receipt FK, gap_reference, period_start/end, original_days/periods, adjusted_days/periods, action_type edit/waive/void, status active/restored, reason, created_at/updated_at/updated_by มี unique ต่อ contract/source receipt ใช้ immutable audit_events เดิมเก็บ revision ก่อนหลังทุกครั้ง รวม restore

PATCH `/api/contracts/:contractId/overdue/:sourceId` รับ action_type edit/waive/restore; DELETE ใช้ void ทุกคำขอต้องมี reason, expected_revision และการปรับที่ยังมีผลต้องมี expected_gap_reference จากระบบ วัน/งวดแก้ไขต้องเป็น integer 0–1,000,000 รายวันใช้จำนวนวันเป็นจำนวนรอบที่ปรับ รายสัปดาห์/เดือนรับจำนวนงวดแยก ไม่เดาจำนวนงวดจากการหารวัน

แก้/คืนค่าใช้สิทธิ์ edit, ลบใช้ delete, ร้านยกเว้นใช้ edit และ waiver ตรวจสิทธิ์ใหม่ใน atomic transaction พร้อม CSRF/idempotency เดิม Backend เขียนเฉพาะ overdue_overrides, revision, audit และ idempotency ไม่เรียก writeState/reallocate หรือแก้ snapshot ของธุรกรรมเงินจริง

SQL และ validation ของ feature อยู่แยกใน server/overdue-overrides.js; core ไม่ผูก database และไม่มี SQLite JSON function ในตารางใหม่ เพื่อเปลี่ยน repository เป็น PostgreSQL/Supabase ภายหลังได้ ยังไม่ได้เพิ่ม connector หรือเปลี่ยน technology stack

## ความสัมพันธ์กับช่วงขาดส่ง

Reference ผูกกับ contract, source receipt, วันเริ่ม/สิ้นสุด, วัน/งวดจริง และเงื่อนไขรอบจาก PaymentGapCore.calculate ผ่าน OverdueOverrideCore.references ไม่แก้วันที่รับเงินจริง

Override ที่ matched จะคงผลเมื่อ refresh/recalculate/restart หากแก้/ลบ/ย้อนหลัง receipt หรือเปลี่ยนเงื่อนไขจน reference เปลี่ยน จะเป็น needs_review ไม่เอาค่าเก่ามาปรับช่วงใหม่เงียบ ๆ UI แสดงคำเตือนและคงค่า raw ของช่วงใหม่ เจ้าหน้าที่เปิดตรวจค่าคำนวณใหม่แล้วบันทึกใหม่ หรือคืนค่าระบบได้ เก็บค่า reference เดิมและ audit ไว้ หาก source receipt ถูกลบจะเป็น orphan ที่ยังคืนค่า/ปลด override ได้

การลบแถวเป็น void และการยกเว้นเป็น waive แยกกัน ทั้งสองซ่อนเฉพาะ overdue display row ไม่ลบ receipt/fee ส่วน edit แสดงจำนวนที่แก้พร้อม marker ขนาดเล็ก จำนวน 0 วัน/0 งวดซ่อนแถว และยังคืนค่าผ่านรายการที่ปรับได้

## สถิติและดอกเบี้ย

behavior projection คืนทั้ง raw total/count/longest และค่าหลังปรับ รวม waived days/count และ needsReview โดยคง currentMissedDays ของระบบจริง แสดงสะสม/จำนวนครั้ง/ต่อเนื่องสูงสุดในหัวประวัติ และใช้ค่าปรับในส่วนสรุป Payment Gap ของหน้าสัญญา

สำหรับ receipt ที่จ่ายเฉพาะดอกเบี้ยและไม่ปิดช่วงขาดส่ง ใช้ adjustment ล่าสุดที่ยังสัมพันธ์กันเพียงหนึ่งรายการต่อช่วงจริง ปรับเฉพาะ prefix ถึงวันที่ receipt นั้น ไม่ลบวันขาดส่งจริงที่เกิดตามมาภายหลัง และไม่นับช่วงเดียวซ้ำจากหลาย receipt ค่าเดิมของทุกการปรับยังอยู่ใน record/audit เพื่อวิเคราะห์ภายหลัง

ดอกเบี้ยที่บันทึกแล้วไม่เปลี่ยน UI แจ้งยอดที่สัมพันธ์กันและเปิด Interest Editor เดิมแยกต่างหาก ไม่เปิด modal ซ้อน การปรับยอดดอกเบี้ยยังต้องผ่าน validation/impact confirmation เดิม

## UI / Pagination / Export

ใช้ Pencil/Trash เดิม คงพื้นหลังแดงอ่อน Compact Modal แสดงค่าระบบ read-only, ค่าที่แก้, งวดสำหรับสัปดาห์/เดือน, ลักษณะแก้/ร้านยกเว้น และเหตุผล Delete Confirmation บอกวัน/งวด/ช่วงเวลาและยืนยันเหตุผล คืนค่าแถวที่ซ่อนผ่านปุ่ม “รายการขาดส่งที่ปรับ” ในหัวประวัติ

โค้ดก่อนงานนี้ยังไม่มี pagination จึงเพิ่ม 20/50/100 display rows ใน History ของ Customer/Contract Detail มีหน้าก่อน/ถัดไป ใช้ page size เดิมเมื่อ refresh และเริ่มหน้าแรกเมื่อเปลี่ยนสัญญา Summary คง 15 แถวทั้งกลุ่มและ central buildTransactionDisplayRows เดิม

Hydrate/cache invalidation เดิมรีเฟรช History/สถิติ/หน้าสัญญา และ regenerate ภาพสรุปที่เปิดอยู่พร้อม generation guard คืน Object URL เดิม Preview/Download/Copy ใช้ renderer เดียวกัน

## Verification

ใช้ SQLite ชั่วคราวทดสอบ edit/void/waive/restore, persistence/reopen, audit, permissions, stale/ref/invalid integer, backdate/orphan review, weekly/month-end และ migration 2→3 โดยยืนยัน transaction snapshots ไม่เปลี่ยน Unit ตรวจ raw/effective projection และช่วง interest-only Browser ตรวจปุ่ม/confirmation/restore path/สถิติ/financial invariance/20–50–100/Responsive รวม export เดิม
