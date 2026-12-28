# Searchable Dropdown และรูปสินค้า

Current customer selection now uses one SKU dropdown, followed by its price tier; separate capacity/color selection described below is superseded by [the lean SKU workflow](lean-customer-workflow.md). Product master multi-select editing remains unchanged.

## หน้าจอและพฤติกรรม

| ส่วน | ก่อน | หลัง |
|---|---|---|
| เพิ่มลูกค้า/เปิดสัญญา | Native Select สินค้า/ราคา/ความจุ/สี | ค้นหาภายใน Dropdown, Thumbnail, Keyboard, X ล้างค่า และแบ่งแสดงครั้งละ 50 ตัวเลือก |
| สัญชาติ (เพิ่ม/แก้ไขลูกค้า) | ช่องข้อความ | ค้นหาตัวเลือกมาตรฐานจาก Intl.DisplayNames ของ Browser รวมค่าประวัติเดิม; ไม่สร้างค่าจากข้อความค้นหา |
| จังหวัด/อำเภอ/ตำบล | ไม่มีฟิลด์เหล่านี้ในฟอร์มปัจจุบัน | ไม่เพิ่มฟิลด์หรือระบบที่อยู่ใหม่ |
| ประเภทผ่อน/รอบส่งยอด/สถานะ | Native Select | คงเดิม |
| หน้าสินค้า | Thumbnail เฉพาะสินค้ามีรูป | 48px ข้างชื่อ มี Placeholder/Contain และโหลด Thumbnail แบบ Lazy |
| เพิ่ม/แก้ไขสินค้า | Upload หลายรูป/Preview/ลบ | ใช้ฟังก์ชันเดิม เพิ่ม Upload รูปเฉพาะสีแบบ Optional ใช้ร่วมทุกความจุ |
| เพิ่มลูกค้า/เปิดสัญญา | ไม่มีรูปที่เลือก | รูปเล็กใต้ช่องสินค้า เปลี่ยนตามสี และล้างเมื่อเปลี่ยนสินค้า |
| รายละเอียดลูกค้า | Contract Card ไม่มีรูป | รูปข้างข้อมูลแต่ละสัญญา โดยใช้ Product ID และ Color Snapshot ที่บันทึกไว้ |
| Payment/Summary/Transactions/Reports/Documents/Customer List | ไม่มีรูปสินค้า | คงเดิม ไม่เพิ่มรูป |

ค้นหาแบบหลายคำ Partial Match ไม่สนตัวพิมพ์ ไทย/อังกฤษ สินค้าค้นจาก Code, SKU, Brand, Name, Model, Capacity, Color; ไม่โหลด Catalog ใหม่ขณะพิมพ์ คง Native Select/Value/Onchange/Validation เดิมภายใน Component และใช้ UUID จริงในช่องความจุ/สีที่เลือกจาก Variant สินค้า/ราคาคง ID เดิมตาม Adapter ส่วนสัญชาติยังเก็บข้อความตาม Data Model เดิม ไม่สร้าง ID สมมติหรือเปลี่ยนข้อมูลเก่า

Popover วางใต้ body แบบ Fixed จัดตำแหน่งตามพื้นที่เหนือ/ใต้ช่องกรอก จึงไม่ถูก Overflow ของ Modal ตัด มี Max Height และ Scroll ภายใน ใช้ Combobox/Listbox/Active Descendant, Keyboard และ Focus Ring เดิม กด Escape ปิด Dropdown ก่อนปิด Modal ปุ่ม X ล้างและเรียก Dependent Handler เดิม

หน้าต่างแก้ไขลูกค้าไม่มีฟังก์ชันเปลี่ยนสินค้า/Price Snapshot ของสัญญาเดิม จึงเพิ่ม Searchable เฉพาะสัญชาติที่แก้ไขได้ ไม่เปิดการเปลี่ยน SKU ย้อนหลัง Product/Capacity/Color/Price Search ใช้ใน Wizard เพิ่มลูกค้า/เปิดสัญญา

## รูปภาพที่ระบบใช้จริง

Source Code เดิมสร้าง Blob URL จาก File Input แล้ว backendProductForStorage แปลงเป็น Data URL บันทึกใน product.images และ JSON Metadata ผ่าน Catalog Mutation เดิม Supabase Adapter เก็บใน products.images และ products.metadata.crm.model; **ไม่ได้ใช้ Supabase Storage Bucket สำหรับรูปสินค้าในเส้นทางนี้** SQLite ใช้เฉพาะโหมดที่กำหนดอย่างชัดเจน/ฐานทดสอบ ไม่ใช้เป็น Fallback

