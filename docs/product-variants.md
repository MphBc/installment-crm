# สินค้าหลายความจุ/สีและราคาแยก SKU

Current customer selection now uses one SKU dropdown, followed by its price tier; separate capacity/color selection described below is superseded by [the lean SKU workflow](lean-customer-workflow.md). Product master multi-select editing remains unchanged.

## การใช้งาน

เพิ่มสินค้ารุ่นหลักครั้งเดียว แล้วพิมพ์ความจุและสี กด Enter หรือ + เพื่อเพิ่ม Chip; กด X เพื่อนำออก ข้อเสนอแนะมาจากข้อมูลสินค้าที่มีจริง ไม่กำหนดตามแบรนด์ ตัดช่องว่างและตรวจซ้ำโดยไม่สนตัวพิมพ์ แต่ไม่บังคับแปลงรูปแบบเดิม เช่น `128GB / WiFi` สินค้าที่ไม่มีความจุหรือสีต้องระบุ Checkbox ของมิตินั้นให้ชัดเจน

ระบบสร้างชุดความจุ × สีใน Draft เลือกไม่สร้างบางชุดได้ ก่อนบันทึกแสดง “กำหนดเมื่อบันทึก” แทนการเดา SKU หลังบันทึกแต่ละชุดมี UUID, SKU และ Sequence คงที่ การสลับลำดับไม่เปลี่ยนรหัส; เพิ่มตัวเลือกสร้างเฉพาะคู่ใหม่ ของที่เคยบันทึกแล้วเก็บไว้และปิดใช้งาน ไม่ลบทิ้งหรือใช้รหัสซ้ำ

เพิ่มราคาได้ทันทีในฟอร์มสินค้าเดิม เลือกตัวเลือกสินค้าใน Popup ราคา (หนึ่ง SKU เลือกอัตโนมัติ หลาย SKU ต้องเลือก) แต่ละ SKU มีหลายราคาและต้นทุนของตัวเอง ไม่มีการแชร์หรือคัดลอกราคา ตารางเดิมเพิ่มคอลัมน์สินค้าแบบชื่อ/ความจุ/สี รวมทุก SKU เรียงความจุ สี และลำดับราคาที่มีอยู่ สูตรต้นทุน กำไร และ Margin ใช้ฟังก์ชันเดิม

หน้าสินค้าแสดงหนึ่งแถวต่อรุ่น ค้นหา SKU/ความจุ/สีได้ เปิดลูกค้า/สัญญาใหม่แล้วเลือก สินค้า → ความจุ → สี → ประเภทราคา เฉพาะชุดที่ Active และมีราคาที่ใช้ได้ สัญญาบันทึกรุ่น ความจุ สี SKU ราคา และต้นทุน ณ วันเปิดสัญญา การแก้ Master ไม่แก้ Snapshot เดิม ภาพสรุปและเอกสารยังใช้ `contract.product_name` และ `contract.details` ซึ่งรวมความจุ/สีที่เลือก ไม่อ่านค่าปัจจุบันของ Master มาทับประวัติ

## โครงสร้างและความถูกต้อง

- `product-variant-core.js`: Helper ร่วม Browser/Server สำหรับ Dedup, Combination, Identity Validation, SKU Allocation และ Snapshot ของตัวเลือก ไม่มีสูตรการเงินใหม่
- `product-variants.js`: ผูกกับ Product Form, Price Popup/Table และ Customer Wizard เดิม จัดการ Draft เท่านั้น ไม่บันทึกธุรกรรมหรือเปิดสิทธิ์เอง
- `server/app.js`: Catalog Mutation เดิมตรวจ Permission/Revision, Normalize Variant และต้นทุนผ่าน Core เดิม Product/Variant/Price/Audit บันทึกร่วมกัน ป้องกัน Double Submit ใน Client และ Concurrent Requests ด้วย Revision CAS ใน Server/RPC
- `server/supabase-mapping.js`: เพิ่ม Mapping ตารางที่ 14 แบบมี Capability Gate ยังคงอ่าน Snapshot 13 ตารางเดิมได้ UUID Product/Price เดิมไม่เปลี่ยน Variant UUID ใช้ UUID ที่สร้างใน Draft และตรวจซ้ำฝั่ง Server; Price ผูก Variant UUID ไม่ใช่ลำดับ Array
- `products.next_variant_seq` และ `product_variants.sequence_no` เป็น Counter เพิ่มอย่างเดียว SKU จาก Product Code + Sequence Backend คำนวณระหว่าง Mutation และ Commit ด้วย RPC เดิมที่มี Advisory Lock/CAS/Idempotency; Unique/Composite FK และ Trigger ใน SQL เป็นข้อจำกัดชั้น Database
- Canonical Variant/Price Fields ตรวจเทียบ Metadata เมื่ออ่าน หากไม่ตรงให้หยุดและรายงาน ไม่ใช้ SQLite/Local Storage แทนฐานจริง ไม่สร้าง Query ต่อ SKU/Contract เพิ่ม ใช้ Snapshot Request เดิม
- Admin เท่านั้นที่แก้ Catalog; Role/Permission เดิม และการตัด Cost Fields สำหรับ Cashier/Viewer ยังใช้ Guard เดิม Payment/Interest/Discount/Financial Ledger ไม่มีการเปลี่ยนสูตร

