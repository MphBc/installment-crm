# ภาพสรุปรายการสำหรับลูกค้า

พฤติกรรมล่าสุด 2026-12-08 ตาม [Overdue and Interest Rows](recorded-interest.md): ส่งยอดเป็นเงินจริงรวม เพิ่ม Display Row ขาดส่ง/หนี้ดอกเบี้ยจาก record จริง ยอดเหลือคือหนี้รวม จำกัด15 display rows แบบกลุ่มครบ คอลัมน์แรกเทาอ่อน ขาดส่งแดงอ่อนทั้งแถว ช่องทางกึ่งกลาง ข้อความด้านล่างที่กล่าวถึง15 transactions/เงินต้นล้วน/รายละเอียดใต้ธนาคารเป็นผลรุ่นก่อนหน้า ไม่ใช้ใน renderer ปัจจุบัน

ปรับ 2026-12-06 ตามรายละเอียด Layout ในคำขอ ไม่มีไฟล์ภาพ Reference เพิ่มเติมในข้อความที่ได้รับ จึงไม่อ้างว่าได้เทียบภาพต้นฉบับโดยตรง

## รูปแบบและข้อมูล

- ไม่มีหัวข้อใหญ่ ชื่อร้าน Transaction ID ยอด KPI หรือ Progress เหนือข้อมูลลูกค้า
- หัวกึ่งกลาง9ข้อมูล: ชื่อ/รหัสพร้อมเครื่องหมาย☑, อายุพร้อมวันเปิด, สัญชาติ, เบอร์, รุ่น, ความจุ, ราคาขายสัญญา, ประเภทผ่อน, รอบส่งพร้อมขั้นต่ำ
- Customer ใช้ข้อมูลปัจจุบัน ส่วนสินค้า/ราคายึด contract snapshot ความจุใช้ contract.details ก่อน fallback master Product เพื่อรักษาข้อมูลเดิม
- ตาราง4คอลัมน์ วัน/เดือน/ปี เวลา / ส่งยอด / ยอดเหลือ / ธนาคารหรือช่องทาง เรียง contractLedger ตามวัน/เวลา/ID คำนวณ balance จากทั้งหมดแล้วเลือก15รายการท้ายด้วย TRANSACTION_SUMMARY_CONFIG.MAX_SUMMARY_ROWS เปลี่ยนเป็น10ได้ที่จุดเดียว เรียงที่เลือกจากเก่าไปใหม่ ไม่กระทบ history ภายใน ไม่เติม row ว่าง
- Payment แสดง DD/MM/YYYY HH:mm บรรทัดเดียว ส่วนลดรวมโปรโมชั่นที่อยู่ใน discount ใช้ t.note จริงแทนวันเวลา fallback “ส่วนลด” เมื่อว่าง แสดงธนาคาร “-” วันที่และเวลาเดิมใน ledger ไม่เปลี่ยนและยังใช้เรียงลำดับ
- จำนวนเงินมีคั่นหลักพัน/ชิดขวา ส่งยอดเป็นตัวเลขเงินต้นหรือส่วนลดล้วน ไม่มีข้อความประเภทต่อท้าย ดอกเบี้ยรับจริงและยอดรวมเมื่อมีอยู่ใต้ช่องทางในคอลัมน์ธนาคาร ไม่แปลง adjustment ที่ไม่ใช่เงินจริงเป็นยอดรับ ไม่แสดงดอกเบี้ยจำลองเป็นยอดชำระ
- พื้นขาว ข้อความเข้ม Header ตารางเทาอ่อน/เส้นบาง ไม่มี card ซ้อน หัวกับตารางห่างเล็กน้อย

## Renderer และ Popup

