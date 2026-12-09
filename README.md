# กินแถวนี้

ระบบสั่งอาหารร้านหลัง มจพ — รับที่ร้าน / ร้านส่ง / กินที่ร้าน ลูกค้าจ่ายด้วย QR พร้อมเพย์เข้าบัญชีร้านโดยตรง

## โครงสร้าง
- `worker/` API (Hono บน Cloudflare Workers) — `/api/*`
- `src/` หน้าเว็บ (React + Vite, build ด้วย preact/compat) 3 แอปในโปรเจกต์เดียว
  - ลูกค้า: `/`, `/s/:shopId`, `/s/:shopId/checkout`, `/o/:orderId`, `/orders`
  - ร้านค้า: `/shop`, `/shop/menu`, `/shop/settings`
  - เจ้าของเว็บ: `/admin`
- `migrations/` schema ของ D1
- `tests/` unit test (QR พร้อมเพย์, QR สลิป, ค่าส่ง)

## รันในเครื่อง
```bash
npm install
npm run db:migrate:local
npx wrangler dev            # API ที่ :8787
npm run dev                 # หน้าเว็บที่ :5173 (proxy /api ไป :8787)
npm test
```

## Deploy
```bash
npm run build
npm run db:migrate:remote
npx wrangler deploy
```

## ตั้งค่า
| ชื่อ | ที่ไหน | ใช้ทำอะไร |
|---|---|---|
| `ADMIN_EMAILS` | vars | อีเมลแอดมิน (คั่นด้วย ,) |
| `DEV_LOGIN` | vars | `true` = เปิดเข้าสู่ระบบแบบทดสอบ ปิดก่อนใช้งานจริง |
| `DEV_LOGIN_CODE` | secret | รหัสที่ต้องกรอกตอนเข้าสู่ระบบแบบทดสอบ |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | secret | Google login (redirect: `<APP_URL>/api/auth/google/callback`) |
| `SLIPS` | r2 binding | เก็บรูปสลิป (ถ้าไม่มี จะเก็บใน D1 ตาราง `slip_blobs`) |

## สิ่งที่ยังไม่ทำในรอบแรก
คืนเงิน (หน้ากรอกบัญชี/แนบสลิปคืน), token/โฆษณา/ค่าแพลตฟอร์ม, ตั้งธงลูกค้า, OCR สลิป, Apple login, รอบโต๊ะ (สั่งเพิ่ม)
