# คู่มือดูแลระบบ

## เว็บ 3 ที่อยู่
| เว็บ | ที่อยู่ | worker | config |
|---|---|---|---|
| ลูกค้า (+ API ทั้งหมด, cron, D1, ความลับ) | https://kin-taew-nee.kintaewnee.workers.dev | `kin-taew-nee` | `wrangler.jsonc` |
| ร้านค้า | https://kin-taew-nee-shop.kintaewnee.workers.dev | `kin-taew-nee-shop` | `wrangler.shop.jsonc` |
| แอดมิน | https://kin-taew-nee-admin.kintaewnee.workers.dev | `kin-taew-nee-admin` | `wrangler.admin.jsonc` |
- เว็บร้าน/แอดมินเป็น worker บาง ๆ (`worker/edge.ts`): หน้าเว็บชุดเดียวกัน · `/api/*` ส่งต่อไป `kin-taew-nee` ผ่าน service binding (ฐานข้อมูลเดียว ไม่ต้องใส่ความลับซ้ำ)
- เปิด `/shop` หรือ `/admin` บนเว็บลูกค้า → ส่งไปที่อยู่ใหม่ให้เอง · ลิงก์ข้ามเว็บในแอปก็ไปที่อยู่เต็มเอง (`shared/sites.ts`)
- ล็อกอินแยกตามเว็บ (คุกกี้ของใครของมัน) · บนเครื่องตัวเอง (`npm run dev`) ยังเป็นเว็บเดียวแบบเดิม
- เปลี่ยนชื่อ/ที่อยู่ workers.dev: แก้ `shared/site-config.ts` + ชื่อใน `wrangler.*.jsonc` + `APP_URL` ให้ตรงกัน · ย้ายไปโดเมนของตัวเอง: ดู "ย้ายไปโดเมนของตัวเอง" ด้านล่าง
- คำขอ API จากเว็บร้าน/แอดมินนับเป็น 1 คำขอในโควตาของแผน (คำขอที่ส่งต่อผ่าน service binding ไม่นับซ้ำ) · ไฟล์หน้าเว็บ (static) ไม่นับ · ตัวเลขโควตาดู [SCALING.md](SCALING.md)
- แอปมือถือ (อนาคต) ใช้ API เดียวกันด้วย token: ดู [APP-API.md](APP-API.md)

## Deploy
- **ปกติ**: merge PR เข้า `main` → Cloudflare Workers Builds รันแยก 3 ตัวพร้อมกัน ทุกตัว build ด้วย `npm run build`
  - `kin-taew-nee`: `npm run deploy:ci` (apply migration + deploy)
  - `kin-taew-nee-shop`: `npm run deploy:shop` · `kin-taew-nee-admin`: `npm run deploy:admin`
- ดูผล build: Cloudflare dashboard → Workers & Pages → เลือก worker → Deployments (GitHub แสดงเป็น check แยก 3 ตัว)
- deploy จากเครื่อง (ต้องล็อกอิน wrangler ด้วยบัญชีที่มีสิทธิ์): `npm run db:migrate:remote && npm run deploy` (ขึ้นครบทั้ง 3 เว็บ)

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
| ตรวจสลิปเติม Token → เพิ่ม Token / ไม่ผ่าน | ค่าบริการและ Token |
| ตั้งพร้อมเพย์รับเงิน, ราคาคลิก/แบนเนอร์, จำนวนช่อง, วันผ่อนผัน | ค่าบริการและ Token → บัญชีรับเงินและราคาโฆษณา |
| ยกเว้นค่าบริการ, เอาแบนเนอร์ลง (คืน token ตามวันที่เหลือได้), ปรับ token ด้วยมือ | ค่าบริการและ Token |
| ออกบิลค่าบริการทันที (ปกติ cron ทำเองทุกคืน 00:05) | ปุ่ม "ออกบิลตอนนี้" |

## เขียนข่าวบนเว็บกลาง
1. แอดมิน → สื่อสาร → โพสต์เว็บกลาง → เขียนโพสต์ใหม่ (ร่างบันทึกเอง)
2. กด "ขึ้นเว็บเลย" หรือตั้งเวลา · โพสต์ที่อยู่บนเว็บแก้แล้วต้องกด "บันทึกการแก้"
3. หน้าเดียวกันมี "ข้อมูลท้ายเว็บ": ชื่อเจ้าของเครื่องหมายการค้า อีเมลติดต่อ อีเมลสื่อ
4. อัตรา GP ที่ใช้เทียบอยู่ใน `worker/site/notes.ts` (`GP`, `GP_CHECKED`) ตรวจใหม่ทุก 3 เดือน

