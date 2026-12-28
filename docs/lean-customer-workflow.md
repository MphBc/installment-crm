# เพิ่มลูกค้า/สัญญา: เลือก SKU ครั้งเดียว

Step ข้อมูลสินค้าผ่อนของ Wizard 4 ขั้นตอนเดิมเปลี่ยนเป็น สินค้า/SKU → รายการราคา → สรุปอัตโนมัติ → เงื่อนไขผ่อน

สินค้ามี Variant ใช้ UUID ของ Variant เป็น Value แต่ละตัวเลือกมีรูปเฉพาะสีหรือรูปหลัก ชื่อรุ่น SKU ความจุและสี ค้นด้วย Product Code/SKU/Brand/Model/Capacity/Color ได้ใน Searchable Dropdown เดิม ไม่สร้าง SKU ใหม่ ไม่แสดง Parent เป็นรายการซ้ำ หากเป็นข้อมูลเก่าไม่มี Variant ใช้ Product ID เดิม ไม่เดาหรือสร้าง Variant ให้ใน Wizard

SKU ที่ถูกปิดใช้งานหรือสินค้าที่ Business Logic เดิมไม่อนุญาตไม่แสดง ตัวที่ Active แต่ไม่มีราคาแสดงคำเตือนและไม่ให้ผ่าน Step การเลือก Product ใช้เกณฑ์ความพร้อมเดิม (เช่นไม่เปิดสัญญากับ Sold/Cancelled) ไม่เพิ่มกฎ Stock/Reservation ใหม่

แสดงเฉพาะราคา Active ของ SKU ที่เลือก ราคาเดียว Auto Select หลายราคาต้องเลือกเอง ล้างค่าที่ไม่สัมพันธ์เมื่อเปลี่ยน SKU ข้อมูลชื่อ รายละเอียด SKU ราคา Cost Breakdown ดึงจาก Product/Price เดิม ไม่แสดงต้นทุนในฟอร์มทั่วไป การแก้ราคาขายยังใช้สิทธิ์สร้างสัญญา payments เดิม ไม่เพิ่มสิทธิ์ให้ Role ใด

Layout Desktop 2 คอลัมน์: สินค้า/ราคา, Summary เต็มแถว, ราคาตามสัญญา/ส่วนต่าง, ประเภทผ่อน/วันเริ่ม, รอบส่งยอด/ขั้นต่ำ Mobile เป็น 1 คอลัมน์ Summary ใช้รูป 60px/56px และราคาตั้งต้นขวามือ Native Inputs productDetails/contractBasePrice ยังคงไว้แต่ซ่อนเพื่อให้สูตร/บันทึกเดิมใช้ค่าได้ ไม่มี Dropdown ความจุ/สีให้เลือกซ้ำ

## การเปลี่ยนค่าและข้อมูลเปลี่ยนระหว่างบันทึก

- ถ้าแก้ราคาตามสัญญาจาก Default แล้ว เปลี่ยน SKU/ราคาใหม่ต้องยืนยันก่อนแทนค่า หากยกเลิกคืน SKU/ราคา/ยอดเดิม ไม่ล้างข้อมูลลูกค้าหรือเงื่อนไขผ่อน
- กลับ Step ไม่ Reset และไม่เรียก API เพิ่ม
- เมื่อ Revision เปลี่ยนระหว่างบันทึก ใช้การโหลด State เดิมเพื่อเปรียบเทียบ Quote หากสินค้า/ราคา/ต้นทุนที่มีสิทธิ์ดูไม่ตรง จะหยุดบันทึก ย้ายกลับ Step 2 อัปเดตข้อมูลอ้างอิงใหม่ แต่คงราคาขายที่กรอกและเงื่อนไขเดิมเพื่อให้ตรวจสอบก่อนยืนยันใหม่ ไม่เปลี่ยนราคาขายให้เงียบ ๆ
- การชน Running Number ที่ Quote ไม่เปลี่ยนยังใช้ Retry เดิม การกดซ้ำยังใช้ Guard/Atomic Catalog/Idempotency เดิม ไม่มีการบันทึกครึ่งรายการ

## Snapshot / Backend

`customerProductSelection` เป็น Helper กลางของ UI แยก Product/Variant จาก Value จริง ใช้ร่วมกับ Save, Image, Summary และ Tier Filter ฝั่ง Backend ใช้ Product/Price ของ Request Snapshot ที่ได้รับสิทธิ์ ตรวจ Variant/Tier/ราคา Active และกำหนด Cost Snapshot จากข้อมูล Server

เพิ่ม `brand_snapshot` และ `model_snapshot` เฉพาะสัญญาใหม่ใน Metadata JSON เดิม ฝั่ง Server กำหนดค่าเองและห้ามแก้ย้อนหลัง รักษา Product/Variant/SKU/Price/Name/Capacity/Color/Sale/Cost/Calendar Snapshot เดิม ไม่เพิ่ม SQL Column และไม่ Backfill สัญญาเก่าจาก Master ปัจจุบัน

ไฟล์หลัก: crm.js, customer-wizard.js, product-variants.js, searchable-dropdown.js, product-images.js, product-variant-core.js, backend-client.js, server/app.js, index.html, ui-theme.css ใช้ Component เดิมและลดส่วนแยก Capacity/Color ของ Wizard ไม่เพิ่ม Dependency/Schema/RPC/RLS

ทดสอบ Browser การสร้างลูกค้า/สัญญาจริงบนฐานชั่วคราว, ราคาเดียว/หลายราคา/ไม่มีราคา, ยกเลิกเปลี่ยน Custom Price, Master Price เปลี่ยนระหว่างบันทึก, ไม่เกิด Write ก่อน Review, Snapshot ถูกต้อง, Double Submit, กลับ Step และ 1440/768/390px การทดสอบ Supabase Adapter ใช้ Transport จำลอง ไม่ใช่การเปลี่ยนข้อมูลร้าน ไม่มี Migration หรือ Deploy อัตโนมัติ
