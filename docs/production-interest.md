# ระบบดอกเบี้ยจริงและ Backend

เพิ่มเติม 2026-12-08: ผู้ใช้ขออนุมัติรายรายการจาก Overdue Card และเลือกตัดดอกเบี้ยก่อน จึงเพิ่ม manual_card approval แบบ Admin-only โดยไม่สร้าง Active Policy ให้สัญญาหรือระบบ ตรวจวัน/ฐาน/สูตร/จำนวนเงิน/สิทธิ์/ซ้ำ และเก็บ approval snapshot เมื่อบันทึกพร้อม receipt สัญญาที่มี Active Policy ยังใช้กฎเดิม ไม่ใช่การรับรองเงื่อนไขกฎหมายแทนผู้ดูแล ดู [รายละเอียดปัจจุบัน](recorded-interest.md)

ปรับเพิ่มเติม 2026-12-08: [บัญชี recorded และยอดรับรวม](recorded-interest.md) แยกหนี้ดอกเบี้ยที่เพิ่มจริงจากรายรับ ไม่บวกดอกเบี้ย Card เข้าเงินรับ สัญญาที่มีบัญชีเก่าคง engine/เงินจริงเดิม ไม่ migrate ยอดค้างอัตโนมัติ ไม่ได้เปิดหรืออนุมัติ Policy ของร้านจากข้อมูลทดสอบ

ปรับปรุง 2026-12-06 (Asia/Bangkok) ระบบมี Backend/SQLite และการตรวจสิทธิ์จริงแล้ว แต่ยังไม่ใช่การรับรองความชอบด้วยกฎหมายของ Policy ร้าน หรือผลทดสอบความปลอดภัย/โหลดสำหรับระบบที่นำไปติดตั้งจริง

## โหมดและความรับผิดชอบ

| โหมด | ที่เก็บ | เรียกเก็บดอกเบี้ย |
| --- | --- | --- |
| เปิดไฟล์ `index.html` | Arrays ในหน้าเว็บ | Disabled/Preview เท่านั้น ไม่บันทึกถาวร |
| เปิดผ่าน `node server.js` | SQLite ฝั่ง Server | Active ได้เมื่อมีบัญชีที่อนุมัติ Policy และฐานเงินต้นรายงวดครบ |

ค่าเริ่มต้น 1.25% ใช้ทดสอบ รอบอัตรายังว่างและสถานะ Disabled ไม่ใช่อัตราที่ระบบอนุมัติให้ร้านเรียกเก็บ ห้ามใช้ตัวเลขตัวอย่างใน tests เป็น Policy ร้าน

เพิ่มเติม 2026-12-08: ผู้ใช้ยืนยันสูตรยอดแนะนำ “ยอดคงเหลือ × 1.25% × วันขาดส่ง” จึงตั้ง referencePeriod รายวันใน Core โดยไม่แก้สถานะ/การอนุมัติ Policy เดิม ข้อความรอบว่างข้างต้นหมายถึง Policy การเรียกเก็บจริงที่ยังไม่อนุมัติ แยกจากรอบอ้างอิงสำหรับประมาณการใน Card

