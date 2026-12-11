# Installment CRM — Modern Minimal UI

อัปเดต 2026-12-06 (Asia/Bangkok) ใช้ภาพอ้างอิงของผู้ใช้เป็นแนวทางด้านลำดับข้อมูล สี เส้นแบ่ง และพื้นที่ว่าง ไม่ใช้ชื่อบริษัทหรือข้อมูลจากภาพ

## Tokens และ components

แหล่งกลางคือ [ui-theme.css](../ui-theme.css) โหลดหลัง CSS โครงสร้างเดิมใน index.html เพื่อรักษา DOM/runtime/wizard โดยไม่เพิ่ม framework, dependency หรือเปลี่ยน script order

| กลุ่ม | ค่าหลัก |
| --- | --- |
| Primary | #7055CE / พื้นอ่อน #EDE9FA |
| พื้นหลัง/Surface | #F7F7F9 / #FFFFFF |
| Text/Secondary/Border | #18181B / #71717A / #E8E8EC |
| Success/Warning/Danger | #26966B / #D99A45 / #D95353; มี text tokens เข้มสำหรับตัวหนังสือและปุ่มบนพื้นอ่อน/ขาว |
| ตัวอักษร | System font ที่รองรับไทย; body 14, secondary 12–13, section 17, page title 26, KPI 30 px; ไม่โหลด font ภายนอก |
| น้ำหนัก | ปกติ 400, medium 500, สำคัญ 600 |
| Spacing | 4 / 8 / 12 / 16 / 20 / 24 / 32 px |
| Radius | control 8 / card 12 / dialog 18 px |
| Controls | input 42 / button 40 / compact amount 34 px; focus outline ชัดเจน |
| Shadow | card ไม่มีเงา; ใช้เฉพาะ popover และ modal |
| ตัวเลข | tabular-nums, label ซ้าย/ยอดเงินขวาสำหรับรายการยอดและสรุป |
| Responsive | mobile Drawer 560, tablet Sidebar default 900, laptop 1280; ตรวจ 390/768/1280/1440 |

CSS Variables ใช้สำหรับ color/typography/spacing/border/radius/shadow/icon/control/table/modal tokens ส่วน media queries ใช้ค่าตัวเลขตรง เพราะ CSS custom properties ใช้ใน media condition โดยตรงไม่ได้

## การเปลี่ยนแปลงแต่ละหน้า

| หน้า/Component | ผลลัพธ์ |
| --- | --- |
| Left Sidebar | แบรนด์/SVG/4 กลุ่มเดิมอยู่ด้านซ้าย สีขาวเส้นขวาบาง กว้าง220/64 px ปุ่มย่อด้านล่าง เมนู42px/ตัวอักษร14/SVG19 มี tooltip hover/focus เมื่อย่อ กลุ่มคั่นเส้นบางใน icon-only ไม่มี Top Navigation ซ้ำ |
| Mobile Navigation | Hamburger เปิด Drawer ซ้ายชื่อครบ ปิดเลือกเมนู/Escape/backdrop มี focus trap/คืน focus/inert พื้นหลัง ใช้ aria-expanded/aria-controls/aria-modal ไม่แสดงปุ่มย่อใน Drawer |
| Dashboard | KPI แถวเดียวแบ่งเส้นบาง financial totals แบบกระชับ กราฟเส้นม่วงจากเงินจริง 7 วัน รายการติดตาม/สถานะสัญญาจริง ไม่มีปุ่มเพิ่มลูกค้า คงปุ่มดูลูกค้าทั้งหมด |
| ลูกค้า | คง 7 คอลัมน์/filters/Wallet-Percent-Eye-Pencil/progress และเปอร์เซ็นต์ ใช้ table header สีอ่อน เส้นบาง hover อ่อน และ scroll เฉพาะตาราง |
| สินค้า/รายละเอียดสินค้า | ใช้ card/form/เมนู/ตาราง/รูป/ราคาเดิมกับ tokens ใหม่ ไม่เปลี่ยน snapshot สัญญา |
| รายละเอียดลูกค้า | ข้อมูล5ช่อง/ยอดหลัก4ช่อง/metadataรองแบบwrap จัด Headerสัญญาร่วมสินค้า/สถานะ ใช้ลิงก์เลขสัญญา ไม่มีปุ่มชำระหรือดูรายละเอียดบนการ์ด Padding16/gap8–12 จากtokens มือถือ2คอลัมน์ ข้อมูลครบ |
| รายละเอียดสัญญา | ใช้ renderer/default presentation เดิมและสี/ตัวอักษรร่วม ไม่รับ compact option ของ Customer Detail |
| สัญญาผ่อน | คงข้อมูลและคำสั่งเดิม ตารางเลื่อนภายใน card บนจอแคบ |
| การชำระ/ประวัติ | ประวัติ6คอลัมน์ compact วันที่ไม่มี Badge/เลขสัญญาซ้ำ เงินชิดขวา Pencil/Trash34px gap8 มี title/aria-label และปุ่ม File สรุปเต็มสัญญาจุดเดียวที่หัวตาราง หลายสัญญาเลือกก่อน |
| รายงาน | ตัวเลขและกราฟเส้นจาก transactions จริง กล่องสถานะลูกค้าแทนค่าคงที่เดิม |
| ตั้งค่า | จัด controls ให้เท่ากัน มือถือวางเต็มแถว คงการล็อกเรียกเก็บดอกเบี้ย |
| Quick Payment | ไม่มี Step, กว้าง880px/max90dvh, Customer/Overdue compact คู่กัน, Segmented Type, Smart Amount36px, วัน/เวลา/ช่องทางแถวเดียว, Footer อยู่กับที่และ scroll เฉพาะ body |
| Transaction Summary | Popup เฉพาะ Preview/สาม action ไม่มี Header/Step/Card/Progress ซ้ำ ภาพขาวหัวลูกค้า9บรรทัด/ตาราง5คอลัมน์/หลายหน้า ใช้ Canvas/PNG เดิมร่วมทั้ง Preview/Download/Copy |
| Add/Edit/Delete/Empty/Error/Toast | ใช้ typography/control/radius/focus/status tokens ร่วมกัน ไม่เพิ่ม popup หรือขั้นตอนใหม่ |

