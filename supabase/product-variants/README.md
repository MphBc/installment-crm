# Product Variants — SQL สำหรับ Review เท่านั้น

นี่เป็น Migration ชุดใหม่ ไม่ใช่ไฟล์ 01–05 เดิม ห้ามรันชุดเดิมซ้ำ และไม่มีโค้ดใด Execute SQL ชุดนี้ให้อัตโนมัติ

## ลำดับดำเนินการ

1. สำรองฐานข้อมูลตามกระบวนการของร้าน และทดสอบบน Staging ก่อน กำหนด Maintenance Window สำหรับการเปิด SKU
2. รัน `01_pre_migration_check.sql` ซึ่งอ่าน Catalog เท่านั้น ตรวจ Constraint/RLS/Permission จริงและ Issue Count ทุกตัวต้องเป็นศูนย์ ตรวจ Patch Anchors เป็น true หากไม่ตรงให้หยุด ไม่แทน RPC ทางการเงินทั้ง Function ด้วยต้นฉบับเก่า
3. เลือก UUID ของ Admin Profile ที่ Active/ตั้งรหัสผ่านแล้วจากผล 01 แก้ `REPLACE_WITH_ADMIN_PROFILE_UUID` ใน 02 ให้เป็น UUID นั้น ใช้เพื่อระบุผู้รับผิดชอบใน Audit เท่านั้น ไม่ใช่ Secret Key ไม่สร้าง Admin ใหม่ และไม่อนุมานผู้ดำเนินการเอง
4. Review `02_schema_migration.sql` แล้วจึงรันด้วย SQL Editor Administrator บน Staging ภายใน Transaction เดียว Script บันทึกต้นฉบับ RPC ใน Journal เดิม, เพิ่ม Table/Column/Constraint/RLS, Mapping สินค้าเก่าไปหนึ่ง Variant และเพิ่ม Revision
5. รัน `03_post_migration_check.sql` ทุก Unresolved ต้องเป็นศูนย์ Function อนุญาต Execute เฉพาะ Server ไม่ใช่ Browser ตรวจ Role, Concurrent SKU Allocation, การแยกราคา, การปิด SKU และสัญญาเก่า/การเงินกับ Application จริงก่อนอนุมัติ Production
6. ใช้ Backend/Frontend ที่รองรับ Variant และ Refresh Session/ข้อมูลสินค้า ไม่มี Environment Flag ที่ใช้ข้าม Schema Guard ได้ โค้ดเปิดฟังก์ชันเมื่อ Snapshot RPC คืน `catalog_variant_version=1` และ Table ครบเท่านั้น ห้าม Deploy Production หรือรัน Migration โดยไม่ได้อนุญาตแยก

## Schema ที่เพิ่ม

- `product_variants`: UUID PK, Product UUID FK, SKU, Sequence ต่อ Product, ความจุ, สี, Active, Created At และ Metadata ไม่มี Stock/IMEI/Quantity ในงานนี้
- `products.next_variant_seq`: Counter ที่เพิ่มอย่างเดียว SKU ที่บันทึกแล้วไม่ย้ายตามตำแหน่ง Array
- `product_prices.variant_id`: ผูก UUID กับ Variant ของ Product เดียวกัน เก็บ Price UUID และต้นทุนเดิม ไม่แชร์ราคาระหว่าง SKU
- `contracts.variant_id`, `sku_snapshot`, `capacity_snapshot`, `color_snapshot`: Snapshot/Reference สำหรับสัญญาใหม่ ของเก่ายังคงข้อมูลและ Foreign Key เดิม ไม่เดาสีประวัติจาก Master ปัจจุบัน
- UNIQUE SKU (รวมการเปรียบเทียบไม่สนใจตัวพิมพ์), Product+Sequence, Product+Capacity+Color และ Composite FK ป้องกันราคา/สัญญาอ้าง SKU ข้าม Product