## ตั้งล็อกอิน Google แล้วปิดล็อกอินทดสอบ
1. Google Cloud Console → APIs & Services → Credentials → OAuth client (Web)
   - Authorized redirect URI ใส่ทั้ง 3 เว็บ (ล็อกอินแยกตามเว็บ):
     `https://kin-taew-nee.kintaewnee.workers.dev/api/auth/google/callback`
     `https://kin-taew-nee-shop.kintaewnee.workers.dev/api/auth/google/callback`
     `https://kin-taew-nee-admin.kintaewnee.workers.dev/api/auth/google/callback`
2. ใส่ secret: `npx wrangler secret put GOOGLE_CLIENT_ID` และ `GOOGLE_CLIENT_SECRET`
3. ทดสอบล็อกอิน Google ได้แล้ว → แก้ `wrangler.jsonc` ให้ `"DEV_LOGIN": "false"` → PR → merge
4. พอใส่ Google ครบ แอดมินต้องเข้าด้วย Google เท่านั้นอัตโนมัติ (แอดมินที่เข้าด้วยรหัสทดสอบจะถูกให้เข้าใหม่ด้วย Google) · แอดมินหลักอยู่ที่ secret `ADMIN_EMAILS` ของ Worker kin-taew-nee (ถอดจากหน้าเว็บไม่ได้ · แก้ด้วย `npx wrangler secret put ADMIN_EMAILS`) · เพิ่ม/ถอดแอดมินคนอื่นในเว็บแอดมิน หน้า "สิทธิ์แอดมิน" (ตาราง `admin_grants`)

## ปิด/เปิดโหมดทดลอง ("เข้าใช้แบบทดลอง")
- ช่วงทดสอบ: อีเมล `1234` รหัสผ่าน `1234` เข้าได้ทั้งเว็บลูกค้า เว็บร้านค้า และเว็บแอดมิน (แอดมินทดลองเห็นเฉพาะข้อมูลชุดทดลอง ดูได้อย่างเดียว)
- ร้านตัวอย่าง 5 ร้าน: อีเมล `shop1`–`shop5` รหัสผ่าน `1234` เข้าเป็นเจ้าของร้านนั้น (session ทดลอง: รับออเดอร์ เปิดปิดร้านได้ แก้ข้อมูลร้าน/พร้อมเพย์ไม่ได้) · ร้านจริงไม่มีรหัสแบบนี้
- ปิด: แก้ `wrangler.jsonc` ให้ `"DEMO_LOGIN": "false"` → PR → merge (deploy อัตโนมัติ) · ปุ่มทดลองและฟอร์ม 1234 หายทุกหน้าทั้ง 3 เว็บ (API อยู่ที่ worker หลักตัวเดียว) และคนที่ค้างอยู่ในบัญชีทดลองกลายเป็นผู้ไม่ได้เข้าสู่ระบบทันที
- ร้านทดลอง (`demo-try-shop`) ซ่อนจากหน้าแรก ค้นหา โฆษณา และไม่คิดค่าแพลตฟอร์ม · ข้อมูลทดลองไม่ต้องลบ ปล่อยไว้ได้
- เปิดใหม่: ตั้งกลับเป็น `"true"` · บัญชีและร้านทดลองสร้างเองตอนมีคนกดครั้งแรก

## ดูโควตารายวันในเว็บแอดมิน (ไม่บังคับ)
หน้าสถานะระบบเห็นพื้นที่ฐานข้อมูลได้เลย ส่วนจำนวนคำขอและการอ่านเขียนต่อวันต้องใช้กุญแจอ่านสถิติของ Cloudflare
1. Cloudflare → My Profile → API Tokens → Create Custom Token · สิทธิ์ **Account · Account Analytics · Read** อย่างเดียว เลือกเฉพาะบัญชีนี้
2. Workers → `kin-taew-nee` → Settings → Variables and Secrets → เพิ่มแบบ Secret 2 ตัว: `CF_ANALYTICS_TOKEN` (token จากข้อ 1) และ `CF_ACCOUNT_ID` (Account ID ในหน้า Workers) · **ห้ามใส่ใน repo หรือแชท**
3. เปิดหน้าสถานะระบบ ต้องเห็นครบ 4 แถบ · ถึง 60% และ 90% ระบบเตือนแอดมินเอง