ค่าที่เพิ่มใน Model: `product.variants[]` (id, sku, sequence, capacity, color, active), `variant_sequence`, `variant_options`, `capacities`, `colors`; `price.variant_id`; `contract.variant_id/sku_snapshot/capacity_snapshot/color_snapshot` รายละเอียดและต้นทุนสัญญาเดิมยังอยู่ ไม่เพิ่ม Stock, IMEI, Quantity หรือระบบคัดลอกราคา

## ฐานจริงและลำดับเปิดใช้

ตรวจ Supabase OpenAPI แบบอ่านอย่างเดียววันที่ 2026-12-27: มี 13 ตาราง แต่ยังไม่มี `product_variants` หรือ Variant Fields ใน Price/Contract รายละเอียดคอลัมน์อยู่ใน [ผลตรวจ Schema](product-variants-actual-schema.json) OpenAPI ไม่ยืนยัน Constraints/RLS/Function Body ทั้งหมด จึงแยก SQL Catalog Check ให้ตรวจใน Staging

เตรียม [SQL สำหรับ Review](../supabase/product-variants/README.md): รัน 01 Pre-check → Review/รัน 02 Migration → 03 Post-check; 04 เป็นแผน Rollback โดยเก็บข้อมูล สคริปต์ชุดใหม่ไม่ใช่ 01–05 เดิม และไม่มีระบบรันอัตโนมัติ ต้องตั้ง UUID ผู้รับผิดชอบจริงใน Audit ก่อนรัน 02/04

Migration เพิ่มตารางที่ 14, Counter, Price FK, Contract Snapshot Fields, Index/Unique/FK/Trigger/RLS และขยาย RPC เดิมเฉพาะส่วน Catalog เก็บ Body เดิมก่อน Patch และหยุดหาก Anchor ไม่ตรง ไม่แทนสูตรการเงินหรือ Auth/Session Function ด้วยต้นฉบับเก่า

สินค้าเก่าได้หนึ่ง Variant จากความจุ/สีเดิม Price UUID เดิมผูกกับ Variant นั้น สัญญาเก่าคง Snapshot/FK เดิมและปล่อย Fields ใหม่เป็น NULL เพราะไม่สามารถเดาสีในอดีตจาก Master วันนี้ได้ Migration ที่สำเร็จแล้วรันซ้ำไม่เพิ่ม Variant/Price ใหม่ ส่วน Rollback ปฏิเสธหากเริ่มใช้ Catalog แบบ Variant แล้ว ต้อง Reconcile โดยไม่ลบข้อมูลก่อน

Feature เปิดเมื่อ Backend Snapshot คืน `catalog_variant_version=1` และตารางครบเท่านั้น ก่อนติดตั้ง SQL ระบบใช้สินค้าแบบเดิม และปฏิเสธ Variant Write อย่างชัดเจน ไม่ทำ Migration ให้เงียบ ๆ ไม่มี Environment Flag สำหรับข้าม Schema Guard ของ Supabase ต้องใช้ Maintenance Window และ Code Version ที่ตรงกันก่อนเปิดใช้จริง

## การทดสอบและข้อจำกัด

- Node: `node --test tests/*.test.cjs tests/*.test.js` (รวม Variant Core, HTTP Catalog, Supabase Adapter จำลอง, Financial/Auth Regression)
- Browser: `node tests/interest-browser.cjs` ทดสอบระบบเดิม; PowerShell `$env:CRM_TEST_PRODUCT_VARIANTS='true'; node tests/interest-browser.cjs` เพิ่ม Variant UI หลัง Regression เดิม ใช้ Edge และ SQLite ชั่วคราวอย่างชัดเจน ไม่ใช้ฐานร้านหรือ Credential จริง
- Mode จำลองทดสอบ SKU/UUID คงที่, Duplicate, Atomic Conflict/Failure, Idempotency/Audit, ราคาแยก, สัญญาเลือก SKU, Snapshot เดิม, Role/Cost Redaction และ Layout/Keyboard ที่ 1440/768/390px ได้ ไม่ใช่หลักฐานว่า PostgreSQL Migration/RLS ผ่าน
- เพิ่มการทดสอบ SQL Guard ทั้ง 4 ด้วย PostgreSQL แบบ WASM (PGlite ติดตั้งชั่วคราว) ผ่านแล้ว รันซ้ำได้ด้วย `CRM_PGLITE_MODULE` ชี้ไปยัง Module ที่ติดตั้ง แล้วเรียก `node --test tests/product-variants-sql.test.cjs` หากไม่กำหนด Module การทดสอบ PostgreSQL ข้อนี้จะ Skip และยังรัน Static Check ตามปกติ
- ยังไม่ได้ Execute Migration ทั้งไฟล์หรือทดสอบ Role/RLS/Concurrent Commit บน Supabase จริง ต้องทดสอบ Staging, Private Storage/สิทธิ์เดิม และ Financial Replay จริงก่อน Production ไม่ Deploy หรือแก้ฐานจริงอัตโนมัติ
- Legacy Bulk Import เดิมยังรับแบบไม่มี Variants เท่านั้น การนำเข้า Variant JSON ถูกปฏิเสธอย่างชัดเจนเพื่อไม่ให้ข้าม Mapping/Schema Guard งานนี้ไม่ได้เพิ่ม Bulk Import รุ่นใหม่