กราฟ SVG มี title/description/ค่าของแต่ละจุดและ focus ด้วยคีย์บอร์ด; กราฟจอแคบเลื่อนภายในเพื่อรักษาตัวอักษร 12 px ไม่ย่อจนอ่านยาก หากไม่มีเงินจริงในช่วงนั้นแสดงข้อความตามจริง ไม่สร้าง trend ตัวอย่าง

## ขอบเขตและการตรวจสอบ

- งาน Theme/Navigation ไม่เปลี่ยนสูตรเงิน/ดอกเบี้ย/Smart Quick Amount; Payment Gap และ Layout ภาพ PNG เป็นงานแยกตามคำขอผู้ใช้ ดู changes และ [Transaction Summary Image](transaction-summary-image.md)
- ข้อมูลที่แสดงมาจาก arrays ใน session ไม่มี API/database หรือการบันทึกถาวร; Export Excel/Backup และการตั้งค่าพื้นฐานที่เดิมไม่มี handler ยังคงข้อจำกัดเดิม
- ยกเว้น preference Sidebar ที่เก็บใน LocalStorage เฉพาะ installmentCRM.sidebar ไม่เก็บข้อมูลลูกค้า/ธุรกรรม; Expanded/Collapsed จำหลัง Reload, Tablet ไม่มีค่าที่เคยเลือกเริ่ม collapsed, Transition 180ms เคารพ reduced-motion
- Node built-in tests 56 กรณีและ syntax ผ่าน; Edge Headless ตรวจ 7 หน้าหลัก + 2 รายละเอียด และ 6 flow เปิด dialog ที่ 1440/1280/768/390 โดยไม่มี page/modal horizontal overflow
- Edge ตรวจเมนูมือถือ, รับชำระ/ส่วนลด, gap สองช่วง/ยอดค้างไม่ reset, Summary PNG/สาม action และ focus ช่องค้นหา; ตรวจภาพ Desktop/Mobile จริงจาก screenshot
- ไม่ใช่การทดสอบอุปกรณ์จริงทุก browser และไม่ได้ตรวจการส่ง clipboard ไปแอปอื่นหรือ download dialog ของ OS


Payment Milestone ใช้ Popup กว้าง700px ตาราง4คอลัมน์ เป้าหมายถึงแล้วสีเขียว/เป้าหมายถัดไปที่ชำระถึงได้สีม่วงอ่อน ปุ่ม Percent ใช้ไอคอน SVG และ tokens ม่วงเดิม ในรายละเอียดวางข้าง Progress; มือถือย้ายปุ่มลงบรรทัดถัดไปเพื่อรักษาความยาว Progress Bar

Server mode เพิ่ม login overlay ที่มีlabels/keyboard, username/logout ในSidebar และสถานะPrototypeเมื่อเปิดไฟล์ Settingsดอกเบี้ยคงอัตรา/รอบ/วัน/สถานะเป็นส่วนหลัก Advancedเก็บscope/ฐานวัน/approval และตารางเงินต้นกฎหมายเฉพาะผู้ดูแล Actual interestแสดงinputคู่เงินต้นเฉพาะเมื่อเกี่ยวข้อง พร้อมFooterbreakdown/ยอดหลังรายการ Historyคง6คอลัมน์และรายการAdjustmentแสดงเป็นเหตุการณ์ตรวจสอบ ไม่ใช่เงินจริง