## ล็อกอิน Google ในแอปมือถือ (เมื่อทำแอปลงสโตร)
- แอป Android/iOS ได้ ID token จาก Google Sign-In ของเครื่อง แล้วส่งมาที่ `POST /api/auth/app/google` (รายละเอียด [APP-API.md](APP-API.md))
- Google Cloud Console → Credentials → สร้าง OAuth client แบบ **Android** (ใส่ package name + SHA-1) และ/หรือ **iOS** (bundle id) ในโปรเจกต์เดียวกับเว็บ
- ใส่ client id ของแอป (ไม่ใช่ความลับ) ใน `wrangler.jsonc` → `vars` → `"GOOGLE_APP_CLIENT_IDS": "<android id>,<ios id>"` → PR → merge · ไม่ต้องมี client secret เพิ่ม
- แอป Android (`android-native/`) ขอ ID token ด้วย client id ของเว็บ (ได้จาก `GET /api/auth/config`) จึงไม่ต้องเพิ่มใน `GOOGLE_APP_CLIENT_IDS` แต่**ต้องมี OAuth client แบบ Android** (package `com.kintaewnee.customer` + SHA-1 ของกุญแจที่เซ็นแอป) ในโปรเจกต์ Google เดียวกัน ไม่งั้น Google ไม่ยอมให้ token · ดู `android-native/README.md`
- ถ้าแอปขอ ID token ด้วย client id ของเว็บ (`GOOGLE_CLIENT_ID`) ก็ใช้ได้เลยโดยไม่ต้องตั้งอะไรเพิ่ม · ยังไม่ได้ตั้งอะไรเลย = `/api/auth/app/google` ตอบ 503 `not_configured`

## แจ้งเตือนแอป Android (FCM) — ปิดไว้จนกว่าจะตั้ง
- Firebase Console → เพิ่มโปรเจกต์ (ฟรี) → เพิ่มแอป Android package `com.kintaewnee.customer` → โหลด `google-services.json` ใส่ `android-native/app/` (ไฟล์นี้ไม่ commit · ไม่มีไฟล์ = แอปไม่ขอ token)
- Project settings → Service accounts → Generate new private key → ได้ไฟล์ JSON → `npx wrangler secret put FCM_SERVICE_ACCOUNT` บน `kin-taew-nee` แล้ววางทั้งไฟล์ (หรือใส่ในหน้า Cloudflare → Workers → kin-taew-nee → Settings → Variables and Secrets) · **ห้ามใส่ใน repo หรือแชท**
- ไม่ตั้ง secret = เซิร์ฟเวอร์เก็บ token ไว้เฉย ๆ ไม่ส่ง · ต้องรัน migration `0037` ก่อน deploy

## ตั้งล็อกอิน LINE (ไม่บังคับ ปุ่มขึ้นเองเมื่อตั้งครบ)
1. LINE Developers Console → สร้าง Provider → สร้าง channel แบบ **LINE Login** (เว็บแอป)
   - Callback URL ใส่ทั้ง 3 เว็บ (ขึ้นบรรทัดใหม่คั่น): `https://kin-taew-nee.kintaewnee.workers.dev/api/auth/line/callback`, `https://kin-taew-nee-shop.kintaewnee.workers.dev/api/auth/line/callback`, `https://kin-taew-nee-admin.kintaewnee.workers.dev/api/auth/line/callback`
   - ขอสิทธิ์อีเมล (OpenID Connect → Email address permission) เพื่อให้บัญชี LINE ใช้อีเมลจริง ถ้าไม่ขอ ระบบผูกบัญชีด้วย LINE user id แทน
   - เปลี่ยน channel เป็น Published ก่อนให้คนนอกใช้
2. ใส่ secret: `npx wrangler secret put LINE_CHANNEL_ID` และ `LINE_CHANNEL_SECRET`

## เปิดสมัคร/เข้าสู่ระบบด้วยอีเมล + รหัสผ่าน (ปุ่มขึ้นเองเมื่อตั้งครบ)
ระบบต้องส่งอีเมลรหัสยืนยัน 6 หลัก (สมัคร/ลืมรหัสผ่าน) ผ่านผู้ให้บริการอีเมล · ยังไม่ตั้ง = ปุ่มอีเมลไม่ขึ้น ใช้ Google ตามเดิม
- **Brevo (แนะนำตอนยังไม่มีโดเมน)**: สมัคร brevo.com (ฟรีวันละ 300 ฉบับ) → Senders → เพิ่มอีเมลผู้ส่ง (เช่น Gmail ของร้าน) แล้วกดยืนยันในอีเมล → SMTP & API → API Keys → สร้าง key
- **Resend**: ต้องยืนยันโดเมนของตัวเองก่อน (ส่งจาก onboarding@resend.dev ได้แค่หาตัวเอง) เหมาะตอนมีโดเมนแล้ว
- ตั้ง 3 ค่าเป็น secret ของ worker หลัก (เว็บร้านใช้ API ตัวเดียวกัน):
  `npx wrangler secret put EMAIL_PROVIDER` (พิมพ์ `brevo` หรือ `resend`) · `npx wrangler secret put EMAIL_API_KEY` · `npx wrangler secret put EMAIL_FROM` (เช่น `กินแถวนี้ <you@gmail.com>` ต้องเป็นอีเมลที่ยืนยันไว้)
