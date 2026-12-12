# API สำหรับแอปมือถือ (แอปสโตร)

แอป Android/iOS ใช้ API ตัวเดียวกับเว็บทั้ง 3 (worker `kin-taew-nee`) ต่างกันแค่วิธีล็อกอิน:
เว็บใช้คุกกี้ · แอปใช้ **token** ส่งใน header `Authorization: Bearer …`

## ที่อยู่ API
| ช่วง | Base URL |
|---|---|
| ตอนนี้ | `https://kin-taew-nee.kintaewnee.workers.dev/api` |
| มีโดเมนของตัวเองแล้ว | `https://api.<โดเมน>/api` (ที่อยู่ workers.dev ยังใช้ได้ตลอด แอปรุ่นเก่าไม่พัง) |

- คำขอและคำตอบเป็น JSON · เงินในออเดอร์เป็นสตางค์ · เวลาเป็น Unix วินาที
- ข้อความผิดพลาด: `{ "error": "ข้อความภาษาไทย", "code": "รหัสให้แอปเช็ก" }`
- แอปไม่ต้องส่ง `Origin` (Bearer ไม่โดนตรวจ CSRF) · จำกัดอัตราเหมือนเว็บ (ตอบ 429)

เว็บของเราที่อยู่คนละโดเมนย่อยกับ API (เช่น เว็บ `kintaewnee.com` เรียก `api.kintaewnee.com`) เรียกได้ด้วย CORS อัตโนมัติ · เว็บอื่นไม่ได้ · แอปมือถือไม่ต้องใช้ CORS

## token สองตัว
| | access token | refresh token |
|---|---|---|
| หน้าตา | `ktn_at_…` | `ktn_rt_…` |
| อายุ | 1 ชม. (`expires_in` วินาที) | 90 วันนับจากการต่ออายุครั้งล่าสุด (`refresh_expires_in`) · บัญชีทดลอง 12 ชม. ไม่ต่อ |
| ใช้ทำอะไร | ส่งทุกคำขอ `Authorization: Bearer <access_token>` | แลกคู่ใหม่ที่ `/auth/app/refresh` เท่านั้น |
| เก็บที่ไหน | หน่วยความจำ | ที่เก็บปลอดภัยของเครื่อง (Android Keystore / iOS Keychain) |

- **หมุนทุกครั้ง**: ต่ออายุแล้ว refresh token เดิมใช้ไม่ได้อีก ต้องเก็บตัวใหม่ทันที
- **ใช้ refresh token เก่าซ้ำ** (หลังหมุนไปเกิน 10 วินาที) = ถือว่าถูกขโมย ระบบยกเลิกเครื่องนั้นทั้งเครื่อง ต้องล็อกอินใหม่
- ต่ออายุจากหลายที่พร้อมกัน (ซ้อนกันภายใน 10 วินาที) ได้ `409 refresh_in_progress` → ใช้ token ล่าสุดที่เก็บไว้ ไม่ต้องล็อกอินใหม่ · ทางที่ดีให้แอปต่ออายุทีละคำขอ (ใช้ lock)
- 1 การล็อกอิน = 1 "เครื่อง" (grant) ผู้ใช้ดูและยกเลิกเครื่องได้

## ล็อกอิน
ทุกแบบตอบเหมือนกัน:
```json
{
  "ok": true,
  "token_type": "Bearer",
  "access_token": "ktn_at_…",
  "expires_in": 3600,
  "refresh_token": "ktn_rt_…",
  "refresh_expires_in": 7776000,
  "grant_id": "…",
  "token": "ktn_at_…"
}
```
(`token` = `access_token` ชื่อเดิม) · ส่ง `device_name` (≤ 60 ตัวอักษร เช่น "Pixel 9") และ `platform` (`android` | `ios` | `other`) มาด้วยได้ เพื่อแสดงในรายการเครื่อง

### Google — `POST /auth/app/google`
```json
{ "id_token": "<ID token จาก Google Sign-In>", "nonce": "(ถ้าตอนขอใส่ไว้)", "device_name": "Pixel 9", "platform": "android" }
```
- เซิร์ฟเวอร์ตรวจลายเซ็นกับกุญแจของ Google, `iss`, อายุ, อีเมลยืนยันแล้ว และ `aud` ต้องเป็น Client ID ของเรา
- **Android** (Credential Manager / Google Sign-In): ใช้ Client ID แบบ **Web** ของโปรเจกต์ (ตัวเดียวกับเว็บ) เป็น `serverClientId` → ใช้ได้ทันทีเมื่อเว็บตั้ง Google แล้ว · ต้องสร้าง Client แบบ Android (ชื่อแพ็กเกจ + SHA-1) ใน Google Cloud ด้วย แต่ไม่ต้องใส่ค่าลงเซิร์ฟเวอร์
- **iOS**: สร้าง Client แบบ iOS แล้วใส่ Client ID นั้นใน var `GOOGLE_APP_CLIENT_IDS` ของ `wrangler.jsonc` (คั่นหลายตัวด้วยจุลภาค · ไม่ใช่ความลับ) หรือตั้ง `serverClientID` ในแอปเป็น Client ID เว็บก็ได้
- ยังไม่ได้ตั้ง Client ID เลย = `503 not_configured`
- อีเมลที่อยู่ใน `ADMIN_EMAILS` ล็อกอินด้วย Google จากแอปได้สิทธิ์แอดมินเหมือนเว็บ

