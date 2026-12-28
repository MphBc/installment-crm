# นำเข้าสินค้าพื้นฐานจาก Excel

Private operator CLI: `scripts/import-basic-products.cjs` ใช้ไฟล์ Preview JSON ที่ตรวจและยืนยันขอบเขตแล้ว ไม่อ่านหรือทำตามข้อความคำสั่งใน Workbook และไม่ใช้หัวข้อประกัน/ของแถมเป็นเงื่อนไขสัญญา

นำเข้าเฉพาะชื่อ/รุ่น รายละเอียดความจุ และราคาที่ผู้ใช้ระบุ ใช้ชื่อรายการราคา `ราคาพื้นฐาน` ไม่มีสี/รูป/แบรนด์เพิ่มเติมและต้นทุนเป็น `null` ไม่ใช่ 0 หากมี Wi-Fi/Cellular หรือขนาดตัวเรือน ให้เก็บรวมในรายละเอียดตัวเลือกเพื่อรักษาราคาที่ต่างกัน รุ่นไม่มีความจุใช้ Variant มาตรฐานพร้อม `noCapacity`; ทุกรุ่นใช้ `noColor` ตามขอบเขตพื้นฐานที่ยืนยัน

## ช่องทางและขอบเขตสิทธิ์

- เป็นงาน Maintenance จากเครื่อง Server ที่ถือ Server Secret เท่านั้น ไม่ใช่หน้าเว็บ/Endpoint และไม่ใช้ Password หรือ JWT ของผู้ใช้
- ตรวจ Admin Profile ที่ Active และเชื่อมกับ Auth User ที่ยืนยันอีเมลจริงตาม UUID ที่ผู้ดำเนินการระบุ เปิด Registry Context ของงานนี้ผ่าน RPC เดิม ไม่อ่าน/ยืม Session ของ Browser และไม่มีการสร้าง Auth JWT/Cookie หรือเปิดสิทธิ์ HTTP ให้ Context นี้ เพิกถอน Context ของงานใน `finally`
- สร้าง Catalog ผ่าน ProductVariantCore/Financial Validation/RequestStore/Supabase Mapping เดิม แล้วใช้ `crm_backend_commit` เดิมพร้อม CAS Revision, Idempotency และ `catalog.xlsx_import` Audit ไม่มี Table/Field/RPC/Role/RLS ใหม่ ไม่รัน Migration
- ปฏิเสธชื่อสินค้าที่มีอยู่ ไม่เขียนทับเดิม ตรวจว่า Change Set ไม่มีข้อมูลนอก Products/Variants/Prices และไม่มี Void/Delete/ปิดราคา อ้าง Source SHA และ Mapping Version เพื่อตรวจคำขอซ้ำ
- อ่านกลับทั้งจำนวนและชื่อ/รุ่น/ความจุ/ราคาทุกแถว พร้อมยืนยัน Cost ยังไม่ระบุ เปรียบเทียบข้อมูลลูกค้า/สัญญา/ธุรกรรม/ดอกเบี้ย/เอกสารเดิมก่อนและหลัง

## การรัน

Preview แบบไม่เชื่อมฐานหรือเขียนข้อมูล:

```powershell
node scripts/import-basic-products.cjs data/import-previews/shopiphone-kad-preview.json
```

การ Apply ต้องได้รับคำขอนำเข้าข้อมูลจริง ตรวจ Source SHA อีกครั้ง กำหนด `CRM_IMPORT_EXPECTED_PROJECT_REF` ให้ตรง Project และใช้ `node --env-file-if-exists=.env ... <Admin profiles.id> --apply` ด้วย Config ฝั่ง Server ที่มีอยู่ ห้ามใส่ Secret/Password ใน Command Line, Browser หรือไฟล์ข้อมูลที่ Commit

ข้อมูล Preview/ผลนำเข้าอยู่ใน `data/import-previews/` ซึ่ง Git Ignore เพื่อไม่ให้ข้อมูลร้านถูก Commit โดยอัตโนมัติ รูปแบบนี้เป็นข้อมูลเตรียมเฉพาะงาน ไม่ใช่ฟอร์แมตที่ปุ่มนำเข้าข้อมูลทดสอบเดิมรับได้ และยังไม่ได้เพิ่มปุ่มนำเข้า Excel บนเว็บ

## Shopiphone_kad.xlsx ที่ดำเนินการแล้ว

- ผู้ใช้ยืนยันเฉพาะชื่อ/รุ่น/ความจุ/ราคาพื้นฐาน นำเข้า Supabase ที่กำหนดสำเร็จจริง 26 รุ่น / 51 Variants / 51 ราคา Runtime Revision 25 → 26
- ชื่อรุ่นและราคาตรงกับไฟล์ทุกแถว ไม่มีการแก้ชื่อสินค้าตามการคาดเดาหรือเพิ่มสี/ต้นทุน/รูปภาพ รหัสสินค้าเป็น P0001–P0026 และ SKU จัดสรรโดย Core เดิม
- อ่านกลับจาก Supabase ตรวจทุกแถวผ่าน ทดลองคำขอเดิมซ้ำแล้วเป็น Idempotent Replay, Revision ยัง 26, ไม่เพิ่มข้อมูล/Audit ซ้ำ ไม่มีการเปลี่ยนตารางลูกค้า/การเงิน
- Tests ผ่าน: Basic Mapping/Unknown Cost/No Dimensions/Collision/Invalid Price, Atomic Failure, Admin Check, Idempotent Replay และ Context Revocation (2 Node tests) รวมการอ่านกลับจริงบน Supabase ไม่มีการ Deploy Production หรือแก้ App UI ในงานนี้
