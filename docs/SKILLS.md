# สกิลที่ใช้ในโปรเจกต์

สกิล = คู่มือที่ AI เปิดอ่านก่อนทำงานประเภทนั้น · อัปเดตล่าสุด 28 ธ.ค. 2569

## ของโปรเจกต์เราเอง (อยู่ใน repo นี้)
เปิด repo ด้วย Claude Code แล้วใช้ได้ทันที · AI ตัวอื่นให้อ่านไฟล์ตรง ๆ ได้ เป็นข้อความธรรมดา

| สกิล | ใช้เมื่อ |
|---|---|
| [`ktn-workflow`](../.claude/skills/ktn-workflow/SKILL.md) | เริ่มงาน แก้โค้ด เปิด PR รวมโค้ด |
| [`ktn-ui`](../.claude/skills/ktn-ui/SKILL.md) | สร้าง แก้ หรือรีวิวหน้าจอ |
| [`ktn-database`](../.claude/skills/ktn-database/SKILL.md) | ตาราง SQL การเก็บและลบข้อมูล เรื่องเงิน |

กฎในสกิลเป็นฉบับย่อ ถ้าไม่ตรงกับ [PRODUCT-RULES.md](PRODUCT-RULES.md) ให้ยึด PRODUCT-RULES แล้วแก้สกิลให้ตรง

## สกิลภายนอกที่เคยใช้ทำโปรเจกต์นี้
ติดตั้งในบัญชี Claude ของแต่ละคน ไม่ได้อยู่ใน repo และไม่จำเป็นต้องมีเพื่อรันโปรเจกต์

| สกิล | ใช้ทำอะไรที่นี่ |
|---|---|
| `ui-design-review:ui-review` | รีวิวหน้าจอก่อนปรับ |
| `vectorlab-ux-skills:transitions` | แอนิเมชันเปิดปิดแผ่นและหน้าต่าง |
| `vectorlab-ux-skills:icon-buttons` | ปุ่มที่มีแต่ไอคอนในแถบเครื่องมือ |
| `vectorlab-ux-skills:viewports` | ให้หน้าใช้ได้ทุกขนาดจอ |
| `website-design:landing-page` | เว็บกลาง `/web` |
| `dataviz` | กราฟในหน้าแอดมินและรายงานร้าน |
| `artifact-emulator` | ตรวจภาพแบบดีไซน์ก่อนส่งให้เจ้าของดู |
| `computer-use` | เปิดแอปบน Mac ของเจ้าของเพื่อดูผลจริง |

## เพิ่มสกิลใหม่
สร้าง `.claude/skills/<ชื่อ>/SKILL.md` ที่มี `name` และ `description` บอกว่าใช้เมื่อไร แล้วเพิ่มแถวในไฟล์นี้
