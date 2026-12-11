# คู่มือดูแลระบบ

## Deploy
- **ปกติ**: merge PR เข้า `main` → Cloudflare Workers Builds รัน `npm run build` แล้ว `npm run deploy:ci` (apply migration + deploy) เอง
- ดูผล build: Cloudflare dashboard → Workers & Pages → `kin-taew-nee` → Deployments
- deploy จากเครื่อง (ต้องล็อกอิน wrangler ด้วยบัญชีที่มีสิทธิ์): `npm run db:migrate:remote && npm run deploy`

## ย้อนเวอร์ชัน (เว็บพัง)
1. Cloudflare → `kin-taew-nee` → Deployments → เลือกเวอร์ชันก่อนหน้า → **Rollback** (เร็วสุด)
2. แล้วแก้ใน GitHub: `git revert <commit>` → PR → merge
- ⚠️ rollback โค้ดไม่ย้อน migration — ถ้า migration ใหม่ทำให้พัง ต้องเขียน migration ใหม่แก้ (ห้ามลบไฟล์ migration ที่รันไปแล้ว)

## Migration (เปลี่ยนโครงสร้างฐานข้อมูล)
- เพิ่มไฟล์ `migrations/000N_ชื่อ.sql` เลขถัดไป · ทดสอบ `npm run db:migrate:local` · merge แล้วรันบนจริงเอง
- ห้ามแก้หรือลบไฟล์ migration ที่ merge แล้ว

## งานแอดมินประจำ (ในแอป `/admin`)
| งาน | ที่ไหน |
|---|---|
| อนุมัติร้านใหม่ | ภาพรวม + อนุมัติร้าน |
| ตัดสินเรื่องไม่ได้รับเงิน/ธงลูกค้า | เรื่องร้องเรียนและธง |
| ตรวจสลิปเติม Token → เพิ่ม Token / ไม่ผ่าน | Token และค่าแพลตฟอร์ม |
| ตั้งพร้อมเพย์รับเงิน, ราคาคลิก/แบนเนอร์, จำนวนช่อง, วันผ่อนผัน | Token และค่าแพลตฟอร์ม → บัญชีรับเงินและราคาโฆษณา |
| ยกเว้นค่าแพลตฟอร์ม, เอาแบนเนอร์ลง (คืน token ตามวันที่เหลือได้), ปรับ token ด้วยมือ | Token และค่าแพลตฟอร์ม |
| ออกบิล/เก็บค่าแพลตฟอร์มทันที (ปกติ cron ทำเองทุกคืน 00:05) | ปุ่ม "ออกบิล / เก็บเงินตอนนี้" |

## ตั้งล็อกอิน Google แล้วปิดล็อกอินทดสอบ
1. Google Cloud Console → APIs & Services → Credentials → OAuth client (Web)
   - Authorized redirect URI: `https://kin-taew-nee.kintaewnee.workers.dev/api/auth/google/callback`
2. ใส่ secret: `npx wrangler secret put GOOGLE_CLIENT_ID` และ `GOOGLE_CLIENT_SECRET`
3. ทดสอบล็อกอิน Google ได้แล้ว → แก้ `wrangler.jsonc` ให้ `"DEV_LOGIN": "false"` → PR → merge
4. พอใส่ Google ครบ แอดมินต้องเข้าด้วย Google เท่านั้นอัตโนมัติ (แอดมินที่เข้าด้วยรหัสทดสอบจะถูกให้เข้าใหม่ด้วย Google) · อีเมลแอดมินอยู่ที่ `ADMIN_EMAILS`

