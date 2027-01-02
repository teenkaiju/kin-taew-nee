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
สร้างไฟล์ `.dev.vars` (ห้าม commit) ใส่ `DEV_LOGIN_CODE=อะไรก็ได้` และ `ADMIN_EMAILS=อีเมลของคุณ` (ถ้าจะทดสอบหน้าแอดมิน) แล้วเปิด 2 terminal:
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

ทดสอบแบบเปิดหน้าเว็บแล้วกดจริง (GitHub รันให้ทุก PR อยู่แล้ว · ใช้หลังบ้านจำลองในเครื่อง ไม่แตะเว็บจริง)

```bash
npx playwright install chromium   # ครั้งแรกครั้งเดียว
npm run build && bash scripts/ci-shop-backend.sh
for f in seed-ci-customer seed-e2e; do npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc --file scripts/db/$f.sql; done
npx playwright test
```
แล้วเปิด PR บน GitHub → ขอรีวิว → แก้ตามคอมเมนต์ → กด **Squash and merge** → ลบ branch

ส่ง commit ใหม่ใน PR เดิม GitHub จะหยุดรอบตรวจของ commit เก่าเอง (ขึ้นว่า cancelled) ดูผลเฉพาะ commit ล่าสุด

## ทดสอบแอป iOS บน Mac ของเรา
ไม่ต้องรอคิวเครื่อง Mac ของ GitHub (ต้องมี Xcode และเครื่องจำลอง iOS)
```bash
bash scripts/mac-test.sh ชื่อbranch all   # หรือ shop / customer
```
ทำงานในโฟลเดอร์แยก `~/kin-taew-nee-test` ใช้หลังบ้านจำลองในเครื่อง ผลและภาพหน้าจออยู่ใน `results`

อยากลองกดเองก่อนรวมโค้ด: `bash scripts/mac-try.sh ชื่อbranch` เปิดแอปลูกค้า แอปร้าน และเว็บพร้อมข้อมูลตัวอย่าง ไม่แตะข้อมูลจริง

## ชื่อ branch
| ขึ้นต้น | ใช้เมื่อ |
|---|---|
| `feat/` | เพิ่มความสามารถใหม่ |
| `fix/` | แก้บั๊ก |
| `ui/` | ปรับหน้าตาอย่างเดียว |
| `android/` | งานในแอป Android |
| `docs/` | เอกสาร |
| `chore/` | ตั้งค่า เครื่องมือ อัปเดต package |

## ฐานข้อมูล (สำคัญ)
- เปลี่ยน schema = เพิ่มไฟล์ใหม่ใน `migrations/` เลขถัดไปเท่านั้น **ห้ามแก้ไฟล์ migration เก่า**
- ถ้าสองคนสร้าง migration เลขเดียวกัน คนที่ merge ทีหลังเปลี่ยนเลขไฟล์ตัวเองก่อน merge
- migration รันบนฐานข้อมูลจริงเองตอน merge เข้า `main` — ระวังคำสั่งลบข้อมูล

## ห้าม commit
`.dev.vars`, รหัส/โทเคน/คีย์ใด ๆ, ข้อมูลลูกค้าจริง, รูปที่ไม่มีสิทธิ์ใช้

## แบ่งงานกัน
- **แยกตามแพลตฟอร์ม:** ทีมเว็บ + iOS ทำเว็บ หลังบ้าน และ iOS · คนทำ Android ทำ `android-native/` และ `android-shop-native/` · กติกาและคิวงาน: [docs/ANDROID.md](docs/ANDROID.md)
- งานทุกชิ้นเปิดเป็น **Issue** (มีแบบฟอร์มให้) แล้ว assign คนรับผิดชอบ
- ดูภาพรวมที่แท็บ **Projects** ของ repo
- โครงสร้างโค้ดและกติกาการเขียน: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
