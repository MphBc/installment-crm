# Repository Guide

ชื่อ Repository / Package มาตรฐาน: `installment-crm` ชื่อแสดงผล: `Installment CRM`

เมื่อ Clone เครื่องใหม่สามารถใช้ชื่อโฟลเดอร์ `installment-crm` ได้ Source ใช้ relative paths ไม่ต้องตั้งชื่อโฟลเดอร์ภาษาไทยตามเครื่องเดิม งานนี้ไม่ได้ย้ายหรือเปลี่ยนชื่อโฟลเดอร์ Workspace ที่กำลังเปิดอยู่

## ชื่อไฟล์

- ใช้ภาษาอังกฤษ ตัวพิมพ์เล็ก คั่นคำด้วยขีด เช่น `customer-payments.js`, `supabase-client.js`
- Browser/shared modules ใช้ `.js`; Node-only utilities ใช้ `.cjs`; tests เดิมคง `.test.js` / `.test.cjs`
- เอกสารใช้ `docs/lowercase-kebab-case.md`; ข้อมูลทดสอบสมมติใช้ `test-data/`
- ชื่อมาตรฐาน `README.md`, `AGENTS.md`, `LICENSE` และไฟล์ License ต้นฉบับของ Vendor คงรูปแบบเดิม
- ไม่เปลี่ยนชื่อ DOM IDs / Function / Model เพื่อให้ตรงชื่อไฟล์ เพราะไม่เกี่ยวกับการตั้งชื่อ Repository
- Source ปัจจุบันเป็นภาษาอังกฤษและรองรับโครงสร้างนี้อยู่แล้ว คง path เดิมเพื่อลดผลกระทบต่อ script order, Server allowlist และ Tests

## ไฟล์ที่ขึ้น GitHub

Source ที่ root, `server/`, `scripts/`, `tests/` ที่เป็น Source, `test-data/` สมมติ, `docs/`, `design-plans/`, `vendor/` พร้อม License, `package.json`, `package-lock.json`, `.env.example` และไฟล์กำหนด Git/Editor

ต้องคง Vendor fonts/font-data/fontkit/Supabase bundles แม้สร้างจากเครื่องมือ เพราะระบบโหลดขณะ runtime และ CSP ใช้ same-origin ห้ามลบเพียงเพราะมี node_modules อยู่แล้ว

## ไฟล์ที่เก็บเฉพาะเครื่อง

- `.env` และ `.env.*` ยกเว้น `.env.example`
- `data/` ทั้งฐาน SQLite/Backup/Lock และไฟล์ฐานข้อมูลสำเนา
- `node_modules/`, Logs, ผล Export/Screenshot/Profile ชั่วคราวของ Tests
- `.contract-center-check.cjs` และ `.contract-pdfjs*.js` ใน tests เป็นเครื่องมือตรวจเก่าเฉพาะเครื่อง ไม่ใช่ชุดทดสอบปัจจุบันและไม่ขึ้นGit; ตรวจพฤติกรรมปัจจุบันด้วยชุดที่ระบุด้านล่าง ไม่ใช้สคริปต์เก่านี้เป็นหลักฐานกฎธุรกิจ

ไม่มีการลบข้อมูลธุรกิจ, Backup, `.env`, Source หรือ License ระหว่าง Cleanup

## ล้างไฟล์ผลทดสอบ

ใน PowerShell ใช้ Preview ก่อน:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-test-artifacts.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-test-artifacts.ps1 -Apply
```

ตัวล้างจำกัดเฉพาะชื่อผลทดสอบที่รู้จักใน `tests/` ตรวจ absolute path, ไม่ลบรายการที่ Git track และไม่ตาม symlink/junction ไม่แตะไฟล์ `.js` / `.cjs` หรือ `data/` ไฟล์ที่ยังใช้งานอยู่จะถูกข้าม ไม่ฆ่า Process ให้อัตโนมัติ

## ติดตั้งและทดสอบหลัง Clone

ใช้ Node.js24 ตาม README:

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run vendor:supabase
Copy-Item .env.example .env
# กรอก Connection ใน .env เฉพาะเครื่องตาม docs/supabase-integration.md
node --no-warnings --test tests/*.test.js tests/*.test.cjs
```

เปิดระบบตาม [README](../README.md) ไม่มีการย้ายฐานข้อมูลหรือ Migration Supabase อัตโนมัติเมื่อ Clone ตรวจ `git status --short` / `git diff --cached` ก่อน Commit การเตรียมไฟล์ครั้งนี้ยังไม่ได้ Commit/Push หรือสร้าง GitHub Repository
