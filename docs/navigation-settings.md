# Navigation และ Settings — 2026-12-26

## ก่อนและหลัง

จาก Source เดิม Sidebar มี 7 เมนูอยู่แล้ว ผู้ใช้และ Audit อยู่ภายใน Settings แต่ยังรวมเป็นพื้นที่ยาวร่วมกับแบบฟอร์มอื่น

| ก่อน | หลัง | Page ID เดิม |
|---|---|---|
| Dashboard | ภาพรวม | dashboard |
| สินค้า | สินค้า | products |
| ลูกค้า | ลูกค้า | customers |
| สัญญาผ่อน | สัญญาผ่อน | contracts |
| การชำระเงิน | ธุรกรรม | payments |
| รายงาน | รายงานการเงิน | reports |
| ตั้งค่า | ตั้งค่า | settings |

โครงสร้างใหม่:

```text
ภาพรวม
จัดการข้อมูล
  สินค้า
  ลูกค้า
  สัญญาผ่อน
การเงิน
  ธุรกรรม
  รายงานการเงิน
ตั้งค่า
```

Route, data-page, Page ID และกลไก Active/aria-current, Sidebar Collapse และ Mobile Drawer เดิมยังอยู่ ไม่มี Redirect หรือ URL ใหม่ที่ต้องตั้งค่า ชื่อหน้าและ Browser Title ใช้ชื่อใหม่ รายละเอียดลูกค้า/สัญญายังผูก Active Menu กับเมนูแม่เดิม

## Settings

หน้าแรกเป็นรายการพร้อม Icon และ Chevron แยกสองกลุ่ม เมื่อเลือกจะแสดง Subview ภายในหน้า settings เดิม มี Breadcrumb/ย้อนกลับและคืน Keyboard Focus ให้รายการเดิม ไม่สร้างหน้าและฟอร์มซ้ำ

| กลุ่ม | รายการ | Permission เดิม |
|---|---|---|
| ตั้งค่าทั่วไป | ข้อมูลบริษัท | catalog |
| ตั้งค่าทั่วไป | รหัสลูกค้า / Running Number | catalog และการบันทึกยังตรวจ Admin เดิม |
| ตั้งค่าทั่วไป | ช่องทางการชำระเงิน | payments |
| ตั้งค่าทั่วไป | เทมเพลตสัญญา | catalog |
| จัดการระบบ | จัดการผู้ใช้งาน | users |
| จัดการระบบ | ประวัติการใช้งาน | edit ตาม Audit API เดิม |
| จัดการระบบ | สำรองและย้ายข้อมูล | backup และข้อจำกัด Import เดิม |

ยังไม่มี Module แก้ Permission Matrix แยกต่างหาก จึงไม่สร้างเมนู “สิทธิ์การใช้งาน” ที่ใช้งานไม่ได้ การเลือก Role ตอนสร้างผู้ใช้ยังอยู่ในแบบฟอร์มจัดการผู้ใช้เดิม ไม่เพิ่มสิทธิ์ให้ Role ใด

ข้อมูลบริษัทเดิมมีเพียงช่องชื่อร้านที่ยังไม่บันทึก รอบนี้เชื่อมช่องเดิมกับ `GET/POST /api/settings` และ JSON Key `public_settings['app.company_name']` ของระบบเดิม เก็บค่าอื่นร่วมกันโดยไม่ลบทิ้ง ตรวจ Revision/ความยาวและใช้ Audit/Atomic Mutation เดิม ไม่เพิ่ม Table หรือ Field ใน Schema และไม่แก้ Snapshot ของสัญญาหรือเอกสารย้อนหลัง ค่ารอบ/ขั้นต่ำตัวอย่างที่ไม่มี Handler ถูกนำออกเฉพาะ UI ไม่เปลี่ยนค่าเริ่มต้นของสัญญาจริง

ช่องทางการชำระเงินใช้ `addPaymentMethod` และ API Catalog เดิม รอผลบันทึกก่อนแจ้งสำเร็จ หากล้มเหลวใช้ Error/Rollback เดิม การเพิ่มช่องทางส่งเฉพาะ payment_methods จึงไม่ต้องขอ catalog เพื่อส่ง Products ที่ไม่ได้แก้ไข

`crm.settingsSection` ใน Session Storage เป็นเพียงสถานะหน้าจอสำหรับ Refresh ต้องผ่าน Permission ก่อน Restore ข้อมูลธุรกิจยังอยู่ใน Backend เดิม ไม่มี Local Storage Database Fallback

## Role-Based Navigation

Backend ส่ง Permission ของผู้ใช้ใน Session Response จาก `Auth.has` และ Matrix เดิม Frontend ใช้ `backendCan` ชุดเดียว ไม่คัดลอก Matrix มาอีกชุด