### LINE — `POST /auth/app/line`
```json
{ "id_token": "<ID token จาก LINE SDK>", "nonce": "(ถ้ามี)", "device_name": "iPhone", "platform": "ios" }
```
ใช้ LINE Login channel เดียวกับเว็บ (`LINE_CHANNEL_ID`) · เปิด "Mobile app" ใน channel นั้นแล้วใส่ชื่อแพ็กเกจ/Bundle ID · ยังไม่ตั้ง = `503`

### Apple — ยังไม่มี
ต้องมีบัญชี Apple Developer (เสียเงินรายปี) · ถ้าแอป iOS มีล็อกอิน Google/LINE ทาง App Store กำหนดให้มี Sign in with Apple ด้วย → เพิ่ม `POST /auth/app/apple` ตอนเริ่มทำแอป iOS (ตรวจ ID token แบบเดียวกับ Google)

### ทดสอบ (ปิดได้)
ส่ง header `X-Client: app` ไปที่ endpoint ทดสอบเดิม จะได้คู่ token แทนคุกกี้:
- `POST /auth/demo` `{ "as": "customer" | "shop" | "admin", "email": "1234", "password": "1234" }` (เมื่อ `DEMO_LOGIN` เปิด)
- `POST /auth/dev` `{ "email": "…" }` (เมื่อ `DEV_LOGIN` เปิด)

### บัญชีถูกระงับ
`403 { "code": "suspended", "suspended": true, "reason": "…" }` ไม่ได้ token

## ต่ออายุ — `POST /auth/app/refresh`
```json
{ "refresh_token": "ktn_rt_…" }
```
ตอบคู่ใหม่แบบเดียวกับล็อกอิน · ผิดพลาด:
| status | code | แอปทำอะไร |
|---|---|---|
| 401 | `invalid_grant` | หมดอายุ/ถูกยกเลิก/ออกจากระบบแล้ว → ไปหน้าล็อกอิน |
| 401 | `reused` | refresh token ถูกใช้ซ้ำ ยกเลิกเครื่องแล้ว → ไปหน้าล็อกอิน |
| 403 | `suspended` | บัญชีถูกระงับ |
| 409 | `refresh_in_progress` | มีการต่ออายุซ้อนกัน → ใช้ token ล่าสุดที่เก็บไว้ |

## access token หมดอายุ
API ที่ต้องล็อกอินตอบ `401 { "code": "invalid_token" }` + header `WWW-Authenticate: Bearer error="invalid_token"`
→ เรียก `/auth/app/refresh` แล้วส่งคำขอเดิมซ้ำ 1 ครั้ง · ไม่ส่ง token เลยได้ `401 login_required`
(แนะนำต่ออายุล่วงหน้าเมื่อเหลือไม่ถึง 5 นาที)
- `GET /me` ไม่ตอบ 401: token ใช้ไม่ได้ = `{ "user": null }`

## ออกจากระบบ — `POST /auth/app/logout`
`{ "refresh_token": "ktn_rt_…" }` หรือส่งแค่ `Authorization: Bearer <access_token>` → ยกเลิกเครื่องนี้ทั้งหมด (ทั้งสอง token) · ตอบ `{ "ok": true }` เสมอ
(`POST /auth/logout` แบบเว็บส่ง Bearer มาก็ยกเลิกทั้งเครื่องเหมือนกัน)

## เครื่องที่เข้าสู่ระบบอยู่
- `GET /auth/app/devices` → `{ "devices": [{ "id", "device_name", "platform", "via", "created_at", "last_used_at", "expires_at", "current" }] }`
- `DELETE /auth/app/devices/:id` → ยกเลิกเครื่องนั้น (ของตัวเองเท่านั้น · ไม่พบ = 404)

## หลังล็อกอิน
`GET /me` บอกทุกอย่างที่แอปต้องรู้ เหมือนเว็บ: `user` (มี `via` = ช่องทางล็อกอิน), `needs.terms` / `needs.shop_terms` / `needs.profile` (ต้องยอมรับข้อกำหนด/กรอกชื่อก่อน — ใช้ endpoint `/account/*` เดียวกับเว็บ), `shop`, `staff`, `unread`
API อื่นทั้งหมด (สั่งอาหาร ร้าน แอดมิน) ใช้ได้เหมือนเว็บทุกตัว แค่แนบ Bearer

`GET /chats` → `chats[]` แชทกับร้านของแต่ละออเดอร์ (ออเดอร์ที่ยังเปิด หรือปิดไม่เกิน 24 ชม.): `order_id` `shop_id` `shop_name` `last_body` `last_mine` `last_at` `unread` `open` · อ่านอย่างเดียว ไม่นับว่าอ่านแล้ว (เปิด `GET /orders/:id/messages` ถึงนับ) · ใช้ในแท็บแชทของแอป iOS

`GET /auth/config` → `app.google` / `app.line` บอกว่าเปิดปุ่มล็อกอินแบบไหนได้

## ความปลอดภัย (สรุป)
- เก็บแค่แฮช SHA-256 ของ token ทั้งสองแบบในฐานข้อมูล
- access token อายุสั้นและไม่ต่ออายุเอง · refresh token หมุนทุกครั้งและจับการใช้ซ้ำได้
- บัญชีถูกระงับ/ออกจากระบบ/ยกเลิกเครื่อง = token ของเครื่องนั้นใช้ไม่ได้ทันที
- cron รายวันลบเครื่องที่หมดอายุ
- โค้ด: `worker/services/app-tokens.ts`, `worker/routes/app-auth.ts`, `worker/services/google-id.ts`, `worker/lib/jwt.ts` · ตาราง `app_grants` (migration 0020) · เทสต์ `tests/unit/app-tokens.test.ts`
