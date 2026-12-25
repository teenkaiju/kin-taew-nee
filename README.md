# กินแถวนี้

ระบบสั่งอาหารร้านหลัง มจพ — รับที่ร้าน / ร้านส่ง / กินที่ร้าน ลูกค้าจ่ายด้วย QR พร้อมเพย์เข้าบัญชีร้านโดยตรง

## โครงสร้าง
**เริ่มอ่านที่ [docs/HANDOFF.md](docs/HANDOFF.md)** · โครงสร้างโค้ด [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · ทำงานร่วมกัน: [CONTRIBUTING.md](CONTRIBUTING.md)

- `src/` หน้าเว็บ 3 แอปในโปรเจกต์เดียว (`features/customer`, `features/shop`, `features/admin`) · บนเว็บจริงแยกเป็น 3 ที่อยู่ (ดู docs/RUNBOOK.md "เว็บ 3 ที่อยู่")
  - ลูกค้า: `/`, `/s/:shopId`, `/s/:shopId/checkout`, `/o/:orderId`, `/orders`, `/account`
  - ร้านค้า: `/shop`, `/shop/menu`, `/shop/settings`, `/shop/refunds`, `/shop/tokens`
  - เจ้าของเว็บ: `/admin`, `/admin/disputes`, `/admin/billing`
- `worker/` API (Hono บน Cloudflare Workers) — `/api/*` · `worker/edge.ts` worker หน้าเว็บร้านค้า/แอดมิน (ส่ง API ต่อไป worker หลัก)
- `shared/` โค้ดที่ใช้ร่วมกันทั้งสองฝั่ง
- แอปมือถือ: `ios/customer/` แอปลูกค้า iOS · `ios/shop/` แอปร้านค้า iOS · `android/customer/` แอปลูกค้า Android · `android/shop/` แอปร้านค้า Android (เปิดโปรเจกต์ใน Xcode / Android Studio จากโฟลเดอร์ของแต่ละแอป)
- `migrations/` schema ของ D1 · `scripts/db/` ข้อมูลตัวอย่าง · `tests/unit/` unit test

## เริ่มพัฒนา
ต้องใช้ Node 22 ขึ้นไป (`.nvmrc`)
```bash
npm install
npm run db:migrate:local
npm run dev:api             # API ที่ :8787
npm run dev                 # หน้าเว็บที่ :5173 (proxy /api ไป :8787)
```

## ตรวจก่อน push
```bash
npm run check               # typecheck + test + format:check + build
npm run format              # จัดรูปแบบโค้ดอัตโนมัติ
```

## Deploy
push เข้า `main` แล้ว Cloudflare Workers Builds จะ build + apply migration + deploy ให้เอง ครบ 3 เว็บ (`npm run deploy:ci`, `deploy:shop`, `deploy:admin`)
ถ้าจะ deploy จากเครื่อง: `npm run db:migrate:remote && npm run deploy`

## ตั้งค่า
| ชื่อ | ที่ไหน | ใช้ทำอะไร |
|---|---|---|
| `ADMIN_EMAILS` | secret | อีเมลแอดมินหลัก (คั่นด้วย ,) · เป็น secret เพราะ repo เป็นสาธารณะ |
| `DEV_LOGIN` | vars | `true` = เปิดเข้าสู่ระบบแบบทดสอบ ปิดก่อนใช้งานจริง |
| `DEV_LOGIN_CODE` | secret | รหัสที่ต้องกรอกตอนเข้าสู่ระบบแบบทดสอบ (ตอนนี้ไม่ได้ตั้ง เพราะปิด DEV_LOGIN แล้ว) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | secret | Google login (redirect: `<APP_URL>/api/auth/google/callback`) |
| `SLIPS` | r2 binding | เก็บรูปสลิป (ถ้าไม่มี จะเก็บใน D1 ตาราง `slip_blobs`) |

## ยังไม่ได้ทำ
OCR สลิป (อ่านยอด/ชื่อผู้รับจากรูป), Apple login, รอบโต๊ะ (สั่งเพิ่ม), เวลาเปิด-ปิดร้าน
