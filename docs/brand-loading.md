# Brand Loading — Future AK One

## เปลี่ยน Logo

1. วางไฟล์ PNG, SVG หรือ WebP ที่เชื่อถือได้ใน `assets/brand/` เช่น `assets/brand/logo.svg`
2. แก้ `brandLogoUrl` ใน `frontend-config.js`:

```js
brandLogoUrl: 'assets/brand/logo.svg',
```

ใช้ไฟล์จาก Origin เดียวกับหน้าเว็บ ไม่ใส่ Query หรือ Hash หากค่าว่าง รูปไม่ถูกต้อง หรือโหลดไม่สำเร็จ จะแสดง F อัตโนมัติ รูปอยู่ในกรอบ 64px และใช้ `object-fit: contain` ไม่ต้องปรับ Layout เมื่อเปลี่ยนไฟล์ ไม่ต้องเพิ่ม Environment Variable

Node Server อนุญาตรูปเฉพาะใน `assets/brand/` ตามนามสกุลข้างต้น หาก Server ยังรันโค้ดรุ่นก่อนแก้ ต้อง Restart เพื่อใช้ Static Route ที่อัปเดต

## พฤติกรรม

- แสดงตั้งแต่ HTML แรก ระหว่าง Restore Session และเตรียมข้อมูลเริ่มต้น โดยซ่อน Login และทำให้ Application เป็น `inert`
- ใช้ `BrandLoading.show()`, `.hide()` และ `.error(message)` ใน `backend-client.js` ครอบ Bootstrap เดิม ไม่ครอบทุก API Request
- เมื่อ Session ถูกต้องและ Hydrate เสร็จ ซ่อนทันทีและคืนหน้าปัจจุบันตามกลไกเดิม ไม่มีเวลารอขั้นต่ำ การโหลด Logo ไม่กีดขวางขั้นตอนนี้
- จำกัดเวลารอ Network ของ Bootstrap/Refresh ที่ 20 วินาที เมื่อผิดพลาดแสดงข้อความและปุ่มลองอีกครั้ง ไม่ล้าง Session เพราะ Network Error ชั่วคราว Session ที่หมดอายุจริงหรือบัญชีถูกระงับยังใช้ Guard เดิม
- ใช้ Design Tokens เดิม พื้นขาวและสีม่วง รองรับ `prefers-reduced-motion` ไม่มีเปอร์เซ็นต์จำลอง

## ผลทดสอบ

PASS: Node Regression 214 กรณี และ Browser Tests บน Local HTTP ด้วย Edge ที่ 1440×900, 768×1024 และ 390×844 ครอบคลุม Logo สามรูปแบบ, F Fallback, Reduced Motion, Network/Timeout/Retry, Session Restore และไม่ใช้ Fullscreen Loading กับ API ทั่วไป ชุด Session, Forgot Password, Invite/Recovery และ Payment/Transaction Summary เดิมผ่าน

Browser Session Tests ใช้ Supabase Transport จำลอง ไม่ได้ทดสอบบัญชีจริงบน Supabase หรือ Deploy ไป Render ในงานนี้ ไม่มีการเปลี่ยน Schema, สูตรการเงิน หรือ Auth Policy
