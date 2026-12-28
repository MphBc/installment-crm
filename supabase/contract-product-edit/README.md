# แก้สินค้าในสัญญาที่ยังไม่มีประวัติธุรกรรม

ชุดนี้เป็น SQL สำหรับ Review และรันเองเท่านั้น ไม่มีการรันบน Supabase โดยอัตโนมัติ และไม่ต้องรัน Migration ชุดเก่าซ้ำ

ต้องมี Product Variants และ Backend RPC เดิมก่อน ตรวจคอลัมน์จาก Supabase REST OpenAPI จริงแบบอ่านอย่างเดียวแล้วใน `docs/contract-product-actual-schema.json` แต่ REST ไม่ยืนยัน Function Body, Trigger หรือ RLS ที่ติดตั้งจริง จึงต้อง Review ผลไฟล์ 01 ด้วย

## ลำดับการรัน

1. **01_precheck.sql** — อ่าน Schema, Constraints, Function Definitions, Journal และ Admin UUID จริง ตรวจว่าตรงกับ Source Code ก่อน ไม่มีการแก้ข้อมูล
2. **02_enable_unpaid_product_edit.sql** — สำรอง Definition ของ Guard/Snapshot/Commit ใน Journal เดิม แล้วแก้เฉพาะ Function เพื่ออนุญาตการเปลี่ยนสินค้าแบบมี Revision ในสัญญาที่ไม่มีธุรกรรมทุกชนิด รวมรายการ Void/ลบ และไม่มีหนี้ดอกเบี้ยที่บันทึกไว้ แทน `REPLACE_WITH_ADMIN_PROFILE_UUID` ด้วย `profiles.id` ของ Admin ที่ Active จากไฟล์ 01 ก่อนรัน UUID นี้ไม่ใช่ API Key
3. **03_postcheck.sql** — ต้องได้ Journal `applied`, `snapshot_capability=true`, `verified_actor=true`, RPC ทั้งสองเป็น `anon_execute=false`, `browser_execute=false`, `server_execute=true` และ RLS ของ Contracts/Transactions/Audit เป็น `true` ผลเหล่านี้ยังไม่แทนการทดสอบ Staging
4. **04_rollback.sql** — ใช้เฉพาะเมื่อต้องการปิดความสามารถนี้ Restore Function เดิมจาก Journal โดยตรวจ Hash กันเขียนทับงานใหม่ ไม่ย้อนข้อมูลสินค้า ไม่ลบ Revision/ธุรกรรม และไม่ Drop Table

ทดสอบบน Staging/สำรองฐานก่อนรันไฟล์ 02 หาก Function ที่ติดตั้งต่างจาก Source จะหยุดพร้อม Error ให้ตรวจไฟล์ 01 แทนการแก้ Anchor แบบเดา ชุดนี้ไม่เพิ่ม Table/Column และไม่ปิด RLS หรือเปิดสิทธิ์ Browser ให้เขียนข้อมูลการเงิน

## เมื่อใช้กับ Source Code ใหม่นี้

- โหลด Source Code/รีสตาร์ท Node Backend ก่อน หลังรัน SQL แล้วให้ปิด–เปิด Popup หรือ Refresh หน้าเว็บเพื่อโหลด Capability ล่าสุด ไม่ต้องตั้ง Environment Variable ใหม่
- ก่อนติดตั้ง SQL ช่องเลือกสินค้ายังแสดง แต่จะ Disabled พร้อมข้อความให้ Review SQL การบันทึก Backend จะปฏิเสธด้วย `CONTRACT_PRODUCT_SQL_REQUIRED` ไม่มี SQLite/Local Storage fallback
- สัญญาที่ไม่มีประวัติธุรกรรม: เลือกสินค้า/SKU และรายการราคา กรอกราคาตามสัญญาได้ตามสิทธิ์เดิม ระบุเหตุผล และยืนยันว่ายังไม่ได้ส่งมอบเครื่อง ก่อนบันทึกด้วยปุ่มเดิม
- ระบบยังไม่มี Module ยืนยันการส่งมอบจริง Checkbox เป็นคำยืนยันของเจ้าหน้าที่ซึ่งถูกเก็บพร้อม UUID/เวลา/เหตุผลใน Revision/Audit ไม่ได้เดาสถานะจากเปอร์เซ็นต์ผ่อน หากมีสถานะส่งมอบแล้วที่ทราบ หรือมีธุรกรรม/ส่วนลด/ยกเว้นดอกเบี้ย/ประวัติ Void/เงื่อนไขดอกเบี้ยที่อนุมัติ จะบล็อกการเปลี่ยนและคงข้อมูลเดิม
- ไม่รองรับการโอนยอด/คืนเงิน/เปลี่ยนเครื่องหลังมีธุรกรรม เพราะยังไม่มี Workflow ที่อนุมัติ ไม่สร้างรายรับใหม่ และไม่แก้ Payment Gap หรือสูตรดอกเบี้ย
- Product/Price/Cost/Options มาจาก Master ล่าสุดฝั่ง Server เก็บ Snapshot ก่อน–หลังใน `contract.product_revisions` ภายใน Metadata เดิม Audit ใช้ `contract.product_change` และ Auth UUID จริง เก็บ Customer ID/Contract UUID/วันเปิด/รอบ/ขั้นต่ำ/เอกสาร Snapshot เดิมไว้
- เอกสารที่สร้างไว้แล้วไม่ถูกเขียนทับ ไม่สร้างเอกสารเวอร์ชันใหม่อัตโนมัติ การออกเอกสารใหม่ต้องทำผ่าน Workflow เอกสารเดิม

## ผลทดสอบและข้อจำกัด

ทดสอบบันทึก/เปิดใหม่จริงผ่าน Local HTTP และ SQLite แบบใช้ข้อมูลทิ้ง พร้อม Browser Search/รูป/ราคา/ต้นทุน/Responsive ส่วน Supabase Adapter ทดสอบด้วย Remote Transport จำลอง และนำ Guard/Commit RPC จริงไปทดสอบใน PostgreSQL แยก ครอบคลุม Atomic Audit, Rollback, Idempotency และ Stale Revision

ยังไม่ได้รัน SQL นี้หรือบันทึกเปลี่ยนสินค้าบน Supabase ของร้าน และไม่ได้ Deploy Production ต้องทดสอบ Auth/RLS/การบันทึกบน Staging หลัง Review SQL ก่อนใช้งานจริง