- เช็ก: `/api/auth/config` ต้องมี `"email": true` · ลองสมัครด้วยอีเมลตัวเอง (ดูกล่องจดหมายขยะด้วย)
- ส่งจาก Gmail ผ่าน Brevo บางทีเข้ากล่องขยะ · มีโดเมนแล้วควรย้ายไปส่งจากโดเมนตัวเอง (ตั้ง SPF/DKIM ตามที่ผู้ให้บริการบอก)
- แอดมินยังเข้าด้วย Google เท่านั้น (เว็บแอดมินไม่มีฟอร์มอีเมล · อีเมลแอดมินเข้าด้วยรหัสผ่านได้แค่สิทธิ์ลูกค้า)

## ย้ายไปโดเมนของตัวเอง (เช่น kintaewnee.com)
โค้ดพร้อมแล้ว เปลี่ยนแค่ค่าตั้งใน `shared/site-config.ts` · วันนี้ `customDomain` ว่าง = ใช้ workers.dev เหมือนเดิมทุกอย่าง
| ที่อยู่ใหม่ | worker |
|---|---|
| `https://kintaewnee.com` (+ `www.` ส่งไปหน้าหลัก) | `kin-taew-nee` (ลูกค้า) |
| `https://shop.kintaewnee.com` | `kin-taew-nee-shop` |
| `https://admin.kintaewnee.com` | `kin-taew-nee-admin` |
| `https://api.kintaewnee.com` | `kin-taew-nee` (API กลางสำหรับแอปมือถือ/ระบบอื่น) |
1. ซื้อโดเมนและเพิ่มเป็น zone ใน Cloudflare (บัญชีเดียวกับ Workers) — เจ้าของโปรเจกต์ทำเอง มีค่าใช้จ่ายรายปี
2. Cloudflare dashboard → Workers & Pages → แต่ละ worker → Settings → Domains & Routes → **Add Custom Domain** ตามตารางข้างบน (`kin-taew-nee` ใส่ 3 ชื่อ: โดเมนหลัก, `www.`, `api.`)
3. แก้ `shared/site-config.ts`: `customDomain: "kintaewnee.com"` · แก้ `APP_URL` ใน `wrangler.jsonc` เป็น `https://kintaewnee.com` → PR → merge
4. Google Cloud → OAuth client (Web) → เพิ่ม Authorized redirect URI ของที่อยู่ใหม่ 3 อัน (`https://kintaewnee.com/api/auth/google/callback`, `https://shop.kintaewnee.com/...`, `https://admin.kintaewnee.com/...`) · OAuth consent screen → Authorized domains เพิ่ม `kintaewnee.com` · LINE: เพิ่ม Callback URL ของที่อยู่ใหม่ (เก็บของเก่าไว้ก่อน)
5. ทดสอบล็อกอินทั้ง 3 เว็บบนที่อยู่ใหม่ · ที่อยู่ workers.dev เดิมยังใช้ได้ตามปกติ
6. ใช้ได้ครบแล้ว อยากให้ทุกคนไปที่อยู่ใหม่: ตั้ง `redirectWorkersDev: true` → เปิดหน้าเว็บบน workers.dev จะถูกส่งไปที่อยู่ใหม่ (ไม่ส่ง `/api` เพื่อไม่ให้แอป/คำขอค้างพัง)
- **คุกกี้**: บนโดเมนใหม่ เว็บลูกค้ากับเว็บร้านใช้ล็อกอินร่วมกัน (`shareLogin: true`, คุกกี้ `ktn_sid` ผูก `kintaewnee.com`) · เว็บแอดมินใช้คุกกี้แยก (`ktn_asid`) เข้าแยกเสมอ · ทุกคนต้องล็อกอินใหม่ 1 ครั้งตอนย้าย (คุกกี้ workers.dev ใช้ข้ามโดเมนไม่ได้) · ไม่อยากให้ใช้ร่วมกัน: `shareLogin: false`
- **CORS**: API ตอบเว็บของเราทุกที่อยู่ในตาราง (และ workers.dev) อัตโนมัติ เว็บอื่นเรียกด้วยคุกกี้ไม่ได้ · แอปมือถือไม่ต้องใช้ CORS
- ที่อยู่ทุกอย่างคำนวณใน `shared/sites.ts` (มี unit test) ไม่ต้องแก้ไฟล์อื่น
- ผูกโดเมนแล้วแคช edge (Cache API) ทำงานเต็มที่ ลดการอ่าน D1

## R2 (ที่เก็บไฟล์) — เปิดแล้ว 12 ธ.ค.
- `kin-taew-nee-slips` (binding `SLIPS`): สลิปและรูปทั้งหมด (`worker/services/storage.ts`) ไฟล์เก่าใน D1 ยังอ่านได้
- `kin-taew-nee-backups` (binding `BACKUPS`): ไฟล์สำรองฐานข้อมูลทุกคืน ดู "สำรองข้อมูล / กู้คืนฐานข้อมูล"
- ผูกไว้ที่ `kin-taew-nee` ที่เดียว (เว็บร้าน/แอดมินเรียก /api ผ่านตัวนี้) · bucket ต้องมีอยู่ก่อน deploy ไม่งั้น deploy ล้ม