- Reuse transactionSummaryData/recordedTransactionSummaryData/transactionSummaryCanvases และ Blob/Object URL เดิม ไม่เพิ่ม image service หรือ dependency
- data.lines มีเฉพาะหัว9ข้อมูล recorded receipt.details/ID/before/after ยังอยู่ภายในเพื่อ compatibility แต่ไม่ prepend เข้า PNG หรือ render เป็น Receipt Card ซ้ำ
- Canvas1080 px/font26 คงหัวข้อมูลline34 ตารางใช้line30/paddingบนล่าง6 และคอลัมน์360/180/240/220 px (36/18/24/22%) รวม1000px + padding40 แต่ละข้าง ตัวเลขชิดขวา ข้อความทุกเซลล์กึ่งกลางแนวตั้ง แบ่งหน้าราว6000px เฉพาะจำเป็น
- ข้อความไทยใช้ Intl.Segmenter word/grapheme และ fallback เดิม ส่วนวัน/เวลาอยู่บรรทัดเดียวในคอลัมน์ที่กว้างขึ้น หมายเหตุส่วนลดที่ยาวขึ้นบรรทัดได้และยาวเกินหน้าแบ่งเป็นส่วนต่อของ transaction เดิม ไม่เปลี่ยน ledger
- Quick Payment summary ใช้ class summary-only ซ่อน Header/Step และไม่ render receipt card/progress; status สำเร็จยังประกาศแบบ screen-reader-only คืน Header/Step เมื่อ reset/open ฟอร์มใหม่
- Popup สรุปย้อนหลังใช้หัวแบบ visually hidden เพื่อรักษา accessible name เหลือ Preview/Footer เช่นกัน ปิดด้วย Escape/พื้นหลังตามเดิม และปุ่มลูกค้าคนถัดไปคืน focus ช่องค้นหา
- Footer ปกติมีดาวน์โหลด/คัดลอกรูปภาพ/ลูกค้าคนถัดไป3ปุ่ม ค่า loading/error/Retry/unsupported Clipboard เป็น flow เดิม การลองใหม่ไม่บันทึกเงินใหม่
- Preview ใช้ URL ของ PNG Blob เดียวกับลิงก์ download และ ClipboardItem รักษา generation guard/revokeObjectURL/secure-context checks/Toast เดิม

## ตรวจสอบจริง

รอบ Compact Layout 2026-12-08: Node73ข้อผ่าน รวม latest15/full-ledger balances/ลำดับเวลาและID/discount note/fallback/config10/ไทยยาวจำเป็นหลายหน้า และ Canvasวันเวลาบรรทัดเดียว/จัดตัวเลขกึ่งกลางแถว Edge Headless1366/1920/768/390 ผ่านร่วม flowเดิม ทดสอบภาพ15รายการจริงหน้าเดียว ดาวน์โหลดผ่าน Browser download manager เทียบ SHA-256 ตรง Blob Preview และ Clipboard API จริงบนlocalhostเทียบพิกเซล/SHA-256 ตรง Preview พร้อม Toast ไม่พบ Console Error ใน flow ที่ตรวจ

ผล65ข้อและรายละเอียดหลายหน้าด้านล่างเป็นหลักฐานรุ่นเดิมก่อนจำกัด15รายการ ปัจจุบันยังแบ่งหน้าได้หากหมายเหตุยาวจนจำเป็น ไม่ได้ทดสอบแอป LINE จริง

- Node tests65กรณี รวมชุดการเงินเดิมและ2กรณีหัว9ข้อมูล/แยกดอกเบี้ยจริง กับ pagination250rows/ไม่มีแถวซ้ำ/ชิดขวา/ไม่มีหัวข้อใหญ่
- Edge Headless ผ่านบันทึกครั้งเดียวแล้วแสดงภาพเท่านั้น, ไม่มี Header/Step/Receipt/Progress ซ้ำ, Footer3ปุ่ม และคืน Header/Step เมื่อเปิดรับชำระใหม่
- ตรวจ Popup/การเข้าถึงFooterที่1440/768/390 px ไม่มี horizontal overflow พร้อมตรวจภาพ PNG และภาพ Popup มือถือ
- Download PNG จริงผ่าน Chromium download manager ลงโฟลเดอร์ทดสอบ และเทียบ SHA-256 ตรงกับ Blob Preview ทั้งหน้าแรกและหน้าสองที่เลือก
- Clipboard API จริงผ่าน secure localhost พร้อมอนุญาต clipboard ใน browser ทดสอบ เขียน PNG/อ่านกลับและเทียบพิกเซลตรงกับ Preview มี Toast สำเร็จ ไม่ใช้ mock Clipboard ในการตรวจนี้
- ตรวจประวัติหลายหน้า/ตัวเลือกหน้า/การเปิดสรุปย้อนหลัง ไม่มี runtime exception และไม่เพิ่มธุรกรรมจากการสร้าง/ส่งออกรูป
- ยังไม่ได้เปิดในแอป LINE หรือทดสอบทุกอุปกรณ์จริง ไฟล์เป็น PNG มาตรฐาน1080px อ่าน/ขยายภาพได้ตามตัวดูภาพที่ใช้