งานนี้เก็บต้นฉบับเดิมไว้ ไม่แปลงหรืออัปโหลดไฟล์เก่าซ้ำ เพิ่ม `product.color_images: [{color,image}]` ใน Metadata เดิม ไม่มีรูปแยกต่อความจุ ไม่มี Image Snapshot ใหม่ในสัญญา ไม่มีการเปลี่ยน Snapshot การเงิน/รุ่น/สีเก่า รูปแสดงเป็นภาพอ้างอิงจาก Master ปัจจุบันที่ตรง Product/Color ของสัญญา ไม่อ้างว่าเป็นหลักฐานภาพถ่าย ณ วันเปิดสัญญา

Public State ส่งเฉพาะ `/api/product-images/<content-hash>` แทน Base64 ต้นฉบับ Backend ย้อน Reference กลับเป็นข้อมูลเดิมเฉพาะรูปของสินค้านั้นก่อนบันทึก ไม่เขียน URL ชั่วคราวทับต้นฉบับ Audit/Atomic Catalog/Revision เดิมยังทำงาน ไม่มีการลบไฟล์ Storage หรือไล่ลบรูปจาก Audit/Snapshot

Endpoint รูปต้องผ่าน Session/Profile/Role เดิม ตอบ Thumbnail ไม่เกิน 96×96 เป็น WebP; `?size=original` ใช้เฉพาะเมื่อเปิดดูรูปใหญ่ เพิ่ม **Sharp 0.35.6 ฝั่ง Server** เพื่อ Resize รูปเดิมและตรวจไฟล์ โดยไม่เพิ่ม Library ใน Browser ดู [Resize API](https://sharp.pixelplumbing.com/api-resize/)

ตรวจ MIME/Signature/ขนาดไม่เกิน 5 MB และ Decode ด้วย Pixel Limit 16 ล้านพิกเซลสำหรับรูปใหม่ ไม่รับ SVG หรือให้ Server Fetch URL ภายนอก รูปเก่าที่ไม่สามารถ Decode ได้แสดง Placeholder ไม่สร้าง Broken Image หรือแก้ข้อมูลให้เงียบ ๆ

Server ใช้ Cache รูปอ้างอิงแบบจำกัด 64 MB และ Promise เดียวต่อ Thumbnail; Cache Hit ตรวจสิทธิ์ใหม่โดยไม่โหลด Catalog Snapshot อีกรอบ Cache Miss อ่าน Snapshot ที่ได้รับสิทธิ์แล้วเพื่อหารูป ไม่ Query แยกต่อ SKU รูปทุกสีของทุกความจุใช้ Hash/Cache ร่วมกัน Browser Fetch รูปพร้อม Bearer ผ่าน API เดิม (รองรับ Cross Origin ที่ตั้งไว้), รวม Request ซ้ำ, Lazy Load และ Revoke Object URL เมื่อออกจากหน้า Blob รูปใหม่ที่ยกเลิก/ลบออกจาก Draft ถูก Revoke ตามเดิม

ข้อจำกัด: Architecture เดิมยังอ่าน Catalog Snapshot รวมจาก Supabase และต้นฉบับยังอยู่ใน JSON ไม่ใช่ระบบจัดเก็บไฟล์สำหรับ Catalog ขนาดใหญ่มาก Server Resize ลดข้อมูลที่ส่งเข้า Browser แต่ไม่ลดขนาดฐานหรือ RPC Snapshot เดิม การย้ายไป Storage/Paginated Catalog เป็นงานแยกและต้อง Review ก่อน ไม่ได้ทำ Migration เงียบ ๆ ในงานนี้

## ไฟล์และการเปิดใช้

- เพิ่ม `searchable-dropdown.js`, `product-images.js`, `server/product-images.js`
- แก้ `index.html`, `ui-theme.css`, `crm.js`, `backend-client.js`, `product-variants.js`, `contract-financial-ui.js`, `server/app.js`
- เพิ่ม Sharp ใน `package.json/package-lock.json` รัน `npm ci` เมื่อดึงโค้ดไปเครื่องอื่น/Build Backend ไม่มี Environment Variable ใหม่
- เพิ่ม `tests/product-images.test.cjs`, `tests/searchable-images-browser.cjs` และทดสอบรูปผ่าน Supabase Transport จำลองใน `tests/supabase-backend.test.cjs`; ใช้ Browser Runner เดิม
- **ไม่ต้องรัน SQL เพิ่มสำหรับงานนี้** ใช้ Metadata เดิม ไม่เปลี่ยน Schema/RPC/RLS/Storage Permission การเปิด SKU ยังมีเงื่อนไข Migration ของ Product Variants ชุดก่อนหน้าแยกกัน
- รีสตาร์ท Node Server เพื่อโหลด Static Allowlist/Endpoint ใหม่ แล้ว Refresh Browser ไม่ Deploy Production ให้อัตโนมัติ

ผลทดสอบแยกฐานทดสอบในเครื่อง/Supabase Transport จำลองออกจากฐานจริง ไม่มีการ Upload รูปหรือแก้ข้อมูลร้านเพื่อทดสอบ การใช้งานบน Supabase/Render จริงและ Catalog ขนาดใหญ่มากยังต้องตรวจใน Staging