`interest-core.js` คำนวณจริงจากเงินต้นงวดที่ผิดนัด ไม่ใช้ `minimum_payment` หรือเงินต้นคงเหลือทั้งหมดแทนฐานกฎหมาย สำหรับหนี้ผ่อนเป็นงวดให้ทบทวน [ตัวบทมาตรา 224/1 ในราชกิจจานุเบกษา](https://www.ratchakitcha.soc.go.th/DATA/PDF/2564/A/026/T_0001.PDF#page=2) ร่วมกับประเภทสัญญา กฎหมายที่ใช้ อัตรา และเงื่อนไขจริงของร้าน ระบบเก็บคำยืนยัน/ผู้อนุมัติ ไม่ได้วินิจฉัยว่าข้อสัญญาชอบด้วยกฎหมายแทนผู้ตรวจสอบ

## เริ่มใช้งาน

1. ใช้ Node.js ที่รองรับ `node:sqlite` ทดสอบในเครื่องด้วย v24.14.0 ไม่ต้องติดตั้ง framework หรือ npm package
2. สร้างผู้ดูแลด้วย `node server.js init-admin` ตาม README รหัสผ่านอย่างน้อย 4 ตัว ตั้งค่าผ่าน environment ไม่ใส่รหัสผ่านลง source หรือ command arguments
3. รัน `node server.js` และเปิด `http://127.0.0.1:3000` ฐานข้อมูลเริ่มว่าง ไม่คัดลอกข้อมูลตัวอย่างเข้าให้อัตโนมัติ
4. เพิ่มบัญชีผู้ใช้ในตั้งค่า → ผู้ใช้และการตรวจสอบ หรือสร้างผ่าน API ของผู้ดูแล
5. ตรวจ/ย้ายข้อมูลจริงและกระทบยอดก่อนพิจารณา Active

Environment: `CRM_DATA_DIR` เปลี่ยนที่เก็บ (ค่าเริ่มต้น `data/`), `PORT` ค่าเริ่มต้น 3000, `CRM_APP_ORIGIN` origin เต็มรวม scheme/port กรณีใช้ Reverse Proxy หากเปิดผ่านเครือข่ายต้องใช้ HTTPS โดย Proxy ส่ง Host เดิมให้ Server; Node bind เฉพาะ 127.0.0.1 ไม่เปิดพอร์ตฐานข้อมูลออกเครือข่าย

ข้อมูลจริงและ Backup ต้องควบคุมสิทธิ์ไฟล์/บัญชีเครื่อง แยกจาก source และป้องกันการนำขึ้น Git โฟลเดอร์ `data/` ถูก ignore ไว้แล้ว หากเลือก `CRM_DATA_DIR` อื่นต้องป้องกันที่เก็บนั้นด้วย

## สิทธิ์

| บทบาท | สิทธิ์ |
| --- | --- |
| admin | ข้อมูล, รับชำระ, ส่วนลด, ยกเว้น, แก้/ลบ, อนุมัติ Policy/ฐานรายงวด, สินค้า, ผู้ใช้, Backup, Audit |
| manager | ดู/รับชำระ/ส่วนลด/ยกเว้น/แก้/ลบ และ Audit ไม่มีสิทธิ์เปลี่ยน Policy หรือฐานกฎหมาย |
| cashier | ดูข้อมูล รับเงินต้นและดอกเบี้ยตาม Policy เพิ่ม/แก้ข้อมูลลูกค้า/สัญญาภายใต้ validation ไม่ยกเว้นดอกเบี้ยหรือแก้ Policy |
| viewer | ดูข้อมูล ไม่มีสิทธิ์เขียน |

ตรวจสิทธิ์จาก Session ฝั่ง Server ทุก mutation ไม่เชื่อ role/actor ที่ส่งจากหน้าเว็บ Session ใช้ Cookie HttpOnly/SameSite=Strict และ Secure เมื่อ origin เป็น HTTPS; CSRF token ไม่เก็บใน LocalStorage รหัสผ่านใช้ salted scrypt N=131072/r=8/p=1 และเก็บ parameter version กับ hash ตามแนวทาง [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt)

มีจำกัดความพยายามเข้าสู่ระบบและงาน hash พร้อมกัน ปิดบัญชีแล้ว Session ถูกยกเลิก ไม่อนุญาตปิด/ลดสิทธิ์ผู้ดูแลที่ใช้งานได้คนสุดท้าย การตั้งค่าผู้ใช้เป็นงานผู้ดูแล ไม่ใช่ส่วนหนึ่งของขั้นตอนรับชำระปกติ

## เงื่อนไขเรียกเก็บที่เก็บหลังบ้าน

ตั้งแต่ 2026-12-07 นำหน้าตั้งค่า/ประวัติ/Advanced/Preview/Active ออกจาก UI แล้ว เจ้าหน้าที่ตรวจและแก้ข้อเสนอใน Overdue Card โดยไม่ต้องสร้าง Policy ผ่านหน้าจอก่อนรับชำระ ข้อมูล Policy/การอนุมัติที่มีอยู่ยังเก็บหลังบ้านสำหรับบังคับข้อจำกัดและตรวจสอบ ไม่ลบข้อมูลเก่า ดู [Editable Overdue Card](editable-interest.md)

ต้องยืนยันประเภทสัญญา อัตรา/รอบ ฐาน เงื่อนไขผิดนัด และลำดับตัดชำระ พร้อมเอกสารอ้างอิง Server บันทึก Approved By/At จากบัญชีที่เข้าสู่ระบบเอง ไม่รับชื่อผู้อนุมัติจาก client และไม่อนุมัตินโยบาย Active ใหม่ย้อนหลังไปก่อนวันอนุมัติ

รองรับ principal-plus-interest สองรูปแบบที่ต้องผ่านการตรวจเงื่อนไข: รับเงินต้นตามที่กรอกบวกดอกเบี้ยค้างทั้งหมด หรือรับเงินต้นตามที่กรอกบวกดอกเบี้ยบางส่วนได้ ไม่มีการแปลงยอดเงินต้นที่กรอกเป็นยอดรับรวมโดยแอบลดเงินต้นลง

Backend API ของผู้ดูแลยังคงรักษา Policy snapshot และประวัติที่อ้างอิง ไม่เปลี่ยนสัญญาเดิมย้อนหลัง ไม่มี UI สร้างเวอร์ชันใหม่ ไม่ควรแปลงค่าประมาณการหรือ Manual Override เป็นการอนุมัตินโยบายโดยอัตโนมัติ

### ข้อมูลรายงวด

ข้อมูลรายงวดที่ได้รับการตรวจสอบยังคงอยู่ในโมเดลและ API หลังบ้าน โดยไม่มีฟอร์มตั้งค่ารายงวดในหน้ารับชำระ ข้อมูลจากเอกสารจริงประกอบด้วย:

- เงินต้นแต่ละงวดและวันครบกำหนด รวมเงินต้นทุกงวดต้องเท่าราคาขาย snapshot; วันครบกำหนดต้องไม่ก่อนวันเปิดสัญญา
- หลักฐานอ้างอิงและผู้อนุมัติ Server เป็นผู้บันทึก
- เลือกช่วงผิดนัดที่ยืนยันแล้ว หรือกฎเริ่มผิดนัดวันถัดจากครบกำหนดที่ตรวจว่าใช้กับสัญญานั้นได้ ระบบจึงคำนวณต่อให้อัตโนมัติ
- เงินจริง/ส่วนลดถูกจัดสรรเงินต้นรายงวดเก่าสุดตามข้อมูลที่ยืนยัน โดยเงินต้นคงเหลือยังลดตามเงินจริงและส่วนลดเดิม การยืนยันข้อมูลนี้ไม่บังคับลูกค้าส่งขั้นต่ำย้อนหลัง

ไม่มีการเดาตารางเงินต้นจากยอดขั้นต่ำ จำนวนครั้งรับเงิน หรือราคาสินค้าปัจจุบัน ถ้าข้อมูลไม่ครบจะแสดงข้อผิดพลาด และรับดอกเบี้ย/ยกเว้นใหม่ไม่ได้ แต่ยังรับเงินต้นได้ตามเงื่อนไขเดิม

Payment Gap เป็นสถานะการส่งยอดตามรอบ ส่วนหนี้ผิดนัดที่ใช้เป็นฐานดอกเบี้ยอ้างอิงตาราง/เงื่อนไขที่ตรวจแล้ว จึงอาจสิ้นสุดคนละวัน เช่น รับเงินต้นบางส่วนแล้ว Payment Gap กลับปกติ แต่เงินต้นของงวดที่ผิดนัดยังไม่ครบ ไม่เอาสองสถานะนี้มาแทนกัน

ข้อมูลเดิมที่มีดอกเบี้ยรับจริง/ยกเว้นอยู่แล้วจะไม่ถูกกำหนดฐานใหม่ด้วยปุ่มยืนยันตาราง ต้องผ่าน migration/reconciliation ที่ทบทวนแล้วก่อน การห้ามนี้รักษาเงินจริงเดิม ไม่ใช่การลบทิ้ง

## คำนวณและรับเงินจริง

คำนวณวันเต็มในช่วง [start,end) ไม่รวมวันทำรายการ/วันปัจจุบันที่ยังไม่สิ้นวัน เวลาใช้เรียงรายการ ไม่คิดเศษชั่วโมง เงื่อนไขนี้ต้องตรงสัญญาที่ผู้ดูแลตรวจแล้ว ถ้าสัญญาใช้กติกาอื่นยังเปิด Active ไม่ได้

คำนวณเฉพาะเงินต้นของงวดในช่วงผิดนัด แยก segments เมื่อ Policy/ฐาน/รอบวันเปลี่ยน รายเดือนใช้จำนวนวันจริงหรือ fixed_30 ที่อนุมัติ รายปีใช้ 365/366 วัน ใช้ BigInt fractions กับหน่วยสตางค์ ปัดผลสะสมภายในแต่ละช่วง ไม่ทบต้นและไม่หาร/รวมดอกเบี้ยเป็นเงินต้น

ดอกเบี้ยค้าง = ดอกเบี้ยที่เกิดตาม Policy − ดอกเบี้ยรับจริง − ยกเว้น ไม่เรียกเก็บยอดเดิมซ้ำ เมื่อปิดการคิดดอกเบี้ยจะหยุดส่วนอนาคต แต่ประวัติและยอดที่เกิดตามเงื่อนไขเดิมไม่หาย

Quick Amount ยังคงหมายถึงเงินต้น Top3/frequency/recency/defaults/numeric sort เดิม ดอกเบี้ยช่องเดียวอยู่ใน Overdue Card กด Pencil แก้วัน/อัตรา/ฐาน/ยอดพร้อมเหตุผล ไม่มี Checkbox เพิ่ม ปุ่มบันทึกและสรุปรายการยืนยันยอดรวมครั้งเดียวและกดจาก Editor ได้เลย Footer แสดงข้อเสนอเงินต้น/ดอกเบี้ย/ยอดรวม Real-time แต่จะเป็นเงินจริงเมื่อผ่าน Server validation และ Commit เท่านั้น หากปฏิเสธจะแจ้งตอนบันทึกและให้แก้0ตามเงื่อนไขเดิม ไม่มีช่องดอกเบี้ยด้านล่างหรือเปลี่ยนเงินต้นคงเหลือจากข้อเสนอ การปิด Popup ระหว่างกำลังบันทึกถูกกันไว้

Server ตรวจจำนวนเงิน วันที่ เวลา วงเงิน สิทธิ์ Policy และฐานใหม่ทุกครั้ง ไม่เชื่อยอด preview จาก client บันทึก Payment + Allocation + Assessment + Audit + Idempotency result ใน SQLite transaction เดียว ขัดข้องก่อน Commit จะ Rollback ทั้งชุด

สัญญาที่เงินต้นเป็นศูนย์แต่มีดอกเบี้ยค้างยัง Active และถ้ามี Policy error หรือเครดิตที่ต้องตรวจจะเป็น review_required ไม่แสดงว่าปิดครบแล้ว รับดอกเบี้ยอย่างเดียว/ยกเว้นตามสิทธิ์ได้ ไม่มีการเพิ่มเปอร์เซ็นต์เงินต้นจากดอกเบี้ยหรือส่วนลด Dashboard/Reports แยกเงินต้นรับจริง ดอกเบี้ยรับจริง รายรับรวม ดอกเบี้ยค้างรับ ยกเว้น และเงินต้นคงเหลือ

History ยังคงหกคอลัมน์ ภาพสรุปใช้สี่คอลัมน์/15รายการล่าสุดและยอดเหลือจากประวัติทั้งหมด ช่องส่งยอดเป็นตัวเลขล้วน ดอกเบี้ยรับจริง/ยอดรับรวมอยู่ใต้ช่องทางชำระ ส่วนลดใช้หมายเหตุจริงในคอลัมน์วันเวลาและธนาคาร “-” ไม่ใช้ Sandbox เป็นรายรับ Download/Copy ใช้ image pipeline เดิม

## ย้อนหลังและ Adjustment

เรียง ledger ตามวัน/เวลา/ID แล้ว replay โดยไม่สร้าง receipt สำหรับวันว่าง สร้างข้อมูล Payment Gap/หมายเหตุอัตโนมัติใหม่โดยไม่เปลี่ยนเงินจริงที่เคยรับเอง

การแก้/ลบต้องมีเหตุผลและผู้มีสิทธิ์ หากผลคำนวณดอกเบี้ยเปลี่ยน Server ตอบผลต่างก่อนโดยยังไม่ Commit ผู้ใช้ต้องตรวจและยืนยันผลต่างเดิมพร้อมเหตุผล โดย review token ผูกกับ snapshot หากมีรายการอื่นเปลี่ยนระหว่างรอ ต้องตรวจผลต่างใหม่

Commit จะเพิ่ม `interest_adjustment` อ้างอิงรายการต้นทาง เป็นเหตุการณ์บัญชี ไม่ใช่เงินรับและไม่ลดเงินต้น มี revision before/after และ Audit แบบเพิ่มอย่างเดียว ลบธุรกรรมปกติเป็น tombstone ไม่ลบหลักฐานออกจากฐานข้อมูล รายการ Adjustment แก้/ลบตรง ๆ ไม่ได้

หากพบดอกเบี้ยรับ/ยกเว้นเกินหลังแก้ย้อนหลัง เก็บ credit เพื่อให้ผู้จัดการตรวจสอบ ไม่สร้างการคืนเงินจริงให้อัตโนมัติ ต้องกระทบยอดกับหลักฐานรับเงิน/คืนเงินจริงก่อนใช้งานต่อ ห้ามแก้ยอดรับจริงเพียงเพื่อทำให้ผลต่างหาย

รหัสรับเงินจริงบน Server ใช้เวลาแบบ monotonic ร่วมกับ random suffix ป้องกันการกลับมาใช้เลขเดียวกับหลักฐานภายนอกหลัง Restore; รหัสเดิมยังอ้างอิงได้ ลูกค้าและสัญญาใช้ตัวสร้าง ID เดิม

## Database Migration

ก่อนหน้านี้ไม่มีฐานข้อมูล จึงเพิ่ม migration แรก `server/schema.sql` (version 1) ใช้ WAL, synchronous FULL, foreign keys และ CHECK constraints จำนวนเงินเก็บเป็น integer cents ปัจจุบันมี `server/migration-2.sql` (version 2) เปิดให้แก้/ลบเฉพาะ Policy ที่ไม่ถูกอ้างอิงและผ่าน Server validation ส่วน Policy ที่ถูกใช้, assessment, audit และ revision ยังถูกป้องกันด้วย triggers อัปเกรดอัตโนมัติแบบ transaction เมื่อเริ่ม Server ไม่ลบหรือรวมรายการเก่า และ Restore รองรับ Backup v1/v2 โดยอัปเกรด v1 ตอนเริ่มระบบ

ตาราง: users, sessions, products, customers, contracts, transactions, interest_policies, interest_assessments, transaction_revisions, audit_events, idempotency_keys, settings และ schema_migrations

Policy version แยกส่วนกลาง/รายสัญญา ข้อมูลสัญญาเก็บ snapshot/history/ตารางรายงวด ส่วน transaction เก็บ actual cash/principal/interest/การตัดรายงวด Assessment เป็นsnapshotตามเวลาที่ประเมิน เก็บsegmentsพร้อมPolicy Version, ช่วง/วัน/ฐาน/ยอด และpaid/waived/transaction reference ห้ามSUM accruedข้ามsnapshotให้เป็นหนี้ซ้ำ แหล่งเงินจริงคือtransactions การปรับปรุงเป็น transaction ประเภทเฉพาะพร้อม source reference

### ย้าย Prototype

อย่า Reload แท็บที่มีข้อมูลจริงในหน่วยความจำก่อน export เมื่อโหลดโค้ดใหม่แล้ว ปุ่ม Backup ในโหมดไฟล์จะส่งออก JSON migration archive พร้อมรูป Blob ที่แปลงเป็นข้อมูลไฟล์ ส่วนแท็บเก่าที่ไม่มีปุ่มทำงานต้องส่งออกจาก Console ก่อน:

```javascript
(async () => {
  const data = JSON.parse(JSON.stringify({ products, customers, contracts, transactions, payment_methods: typeof paymentMethodLabels === 'undefined' ? { transfer: 'โอนเงิน', cash: 'เงินสด', other: 'อื่น ๆ' } : paymentMethodLabels }));
  const convert = async (src) => {
    if (typeof src !== 'string' || !src.startsWith('blob:')) return src;
    const blob = await (await fetch(src)).blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob);
    });
  };
  for (const p of data.products) { p.images = await Promise.all((p.images || []).map(convert)); if (p.image) p.image = await convert(p.image); }
  const blob = new Blob([JSON.stringify({ format: 'installment-crm-prototype-v1', exported_at: new Date().toISOString(), state: data })], { type: 'application/json' });
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'crm-prototype.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
})();
```

Snippet อ่านและส่งออกข้อมูลเท่านั้น ไม่แก้ยอด/วันที่/Policy ไม่ส่งออกไปบริการภายนอก จากนั้นเปิด Server ในแท็บใหม่ ผู้ดูแลเลือกไฟล์ในตั้งค่า → ผู้ใช้และการตรวจสอบ และตรวจจำนวนก่อนนำเข้า ยอมรับเฉพาะฐานข้อมูลว่าง ไม่ merge/ทับฐานที่มีข้อมูลแล้ว จึงต้องทดสอบและกระทบยอดก่อนนำเข้าจริง

หากไม่เลือกไฟล์ ปุ่มนำเข้าจะระบุชัดว่าเป็น **ข้อมูลตัวอย่างเริ่มต้น** ใช้สำหรับทดสอบเท่านั้น อย่านำไปใช้เป็นยอดร้าน

Import คง cash/principal/interest เดิม ตรวจ references/ยอดติดลบ/ทศนิยม แต่ลด Policy ที่นำเข้าให้เป็น Disabled/Preview และล้าง approval flags ไม่เปิด Active จากข้อมูล client อัตโนมัติ การอนุมัติใหม่ต้องใช้ Server ทั้งข้อมูลและคำขอ upload จำกัดขนาด 20 MB หากข้อมูลใหญ่กว่านี้ต้องวางแผน migration แยกก่อน

## Backup / Restore

ผู้ดูแลดาวน์โหลด SQLite snapshot จริงจากปุ่ม Backup หรือ CLI ใช้ native SQLite Backup API เพื่อรวมข้อมูลที่ยังอยู่ใน WAL ไม่คัดลอกไฟล์ `.sqlite` ที่กำลังเปิดแบบธรรมดา

```powershell
node server.js backup C:\Backup\crm-2026-12-06.sqlite
```

ไฟล์ปลายทางต้องเป็นไฟล์ใหม่ มีข้อมูลส่วนบุคคล ประวัติ และ password hashes ต้องเก็บในที่ควบคุมสิทธิ์และตามนโยบาย Backup ของร้าน

Restore ต้องหยุด Server ก่อน:

```powershell
node server.js restore C:\Backup\crm-2026-12-06.sqlite
node server.js
```

ตรวจ integrity/schema ก่อนเปลี่ยนฐาน เก็บฐานเดิมและ WAL/SHM เป็น `.before-restore-*` ไม่ทับ/ลบฐานเดิม และล้าง Sessions ที่ restore มาให้เข้าสู่ระบบใหม่ หากมี `server.lock` จะไม่ restore ต้องยืนยันว่า process หยุดจริงก่อนจัดการ stale lock

หลัง restore ต้องเทียบ cutoff ของ Backup กับใบรับเงิน/รายการหลัง cutoff และฐานเดิมที่เก็บไว้ ให้ครบก่อนเปิดรับรายการใหม่ การคืน snapshot ไม่ใช่การยืนยันว่าเงินนอกระบบหลังเวลา Backup ไม่มีอยู่

## API หลัก

| Endpoint | การตรวจหลัก |
| --- | --- |
| POST /api/login, GET /api/session, POST /api/logout | password/session, same origin, CSRF สำหรับการเขียน |
| GET /api/state | ต้องเข้าสู่ระบบ อ่านข้อมูลถาวร |
| POST /api/import | admin, ฐานว่าง, snapshot ที่ทบทวนแล้ว |
| POST /api/catalog | role ตามส่วนที่แก้, optimistic revision, snapshot สัญญาเดิมเปลี่ยนไม่ได้ |
| GET /api/policies | ประวัติพร้อมผลตรวจการอ้างอิง/รายการซ้ำและเหตุผลที่ล็อก |
| POST /api/policies | admin, ไม่สร้างซ้ำเมื่อค่าตรงปัจจุบัน; เพิ่มเวอร์ชันเมื่อเปลี่ยนจริง |
| PATCH /api/policies/:id | admin, แก้รายการเดิมเฉพาะเมื่อไม่ถูกอ้างอิง ตรวจ fingerprint และ Audit |
| DELETE /api/policies/:id | admin, ตรวจการอ้างอิงซ้ำใน transaction ห้ามลบรายการที่กำลังใช้งาน เก็บ Audit |
| POST /api/contracts/:id/terms | admin, official principal schedule, หลักฐาน, ห้ามเดาประวัติ actual interest เก่า |
| POST /api/contracts/:id/quote | คำนวณอ่านอย่างเดียว ไม่สร้าง receipt |
| POST/PATCH/DELETE /api/transactions[/:id] | สิทธิ์, validation, Idempotency-Key, review token กรณี Adjustment และ Atomic Commit |
| GET/POST /api/users, PATCH /api/users/:id | admin; ปิดบัญชี/เปลี่ยนสิทธิ์/รหัสผ่านแล้วยกเลิก Session |
| GET /api/audit?before=id | manager/admin, ประวัติแบบแบ่งหน้า ไม่ลบข้อมูลเก่า |
| GET /api/backup | admin เท่านั้น |

UI และ API ใช้ต้นทางเดียวกัน ไม่เปิด CORS ให้เว็บอื่น Static Server เปิดเฉพาะ public asset whitelist ไม่เปิด data/, server/, tests/, .git หรือ environment files

## ก่อนเปิดใช้งานจริง

ต้องยืนยันเอกสารสัญญา/กฎหมาย/อัตรา/รอบ/ฐาน/ลำดับกับผู้มีหน้าที่ตรวจจริง ตรวจตารางรายงวดและ mapping ของข้อมูลเดิม กระทบยอดเริ่มต้น ทดสอบ Restore ของร้าน ตั้ง HTTPS/Reverse Proxy/Host และบัญชีบริการ/สิทธิ์ไฟล์ วาง Backup schedule กับ recovery cutoff และทำ UAT/security/load review บนสภาพแวดล้อมที่จะใช้งาน

ที่ทดสอบแล้วเป็น Node/SQLite ในเครื่องและ Edge Headless ไม่ใช่การตรวจความปลอดภัยภายนอกหรือ load test ระบบหลายสาขา Backend ใช้ SQLite synchronous/หนึ่ง process; ยังไม่มี MFA, external identity provider หรือการส่งต่อข้อมูลธนาคารอัตโนมัติ เครดิต/ข้อมูล actual interest เดิมที่ต้อง migration ต้องผ่านการทบทวนเฉพาะกรณี ไม่อ้างว่าพร้อมเปิด Production ของร้านโดยไม่มีขั้นตอนข้างต้น

ดู [SQLite API ของ Node.js](https://nodejs.org/download/release/latest-v24.x/docs/api/sqlite.html) และ [รายการทดสอบ](interest-test-matrix.md) งาน Document Generator ที่พักไว้ไม่ถูกนับเป็นงานที่เสร็จในครั้งนี้