## สำรองข้อมูล / กู้คืนฐานข้อมูล
**มีอะไรบ้าง**
| ชั้น | ครอบคลุม | ย้อนได้ |
|---|---|---|
| D1 Time Travel (เปิดเองอยู่แล้ว) | ทั้ง 6 ฐาน แยกทีละฐาน | 7 วัน (แผนฟรี) นาทีไหนก็ได้ |
| ไฟล์สำรองทุกคืน R2 `kin-taew-nee-backups` | ทุกตารางของทั้ง 6 ฐานในชุดเดียว | 30 วัน วันละชุด |
| สำเนารูปทุกคืน R2 `kin-taew-nee-backups/photos/` | ทุกรูปใน `kin-taew-nee-slips` (สลิป เมนู ร้าน แชท) | รูปล่าสุดชุดเดียว |

- cron ทุก 5 นาทีเริ่มหลังตี 3 เวลาไทย ครั้งละไม่เกิน 2,000 แถว เป็นไฟล์ `วันที่/ตาราง/00000.json` + `วันที่/manifest.json` (รายชื่อตาราง จำนวนแถว โครงสร้าง migration ล่าสุด) · ปกติเสร็จใน 10 นาที · ดูสถานะที่แอดมิน → สถานะระบบ
- ไม่สำรอง: session/รหัสเข้าระบบ, รหัสยืนยันอีเมล, โค้ดเชิญพนักงาน, เครื่องที่รับ Push, ตัวนับกันสแปม, สถานะการสำรอง (`BACKUP_SKIP` ใน `shared/backup.ts`) → หลังกู้คืนทุกคนต้องเข้าระบบใหม่
- **ล้มกลางคืน**: ระบบทำต่อจากจุดเดิมเองทุก 5 นาที และแจ้งแอดมินคืนละครั้ง · **ถึง 9 โมงยังไม่เสร็จ** (หรือไม่ได้เริ่ม) แจ้งอีกครั้งพร้อม Push · เปิดปิดได้ที่แอดมิน → การแจ้งเตือน → "โควตาและงานระบบ"
- แจ้งเตือนส่งจากระบบเดียวกัน ถ้าฐานหลักหรือ worker ล่มทั้งตัวจะไม่มีแจ้งเตือน (เว็บจะเปิดไม่ได้ด้วย)
- ไฟล์สำรองเปิดเงิน สลิป และแชทไม่ได้ถ้าไม่มี `DATA_KEY` และ `DATA_KEY_2` · เจ้าของต้องเก็บกุญแจทั้งสองไว้นอก Cloudflare

- **รูป** (`services/photo-backup.ts`): หลังตี 3 คัดลอกเฉพาะรูปใหม่หรือรูปที่เปลี่ยน รอบละไม่เกิน 40 รูป · รูปที่ระบบลบ (ครบกำหนด เปลี่ยนรูป ลบบัญชี) สำเนาถูกลบพร้อมกัน · รวมรูปจริงกับสำเนาไม่เกิน 10 GB ยังฟรี
- ไฟล์สำรองและสำเนารูปอยู่บัญชี Cloudflare เดียวกับระบบจริง ยังไม่มีชุดนอกบัญชี (เจ้าของเลือกยังไม่ทำ 31 ธ.ค. 2569) เข้าบัญชีไม่ได้ = กู้ไม่ได้

**รูปหาย**: ระบบเจอสำเนาที่ไม่มีต้นฉบับแล้วแจ้งแอดมิน · แอดมิน → สถานะระบบ → "กู้รูปที่หาย" ระบบทยอยคัดลอกกลับในไม่กี่นาที ไม่ทับรูปที่มีอยู่ · ที่เก็บรูปหายทั้งก้อน: สร้าง `kin-taew-nee-slips` ใหม่ชื่อเดิม deploy แล้วรอรอบหลังตี 3 หรือกดกู้

**เลือกวิธี**
- เพิ่งพังไม่เกิน 7 วัน และฐานยังอยู่ → วิธี ก
- เกิน 7 วัน ฐานถูกลบ หรือ Time Travel ใช้ไม่ได้ → วิธี ข

**ก. ย้อนเวลา (เร็วสุด)**
1. แอดมิน → สถานะระบบ → เปิดโหมดปิดปรับปรุง
2. ฐานเสริมที่เสียหายก่อน ฐานหลักท้ายสุด ใช้เวลาเดียวกันทุกฐาน: `npx wrangler d1 time-travel restore <ฐาน> --timestamp=<เวลา เช่น 2026-12-31T02:00:00+07:00>` · ฐานคือ `kin-taew-nee-notices` `-stats` `-chat` `-archive` `-places` แล้ว `kin-taew-nee`
3. จด bookmark ที่คำสั่งพิมพ์ออกมา ใช้ย้อนกลับได้ถ้าเลือกเวลาผิด
4. ย้อนฐานหลักแล้วสวิตช์ปิดปรับปรุงกลับเป็นค่าตอนนั้น เช็กเว็บทันที

