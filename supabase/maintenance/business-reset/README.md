# ล้างข้อมูลธุรกิจทั้งระบบ — Manual เท่านั้น

**เป็นการลบถาวร ไม่ใช่ Soft Delete และไม่ใช่ Migration** ไม่รันอัตโนมัติ ไม่มีคำสั่งลบ Auth User หรือ Drop Schema

ล้าง: สินค้า/SKU/ราคา ลูกค้า สัญญา ธุรกรรม ดอกเบี้ย รายการปรับขาดส่ง เอกสารสัญญาที่สร้าง และ Metadata เอกสารแนบ รวมข้อมูลที่เคย Soft Delete

คงไว้: บัญชี Supabase Auth, Profiles/Role, ตาราง/Function/Trigger/RLS/สิทธิ์, Migration Journal, Audit เดิม, ข้อมูลบริษัท, Running Number ที่ตั้งไว้, ช่องทางชำระเงิน, เทมเพลตสัญญา และนโยบายดอกเบี้ยส่วนกลาง

Audit เดิมยังมี Snapshot ข้อมูลเก่าสำหรับตรวจสอบ ดังนั้นชุดนี้ไม่ใช่การลบข้อมูลส่วนบุคคลออกจากทุกที่ หรือการล้างโปรเจกต์ Supabase ทั้งหมด

## วิธีใช้

1. สำรอง Database และไฟล์ Storage ให้เรียบร้อยก่อน การย้อนกลับหลัง COMMIT ต้องใช้ Backup ไม่ใช่ไฟล์ rollback ของ Migration
2. รัน **01_preview.sql** ใน SQL Editor ตรวจจำนวนข้อมูลที่จะลบและ Admin UUID
3. หยุด Node Backend ทุกตัวที่เชื่อมฐานนี้ ทั้ง Local/Render และปิดหน้าแอปทุกแท็บ เพื่อป้องกันคำขอ/อัปโหลดค้างระหว่างล้าง
4. หาก `storage_objects_to_remove_first` มากกว่า 0 ให้สำรองแล้วลบไฟล์ของ CRM ผ่าน Supabase Storage Dashboard/API ก่อน **ห้าม DELETE storage.objects ด้วย SQL** เพราะไม่ลบ Binary จริง สคริปต์จะหยุดหากพบไฟล์ค้างใน Bucket `customer-attachments` หรือไฟล์ที่เอกสารสัญญาอ้างอิง
5. เปิด **02_clear_business_data.sql** แทน `REPLACE_WITH_ADMIN_PROFILE_UUID` ด้วย Admin UUID จริงจากข้อ 2 และเปลี่ยนค่า Confirmation จาก `REVIEW_ONLY` เป็น `CLEAR_CRM_BUSINESS_DATA` รันทั้งไฟล์เฉพาะเมื่อพร้อมลบจริง
6. ต้องได้ `cleared` ทุกตารางเป็น 0 จากนั้นเริ่ม Backend และ Login ใหม่ เลข Revision เพิ่มต่อจากเดิม ไม่ถูก Reset เป็น 0 ส่วน Customer Running Number คงค่าที่ตั้งไว้และเปลี่ยนภายหลังผ่าน Settings ได้

สคริปต์ไม่ใช้ CASCADE หรือปิด RLS หากมี Table ภายนอกอ้างอิง ตารางขาด Trigger ต่างจากที่คาด หรือเกิดข้อผิดพลาด จะหยุดและ Rollback การเปลี่ยน DB ทั้งชุด (ไฟล์ Storage ที่ลบแยกก่อนหน้าไม่อยู่ใน Transaction นี้)

Financial Guard เดิมไม่อนุญาต TRUNCATE: ชุดนี้พักเฉพาะ `crm_v1_transaction_no_truncate` และ `crm_v1_interest_no_truncate` ภายใน Transaction แล้วเปิดกลับทันที เก็บ Row Guards, FK และ Audit Guard ไว้ ต้องใช้สิทธิ์ SQL Editor เจ้าของฐาน ไม่ใช้ Browser หรือ Service API สำหรับ Reset นี้

โค้ดแอป สูตรการเงิน สิทธิ์เดิม และ Migration ที่ติดตั้งอยู่ไม่เปลี่ยน ไม่มีการล้างฐานจริงระหว่างจัดทำไฟล์นี้