การจัดสรร SKU ใช้ Global Advisory Lock + Revision CAS ใน Commit RPC เดิม Parent Counter และ Variant/Price/Contract/Audit ถูกบันทึกใน Transaction เดียว Database ตรวจ Counter/SKU/FK และไม่ให้เปลี่ยนตัวตนหรือย้ายราคาที่บันทึกแล้ว

## ข้อมูลเก่าและการรันซ้ำ

สินค้าเดิมแต่ละตัวได้ Variant เดียวจากความจุ/สีจริงใน Metadata เดิม UUID ใหม่เป็นค่าคงที่จาก Product UUID เดิม (`md5` ใช้กำหนด ID ไม่ใช่ระบบรักษาความปลอดภัย) SKU เริ่มที่ Product Code เดิมตามด้วย `-01` ไม่มีการเปลี่ยน Product UUID, Price UUID หรือราคาต้นทุนย้อนหลัง

สัญญาเดิมยังเก็บรายละเอียดที่เคยบันทึกไว้ และ Column ใหม่เป็น NULL เพื่อไม่อ้างว่า Master วันนี้คือสี/ความจุในอดีต เมื่อสร้างสัญญาใหม่ต้องเลือก Variant/Price ที่สัมพันธ์กัน Backend และ Database ตรวจ Snapshot ซ้ำ

Journal `crm_product_variants_v1` ทำให้รัน 02 ที่สำเร็จแล้วซ้ำได้โดยไม่สร้าง Variant หรือราคาเพิ่ม ถ้ามี Partial/Custom Schema หรือเคย Rollback จะหยุดให้ Review ไม่ลบหรือ Reset ข้อมูลให้เอง

## Rollback

ใช้ `04_rollback.sql` หลัง Review และตั้ง UUID ผู้ดำเนินการ Script คืน RPC ที่บันทึกไว้ก่อน Migration โดยไม่แตะ Auth/Session Helper และไม่ Reset Revision ไม่ DROP TABLE ไม่ลบธุรกรรม และไม่ลด Counter

Rollback นี้หยุดทันทีหากมีการเปลี่ยน Catalog หรือสร้างสัญญาแบบ Variant แล้ว เพราะการกลับไปโปรแกรมรุ่นเก่าอาจรวมราคา SKU ผิด ต้องวางแผน Reconciliation ที่เก็บข้อมูลทั้งหมดก่อน Seed Table/UUID/FK/RLS ที่เพิ่มไว้ยังถูกเก็บอยู่หลัง Rollback ไม่อ้างว่า Physical Schema ถูกย้อนทุก Column

## ขอบเขตผลตรวจ

ตรวจคอลัมน์จริงแบบ Read-only ผ่าน Supabase OpenAPI แล้วเมื่อ 2026-12-27: ยังมี 13 Tables และยังไม่มี Variant Fields (ดู `docs/product-variants-actual-schema.json`) OpenAPI ไม่ยืนยัน Constraint/RLS/Function Body ทั้งหมด จึงต้องใช้ 01/03 ตรวจ Catalog จริง

ทดสอบการสร้าง Trigger Function ทั้ง 4 และพฤติกรรม Identity/Counter/Price/Contract Guard ด้วย PostgreSQL แบบ WASM (PGlite) ในหน่วยความจำแล้ว รวม Regression ของ Dollar Quote และ CASE ใน IF เครื่องมือทดสอบติดตั้งเฉพาะโฟลเดอร์ชั่วคราว ไม่เพิ่ม Dependency ใน Application

ยังไม่ได้ Execute Migration ทั้งไฟล์หรือทดสอบ Supabase RLS/Concurrent Commit จริง ต้องทำบน Staging ก่อน Production ผล PostgreSQL/WASM เฉพาะ Guard และผล Node/Browser/Transport จำลองไม่ใช่หลักฐานว่า Migration ทั้งชุดผ่านบนฐานจริงแล้ว