**ข. กู้จากไฟล์สำรอง** ต้องมีสิทธิ์เข้าบัญชี Cloudflare (`npx wrangler login`)
1. เปิดโหมดปิดปรับปรุง
2. ฐานถูกลบไป: `npx wrangler d1 create <ชื่อเดิม>` (ฮ่องกงเหมือนเดิม ดูหัวข้อ "เปิดใช้ฐานข้อมูลแยก") ใส่ `database_id` ใหม่ใน `wrangler.jsonc` แล้ว `npm run db:migrate:remote`
3. `npm run db:backup-to-sql -- 2026-12-31` → ดึงไฟล์ ลองกู้ในหน่วยความจำก่อน (จำนวนแถวไม่ตรงหรือโครงสร้างไม่เข้ากัน = หยุด ไม่ได้ไฟล์) แล้วเขียน SQL **แยกฐานละไฟล์** พร้อมพิมพ์คำสั่งที่ต้องรัน
4. จดเวลาตอนนี้ไว้ใช้กับวิธี ก ถ้าต้องถอย แล้วรันคำสั่งตามลำดับที่พิมพ์ **ฐานเสริมก่อน ฐานหลักท้ายสุด** (ฐานหลักเก็บสวิตช์ปิดปรับปรุง กู้แล้วร้านรับออเดอร์ได้ทันที)
5. `npm run db:backup-to-sql -- 2026-12-31 --compare --remote` → ต้องขึ้น "จำนวนแถวตรงทุกตาราง ทุกฐาน"
6. เปิดเว็บดูร้าน เมนู ออเดอร์ แชท · ลบไฟล์ `restore-*.sql` (มีข้อมูลจริง ห้าม commit)
7. บัญชีที่ลูกค้าลบหลังวันสำรองจะกลับมา ให้ลบซ้ำ · ออเดอร์หลังตี 3 ของวันนั้นไม่อยู่ในชุดนี้ · รูปที่ถูกลบไปแล้วไม่กลับมา

**ทำไมต้องแยกไฟล์ตามฐาน**: ถ้าใส่ทุกอย่างลงฐานหลัก ตัวย้าย (`db-move.ts`) ไม่ทับแถวเก่าที่ค้างในฐานเสริม ข้อมูลจะปนกัน

**ซ้อม** (ไม่แตะของจริง)
- `npm run db:restore-drill`: ข้อมูลจำลองในเครื่อง สำรอง ลบทุกฐาน กู้ เทียบทุกตาราง และเปิดเว็บเทียบ · ราว 4 นาที · รันได้หลังตี 3
- `npm run db:backup-to-sql -- <วันที่> --check`: ลองกู้ไฟล์สำรองจริงในหน่วยความจำอย่างเดียว ไม่เขียนไฟล์ ไม่แตะฐานข้อมูล
| วันที่ซ้อม | ชุดที่ใช้ | ผล |
|---|---|---|
| 31 ธ.ค. 2569 | ข้อมูลจำลองในเครื่อง 73 ตาราง 3,298 แถว ครบ 6 ฐาน | ดึงไฟล์และกู้ครบใน 37 วินาที แถวตรงทุกตาราง หน้าร้านและออเดอร์เหมือนเดิม |

ปัญหาที่เจอตอนซ้อมและแก้แล้ว: ขั้นตอนเดิมกู้ลงฐานเดียวทำให้ฐานเสริมมีของเก่าปน · สถานะการสำรองที่ถูกกู้กลับมาทำให้ cron เขียนทับไฟล์สำรองของวันนั้น · มีคนใช้ระหว่างสำรองทำให้แถวซ้ำหรือหายและไฟล์กู้คืนล้มทั้งไฟล์

