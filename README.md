# Installment CRM

GitHub Pages + Render: ดู [Deployment Guide](docs/render-deployment.md) — CRUD/AuthยังSQLite ผู้ใช้เลือกSupabaseจึงยังต้องทำadapterและตรวจRLSก่อนเปิดProduction การตั้งURL/Keyไม่ย้ายฐานข้อมูลให้อัตโนมัติ

Repository/Package: `installment-crm` — [ชื่อไฟล์และการเตรียมขึ้น GitHub](docs/repository-guide.md)

Frontend ใช้ HTML/CSS/JavaScript เดิม ส่วนข้อมูลจริงใช้ Node.js + SQLite ไม่มี npm dependency สำหรับ Backend

Supabase Phase1 เพิ่ม SDK/Connection แบบเลือกเรียกใช้ ยังไม่ย้ายข้อมูลหรือเปลี่ยนCRUDเดิม วิธีตั้งค่า.env ตรวจSchema/RLS และรายงานความต่างจากData Dictionaryอยู่ใน [Supabase Integration](docs/supabase-integration.md)

สูตรยอดสุทธิ/เปอร์เซ็นต์ใหม่ และรายงานกำไรรายเครื่องพร้อม Excel อยู่ใน [Contract Financial Summary](docs/contract-financials.md) รายงานต้นทุนและกำไรใช้บัญชี Admin หรือ Manager ตัวชี้วัดยอดสุทธิแยกจากเงินจริงและยอดหนี้เสมอ

Payment Popup ใช้ยอดรับเงินจริงรวมแล้ว ไม่บวกดอกเบี้ย Card เพิ่มอัตโนมัติ ดู [บัญชีดอกเบี้ยค้างรับและภาพสรุป](docs/recorded-interest.md) สัญญา/หนี้เดิมไม่ถูกย้ายหรือจัดสรรเงินย้อนหลัง และข้อมูลทดสอบไม่ใช่การเปิด Policy ร้าน

## เริ่มระบบที่บันทึกข้อมูลถาวร

ทดสอบด้วย Node.js 24.14.0 ซึ่งรองรับ `node:sqlite` ใช้ PowerShell ในโฟลเดอร์โปรเจกต์:

```powershell
$credential = Get-Credential -Message 'สร้างผู้ดูแล Installment CRM (รหัสผ่านอย่างน้อย 4 ตัว)'
$env:CRM_ADMIN_USERNAME = $credential.UserName
$env:CRM_ADMIN_PASSWORD = $credential.GetNetworkCredential().Password
node server.js init-admin
Remove-Item Env:\CRM_ADMIN_PASSWORD
node server.js
```

ชื่อผู้ใช้ใช้ตัวอักษร a–z/A–Z ตัวเลข และ `_ . -` ยาว3–80ตัว ไม่ใช่การใช้บัญชีWindowsอัตโนมัติ

เปิด `http://127.0.0.1:3000` แล้วเข้าสู่ระบบด้วยบัญชีที่สร้าง ฐานข้อมูลเริ่มว่าง ไม่มีบัญชี/รหัสผ่านสำเร็จรูป และดอกเบี้ยเริ่ม Disabled หาก `init-admin` ไม่สำเร็จให้ตรวจข้อความก่อนเริ่ม Server

หากรันซ้ำขณะ Server เดิมยังทำงาน ระบบจะแจ้งให้เปิด URL เดิม หากปิดเครื่องหรือ Process หยุดจนเหลือ server.lock ค้าง ระบบจะตรวจ PID และกู้คืนเฉพาะเมื่อเจ้าของล็อกหยุดแล้ว ไม่ลบล็อกของ Process ที่ยังทำงาน ส่วนข้อความ ExperimentalWarning ของ SQLite เป็นคำเตือนจาก Node ไม่ใช่ข้อผิดพลาดที่ทำให้ Server หยุด

เปิด `index.html` โดยตรงยังเป็น **โหมดตัวอย่าง** ข้อมูลในหน่วยความจำจะหายเมื่อ Reload และเปิด Active ไม่ได้

**หากมีข้อมูลจริงค้างอยู่ในแท็บ Prototype เดิม อย่า Reload หรือปิดแท็บก่อนส่งออกข้อมูล** ดูขั้นตอนย้ายข้อมูลใน [คู่มือระบบดอกเบี้ยและ Backend](docs/production-interest.md)

## ตรวจสอบ

```powershell
node --test tests/transactions.test.js tests/interest-core.test.js tests/interest-server.test.js
node tests/interest-browser.cjs
```

Browser smoke test ใช้ Edge Headless บน Windows และสร้างฐานข้อมูลทดสอบแยก หากใช้ Chromium ที่ติดตั้งตำแหน่งอื่น ให้ระบุ `CRM_BROWSER_PATH` ไม่ใช้ฐานข้อมูลร้าน

คู่มือ [Policy / สิทธิ์ / Migration / Backup / Restore / การเปิด Active](docs/production-interest.md), [รายการทดสอบ](docs/interest-test-matrix.md), [ข้อกำหนด](docs/requirements.md), [โครงสร้าง](docs/architecture.md) และ [บันทึกการเปลี่ยนแปลง](docs/changes.md)

งาน Contract Center/Document Generator ที่พักไว้ยังไม่ถือว่าเสร็จ การเพิ่ม Backend ครั้งนี้ไม่ใช่การอนุมัติข้อความหนังสือยินยอมหรืออัตราดอกเบี้ยจริงของร้าน