| สิ่งที่แสดง | Admin | Manager | Cashier | Viewer |
|---|---|---|---|---|
| ภาพรวม/สินค้า/ลูกค้า/สัญญา/ธุรกรรม แบบอ่าน | ได้ | ได้ | ได้ | ได้ |
| รายงานการเงิน | ได้ | ได้ | ไม่ได้ | ไม่ได้ |
| ข้อมูลบริษัท/รหัสลูกค้า/เทมเพลต/Backup | ได้ | ไม่ได้ | ไม่ได้ | ไม่ได้ |
| เพิ่มช่องทางการชำระเงิน | ได้ | ได้ | ได้ | ไม่ได้ |
| ผู้ใช้งาน | ได้ | ไม่ได้ | ไม่ได้ | ไม่ได้ |
| Audit | ได้ | ได้ | ไม่ได้ | ไม่ได้ |

Viewer ไม่มีรายการ Settings ที่มีสิทธิ์ จึงซ่อน Settings ด้วย จำนวนเมนูหลักคือ 7/7/6/5 ตามลำดับ รายการสินค้า/ลูกค้า/สัญญายังอ่านได้ตาม read แต่ปุ่มสร้างที่เกี่ยวข้องใช้ Permission สำหรับเขียนเดิม

การเรียก go หรือ Settings Subview โดยตรงไม่ผ่าน Guard จะไม่เปลี่ยนหน้า Backend ยังคงตรวจ Active Profile/สิทธิ์ทุก Request และตอบ 403/401 ตามเดิม การซ่อนเมนูไม่แทน Authorization ไม่มีการเปลี่ยน RLS, RPC, Schema หรือ Session Policy

## หน้าที่ของแต่ละหน้า

- ภาพรวม: เงินสดวันนี้ ลูกค้าที่ครบกำหนด/ขาดส่ง สัญญาที่ดำเนินการ งานติดตาม และผู้ถึงเกณฑ์รับเครื่อง ไม่รวมกราฟรายได้/ต้นทุน/กำไรซ้ำ ใช้ installmentState และยอดเงินเดิม เกณฑ์รับเครื่องใช้ helper จาก PaymentBehaviorCore ตาม Policy ที่บันทึกไว้ ถ้าไม่กำหนดจะแสดงว่าไม่ทราบ ไม่เดา 30% จากชื่อประเภทผ่อน
- ธุรกรรม: KPI เงินสด/จำนวนและตารางเป็นหลัก ใช้ Central Transaction Display/Actions เดียวกับประวัติ รองรับรายการรับเงิน ดอกเบี้ยที่บันทึกหนี้ ส่วนลด/โปรโมชั่น และยกเว้นดอกเบี้ย พร้อม Filter และรายการแก้/ยกเลิกเดิม ไม่บันทึก Row เพิ่มหรือถือดอกเบี้ยที่ตั้งหนี้เป็นเงินสด
- รายงานการเงิน: Compact Financial Dashboard เดิม ตัวกรองช่วงเวลา, KPI, กราฟและ Export ไม่เพิ่มปุ่มแก้/ลบธุรกรรม

## การตรวจสอบ

ไฟล์ Source ที่เปลี่ยนในงานนี้: `index.html`, `ui-theme.css`, `crm.js`, `backend-client.js`, `customer-payments.js`, `contract-financial-ui.js`, `payment-behavior-core.js`, `financial-dashboard.js`, `server/auth.js`, `server/app.js`

Tests เพิ่ม `tests/navigation.test.cjs` และ `tests/navigation-browser.cjs` พร้อมปรับตัวเรียก Browser Regression และการเข้าหน้า Running Number/Focus ตาม Subview ใหม่ อัปเดต `docs/requirements.md`, `docs/architecture.md`, `docs/changes.md` และเอกสารฉบับนี้

ผ่าน Node Regression 225 กรณี รวม Matrix/Role/Company Validation/Revision และการปฏิเสธ Disabled Account ผ่าน Local HTTP

Browser Tests ใช้ Backend และบัญชีทดสอบจริงแบบแยก: ตรวจเมนู 7 รายการ, ชื่อ/กลุ่ม/Active State, Settings ทุก Subview และ Keyboard Back Focus, บันทึกชื่อบริษัท/ช่องทาง, Admin/Manager/Cashier/Viewer, Direct Navigation Guard, Refresh แล้วคืน Settings ย่อย, Sidebar ย่อ/ขยายและ Mobile Drawer ที่ 1440/768/390px รวม Payment/Transaction Summary/Edit/Void/Behavior Regression และ Session F5/New Tab/Browser Restart/Logout/Disabled เดิม

การทดสอบ Supabase ใช้ Transport จำลอง ไม่สร้างผู้ใช้หรือเปลี่ยนข้อมูลร้านจริง ไม่มี Migration หรือ Deploy Production งานนี้ต้อง Restart Local Node หลังอัปเดต Backend เพื่อให้ Session Response มี Permission Metadata รุ่นใหม่

Restart Server ของ Workspace บน `http://127.0.0.1:3000/` ให้แล้ว ตรวจหลังเปิดได้ Health/Supabase database ok, ไฟล์ Navigation/Report 200 และคำขอ Settings/Users/Audit ที่ไม่ Login ยังได้ 401 ให้ Hard Refresh หน้าเดิมเพื่อโหลด UI/Permission ใหม่