## ปิด/เปิดโหมดทดลอง ("เข้าใช้แบบทดลอง")
- ช่วงทดสอบ: อีเมล `1234` รหัสผ่าน `1234` เข้าได้ทั้งหน้าลูกค้า /shop และ /admin (แอดมินทดลองเห็นเฉพาะข้อมูลชุดทดลอง ดูได้อย่างเดียว)
- ร้านตัวอย่าง 5 ร้าน: อีเมล `shop1`–`shop5` รหัสผ่าน `1234` เข้าเป็นเจ้าของร้านนั้น (session ทดลอง: รับออเดอร์ เปิดปิดร้านได้ แก้ข้อมูลร้าน/พร้อมเพย์ไม่ได้) · ร้านจริงไม่มีรหัสแบบนี้
- ปิด: แก้ `wrangler.jsonc` ให้ `"DEMO_LOGIN": "false"` → PR → merge (deploy อัตโนมัติ) · ปุ่มทดลองและฟอร์ม 1234 หายทุกหน้า และคนที่ค้างอยู่ในบัญชีทดลองกลายเป็นผู้ไม่ได้เข้าสู่ระบบทันที
- ร้านทดลอง (`demo-try-shop`) ซ่อนจากหน้าแรก ค้นหา โฆษณา และไม่คิดค่าแพลตฟอร์ม · ข้อมูลทดลองไม่ต้องลบ ปล่อยไว้ได้
- เปิดใหม่: ตั้งกลับเป็น `"true"` · บัญชีและร้านทดลองสร้างเองตอนมีคนกดครั้งแรก

## ตั้งล็อกอิน LINE (ไม่บังคับ ปุ่มขึ้นเองเมื่อตั้งครบ)
1. LINE Developers Console → สร้าง Provider → สร้าง channel แบบ **LINE Login** (เว็บแอป)
   - Callback URL: `https://kin-taew-nee.kintaewnee.workers.dev/api/auth/line/callback`
   - ขอสิทธิ์อีเมล (OpenID Connect → Email address permission) เพื่อให้บัญชี LINE ใช้อีเมลจริง ถ้าไม่ขอ ระบบผูกบัญชีด้วย LINE user id แทน
   - เปลี่ยน channel เป็น Published ก่อนให้คนนอกใช้
2. ใส่ secret: `npx wrangler secret put LINE_CHANNEL_ID` และ `LINE_CHANNEL_SECRET`

## เปิด R2 (ที่เก็บสลิป/รูป)
1. Cloudflare dashboard → R2 → เปิดใช้งาน → สร้าง bucket `kin-taew-nee-slips`
2. ปลดคอมเมนต์ส่วน `r2_buckets` ใน `wrangler.jsonc` (binding `SLIPS`) → PR → merge
3. โค้ดจะใช้ R2 เองเมื่อมี binding (`worker/services/storage.ts`) ไฟล์เก่าใน D1 ยังอ่านได้

## ความลับที่ต้องมีบนจริง
`DATA_KEY` (เข้ารหัสข้อมูลเงิน) และ `VAPID_PRIVATE_JWK` (Push) — ตั้งด้วย `npx wrangler secret put <ชื่อ>` · รายละเอียดใน SECURITY.md
- สร้าง `DATA_KEY`: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` (**สำรองไว้ ห้ามหาย**)
- หลังตั้ง `DATA_KEY` ครั้งแรก: แอดมินเรียก `POST /api/admin/maintenance/encrypt` (หรือรอ cron คืนนั้น) เพื่อเข้ารหัสข้อมูลเก่า
- รันในเครื่อง: ใส่ค่าทดสอบใน `.dev.vars` (ไม่ commit)

## ข้อมูลตัวอย่าง
- ใส่: `scripts/db/seed-demo.sql` แล้ว `seed-demo-photos.sql` · ลบทั้งหมด: `scripts/db/remove-demo.sql`
- รันบนจริง: `npx wrangler d1 execute kin-taew-nee --remote --file <ไฟล์>`

## ดู log / หาบั๊กบนจริง
- Cloudflare → `kin-taew-nee` → Logs (เปิด observability ไว้แล้ว) · cron ค่าแพลตฟอร์ม log ขึ้นต้นด้วย `billing`, ลบข้อมูลเก่า/เข้ารหัสย้อนหลัง ขึ้นต้นด้วย `cleanup`
- ใครทำอะไรในแอปแอดมิน: ตาราง `admin_audit`
