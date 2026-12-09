# ทำงานร่วมกันใน กินแถวนี้

## กติกาหลัก
1. **ห้าม push เข้า `main` ตรง ๆ** — `main` ขึ้นเว็บจริงอัตโนมัติทุกครั้ง
2. ทำงานใน branch ของตัวเอง แล้วเปิด **Pull Request (PR)** ให้อีกคนรีวิวก่อนรวม
3. 1 PR = 1 เรื่อง (เล็กพอให้รีวิวจบใน 15 นาที)
4. ก่อน push รัน `npm run check` ให้ผ่าน (typecheck + test + format + build) — GitHub จะรันให้อีกรอบใน PR

## เริ่มงานครั้งแรก
```bash
git clone https://github.com/teenkaiju/kin-taew-nee.git
cd kin-taew-nee
npm install
npm run db:migrate:local
npx wrangler d1 execute kin-taew-nee --local --file scripts/db/seed-demo.sql
npx wrangler d1 execute kin-taew-nee --local --file scripts/db/seed-demo-photos.sql
```
สร้างไฟล์ `.dev.vars` (ห้าม commit) ใส่ `DEV_LOGIN_CODE=อะไรก็ได้` แล้วเปิด 2 terminal:
```bash
npm run dev:api   # API :8787
npm run dev       # หน้าเว็บ :5173
```

## ทุกงาน
```bash
git switch main && git pull
git switch -c feat/ชื่องานสั้นๆ      # หรือ fix/… docs/…
# … แก้โค้ด …
npm run check
git add -A && git commit -m "อธิบายสิ่งที่เปลี่ยน"
git push -u origin feat/ชื่องานสั้นๆ
```
แล้วเปิด PR บน GitHub → ขอรีวิว → แก้ตามคอมเมนต์ → กด **Squash and merge** → ลบ branch

## ชื่อ branch
| ขึ้นต้น | ใช้เมื่อ |
|---|---|
| `feat/` | เพิ่มความสามารถใหม่ |
| `fix/` | แก้บั๊ก |
| `ui/` | ปรับหน้าตาอย่างเดียว |
| `docs/` | เอกสาร |
| `chore/` | ตั้งค่า เครื่องมือ อัปเดต package |

## ฐานข้อมูล (สำคัญ)
- เปลี่ยน schema = เพิ่มไฟล์ใหม่ใน `migrations/` เลขถัดไปเท่านั้น **ห้ามแก้ไฟล์ migration เก่า**
- ถ้าสองคนสร้าง migration เลขเดียวกัน คนที่ merge ทีหลังเปลี่ยนเลขไฟล์ตัวเองก่อน merge
- migration รันบนฐานข้อมูลจริงเองตอน merge เข้า `main` — ระวังคำสั่งลบข้อมูล

## ห้าม commit
`.dev.vars`, รหัส/โทเคน/คีย์ใด ๆ, ข้อมูลลูกค้าจริง, รูปที่ไม่มีสิทธิ์ใช้

## แบ่งงานกัน
- งานทุกชิ้นเปิดเป็น **Issue** (มีแบบฟอร์มให้) แล้ว assign คนรับผิดชอบ
- ดูภาพรวมที่แท็บ **Projects** ของ repo
- โครงสร้างโค้ดและกติกาการเขียน: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## ใช้ AI ช่วยเขียนโค้ด
กติกาสำหรับ AI อยู่ใน `AGENTS.md` (ไฟล์เดียวใช้ร่วมกันทุกตัว)
- **Claude Code**: เปิดในโฟลเดอร์ repo ได้เลย อ่าน `CLAUDE.md` → `AGENTS.md` เอง
- **Gemini CLI**: `npm install -g @google/gemini-cli` → `cd kin-taew-nee` → `gemini` (อ่าน `AGENTS.md` ผ่าน `.gemini/settings.json` เอง)
- AI ทุกตัวต้องทำงานใน branch และเปิด PR เหมือนคน — คนต้องรีวิวก่อน merge เสมอ