## ความลับที่ต้องมีบนจริง
`DATA_KEY` (เข้ารหัสข้อมูลเงิน) และ `VAPID_PRIVATE_JWK` (Push) — ตั้งด้วย `npx wrangler secret put <ชื่อ>` · รายละเอียดใน SECURITY.md
- สร้าง `DATA_KEY`: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` (**สำรองไว้ ห้ามหาย**)
- หลังตั้ง `DATA_KEY` ครั้งแรก: แอดมินเรียก `POST /api/admin/maintenance/encrypt` (หรือรอ cron คืนนั้น) เพื่อเข้ารหัสข้อมูลเก่า
- รันในเครื่อง: ใส่ค่าทดสอบใน `.dev.vars` (ไม่ commit)

## ตรวจสลิปกับธนาคาร (SlipXPay)
- secret `SLIPXPAY_API_KEY` บน `kin-taew-nee` ตัวหลักตัวเดียว · ช่อง IP ที่ SlipXPay เว้นว่าง (Workers ไม่มี IP ประจำ)
- ปิดใช้: ลบ secret นี้ ระบบกลับไปใช้การตรวจของเราเองทันที
- ดูผลตรวจ เครดิต และลูกค้าที่ส่งสลิปผิดปกติ: แอดมิน เงิน › ตรวจสลิป · เหลือ 20 เครดิตแอดมินได้แจ้งเตือน
- เครดิตหมดหรือกุญแจเสีย: แอดมินได้แจ้งเตือนวันละครั้ง ระหว่างนั้นใช้ระบบของเรา
- ชื่อบัญชีรับเงินในแอดมินต้องเป็นชื่อ-นามสกุลตรงกับธนาคาร ไม่งั้นเทียบผู้รับไม่ได้และต้องอนุมัติเอง

## เปลี่ยนกุญแจ DATA_KEY
**ห้ามแก้หรือลบ `DATA_KEY` ก่อนครบขั้นตอน** ข้อมูลเดิมจะเปิดไม่ได้ทันที
1. เจ้าของสร้างกุญแจใหม่ในเครื่องตัวเอง (คำสั่งเดียวกับด้านบน) แล้วเก็บใน password manager ก่อน
2. Cloudflare → Workers → `kin-taew-nee` (ตัวหลักตัวเดียว ไม่ใช่ `-shop` / `-admin`) → Settings → Variables and Secrets → Add → ชนิด Secret ชื่อ `DATA_KEY_2` วางค่า แล้ว Deploy
3. ระบบทำต่อเอง (`services/rekey.ts` ทุก 5 นาที): ของใหม่ใช้กุญแจใหม่ทันที ของเก่าทยอยเปลี่ยนทุกตาราง ทุกฐาน และทุกไฟล์ใน R2 · ดูความคืบหน้า: `SELECT value FROM platform_settings WHERE key = 'rekey_state'` หรือ log ที่ขึ้นต้น `rekey`
4. ครบแล้วแอดมินได้แจ้งเตือนพร้อมวันที่ลบ `DATA_KEY` ได้ (31 วันหลังเสร็จ เพราะไฟล์สำรองรายคืนเก็บ 30 วันและยังเข้ารหัสด้วยกุญแจเก่า)
5. ก่อนลบ: `rekey_state` ต้องมี `done_at` และ `broken` = 0 · ลบแล้วกันสลิปซ้ำของเก่ายังทำงาน (เก็บตัวคำนวณแฮชเดิมไว้แบบเข้ารหัส `slip_hash_seed_1`)

- ใส่ `DATA_KEY_2` ผิดรูปแบบ: ระบบใช้กุญแจเดิมต่อ และเตือนแอดมินวันละครั้ง
- ใส่แล้วห้ามแก้หรือลบ `DATA_KEY_2` ของใหม่เข้ารหัสด้วยค่านี้แล้ว · ห้ามย้อนโค้ดไปก่อนรุ่นที่รู้จัก `enc2:`
- รหัสยืนยันทางอีเมลที่ขอไว้ก่อนใส่กุญแจ (อายุ 15 นาที) ใช้ไม่ได้ ให้ขอใหม่
- กู้ข้อมูลจากไฟล์สำรองเก่าหลังเสร็จ: ใส่ `DATA_KEY` เดิม แล้วลบแถว `rekey_state` เพื่อไล่ใหม่

## ข้อมูลตัวอย่าง
- ใส่: `scripts/db/seed-demo.sql` แล้ว `seed-demo-photos.sql` · ลบทั้งหมด: `scripts/db/remove-demo.sql`
- รันบนจริง: `npx wrangler d1 execute kin-taew-nee --remote --file <ไฟล์>`

## ดู log / หาบั๊กบนจริง
- Cloudflare → `kin-taew-nee` → Logs (เปิด observability ไว้แล้ว) · cron ค่าแพลตฟอร์ม log ขึ้นต้นด้วย `billing`, ลบข้อมูลเก่า/เข้ารหัสย้อนหลัง ขึ้นต้นด้วย `cleanup`
- ใครทำอะไรในแอปแอดมิน: ตาราง `admin_audit`

## ช่องทางเข้าสู่ระบบ: ช่องที่เตรียมไว้ (เจ้าของจะมาต่อทีหลัง 25 ธ.ค.)
โค้ดครบทุกช่องแล้ว ใส่ค่าแล้วปุ่มขึ้นเอง ยังไม่ใส่ = ปุ่มไม่ขึ้น ไม่มีปุ่มที่กดแล้วพัง

| ช่องทาง | สถานะ | สิ่งที่ต้องใส่ | ใส่ที่ไหน |
|---|---|---|---|
| Google เว็บ 3 เว็บ + แอปลูกค้า iOS | ใช้ได้แล้ว | - | - |
| Google แอปร้านค้า iOS | ใช้ client ของแอปลูกค้าไปก่อน | iOS OAuth client ของ `com.kintaewnee.shop` | `ios-shop/KinTaewNeeShop/App/Config.swift` (`googleIOSClientID`) + ต่อท้าย `GOOGLE_APP_CLIENT_IDS` ใน `wrangler.jsonc` |
| Apple แอป iOS ทั้งสอง | รอบัญชี Apple Developer | เปิดความสามารถใน App ID | หัวข้อ "Sign in with Apple" ด้านล่าง (`APPLE_APP_CLIENT_IDS` ใส่ให้แล้ว) |
| อีเมล + รหัสผ่าน (เว็บ + iOS + Android) | รอบัญชีส่งอีเมล | `EMAIL_PROVIDER` `EMAIL_API_KEY` `EMAIL_FROM` | `npx wrangler secret put …` (หัวข้ออีเมลด้านบน) |
| LINE เว็บ | รอ channel | `LINE_CHANNEL_ID` `LINE_CHANNEL_SECRET` | `npx wrangler secret put …` (หัวข้อ LINE ด้านบน) |
| LINE ในแอป iOS | หลังบ้านพร้อม (`/auth/app/line`) ปุ่มในแอปยังไม่ทำ | channel เดียวกับเว็บ + LINE SDK | ทำเมื่อเจ้าของต้องการ |

เช็กว่าช่องไหนเปิดแล้ว: เปิด `/api/auth/config` ของเว็บลูกค้า

## Sign in with Apple
1. ต้องมี Apple Developer Program · Certificates, Identifiers & Profiles → Identifiers → `com.kintaewnee.customer` และ `com.kintaewnee.shop` → ติ๊ก **Sign in with Apple** (ตัวร้านค้าเลือก "Group with an existing primary App ID" = ตัวลูกค้า จะได้เป็นบัญชีเดียวกัน)
2. ไฟล์ `Release.entitlements` ของทั้งสองแอปใส่ไว้แล้วและใช้เฉพาะแบบ Release · ลงเครื่องตัวเองจาก Xcode (Debug ทีมฟรี) ปุ่มจะซ่อนเอง
3. ยกเลิกสิทธิ์ตอนลบบัญชี: Keys → สร้างคีย์ใหม่ ติ๊ก Sign in with Apple เลือกแอปลูกค้าเป็น primary → ดาวน์โหลด `.p8` (ได้ครั้งเดียว) แล้วตั้ง secret ของ worker `kin-taew-nee`: `APPLE_TEAM_ID` `APPLE_KEY_ID` `APPLE_KEY_P8` (วางทั้งไฟล์)
   ยังไม่ตั้ง = เข้าและลบบัญชีได้ แต่ชื่อแอปยังค้างใน Apple ID ของผู้ใช้

## เปิดใช้ฐานข้อมูลแยก (ถามเจ้าของก่อนทำบนระบบจริง)
ทำตอนคนใช้น้อย เช่น ตี 3 ถึง 5 · ระหว่างย้ายไม่กี่นาที แชทและแจ้งเตือนเก่าอาจยังไม่ขึ้น ออเดอร์และเงินไม่กระทบ
1. ✅ 28 ธ.ค. 2569 สร้าง D1 ใหม่ 4 ฐาน `kin-taew-nee-notices` `-stats` `-chat` `-archive` · **ต้องอยู่ฮ่องกง (HKG) เหมือนฐานหลัก** ดูจาก `meta.served_by_colo` ได้ที่อื่นให้ลบฐานเปล่าแล้วสร้างใหม่
2. ✅ PR ที่ 1: เพิ่ม binding ทั้ง 4 ใน `wrangler.jsonc` (`migrations_dir` = `migrations-side/<ฐาน>`) และเพิ่ม `wrangler d1 migrations apply` ของแต่ละฐานใน `deploy:ci` · ยังไม่ตั้ง `DB_SPLIT` · ตรวจว่าเว็บปกติ
3. ✅ 28 ธ.ค. 2569 PR ที่ 2: ตั้ง `"DB_SPLIT": "notices,stats,archive"` · ดู log `db-move` จนไม่มีอะไรย้ายแล้ว เทียบจำนวนแถวกับก่อนย้าย
4. ✅ 31 ธ.ค. 2569 เพิ่ม `chat` (เจ้าของสั่งย้ายตอนเช้าเพราะไม่มีคนใช้)
- **ถอยกลับ**: เอาชื่อฐานออกจาก `DB_SPLIT` แล้ว deploy · cron ย้ายข้อมูลกลับเอง ห้ามลบ binding ก่อนย้ายกลับครบ
