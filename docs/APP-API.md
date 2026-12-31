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
| อายุ | 1 ชม. (`expires_in` วินาที) | 10 ปีนับจากการต่ออายุครั้งล่าสุด (`refresh_expires_in`) · บัญชีทดลอง 12 ชม. ไม่ต่อ |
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
  "refresh_expires_in": 315360000,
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

### Apple — `POST /auth/app/apple`
```json
{ "identity_token": "<identityToken จาก ASAuthorizationAppleIDCredential (UTF-8)>", "nonce": "<nonce ดิบ>", "name": "สมชาย ใจดี", "device_name": "iPhone 16", "platform": "ios" }
```
- **nonce บังคับ**: แอปสุ่ม nonce ดิบ → ตั้ง `request.nonce = sha256(nonce ดิบ)` แบบ **hex ตัวเล็ก** ตอนขอ Apple → ส่ง **nonce ดิบ** มาที่นี่ (เซิร์ฟเวอร์คำนวณ sha256 hex แล้วเทียบกับ claim `nonce` ใน token)
- เซิร์ฟเวอร์ตรวจลายเซ็น RS256 กับกุญแจของ Apple (`https://appleid.apple.com/auth/keys` แคช 1 ชม.), `iss = https://appleid.apple.com`, `aud` ต้องอยู่ใน var `APPLE_APP_CLIENT_IDS` (Bundle ID คั่นด้วยจุลภาค · ตอนนี้ `com.kintaewnee.customer`), อายุ
- **ผูกบัญชีด้วย `sub` ของ Apple**: ครั้งแรกใช้อีเมลที่ Apple ยืนยัน (อาจเป็น `…@privaterelay.appleid.com`) ถ้าอีเมลนี้มีบัญชีอยู่แล้วจะผูกกับบัญชีนั้น · ครั้งต่อไป Apple อาจไม่ส่งอีเมล ก็ยังได้บัญชีเดิม · ไม่มีอีเมลเลย = บัญชีใหม่ที่ไม่มีอีเมล (`/me` ตอบ `email: ""`)
- `name` (ไม่บังคับ ≤ 80 ตัวอักษร): Apple ให้ชื่อกับแอปแค่ครั้งแรก ส่งมาเป็นข้อความเดียว (`givenName + " " + familyName`) · ใช้ตอนสร้างบัญชีเท่านั้น · หลังล็อกอิน `needs.profile` ยังบอกให้กรอกชื่อ-ชื่อเล่นตามปกติ
- ตอบคู่ token แบบเดียวกับล็อกอินอื่น · `/me` → `user.via = "apple"`
- ผิดพลาด: `400 bad_request` (ไม่ส่ง `identity_token`/`nonce`) · `401 invalid_id_token` (ลายเซ็น/aud/iss/หมดอายุ/nonce ไม่ตรง) · `403 suspended` · `503 not_configured` (ไม่ได้ตั้ง `APPLE_APP_CLIENT_IDS`)
- เปิด capability "Sign in with Apple" ใน Xcode/Apple Developer ของ Bundle ID นี้ · `authorization_code` (ไม่บังคับ): `credential.authorizationCode` เป็น UTF-8 · เซิร์ฟเวอร์แลกเป็นสิทธิ์ไว้ยกเลิกตอนลบบัญชี เมื่อตั้ง secret `APPLE_TEAM_ID` `APPLE_KEY_ID` `APPLE_KEY_P8` ครบ (RUNBOOK) · ไม่ส่งหรือไม่ตั้ง = เข้าได้ตามปกติ

### อีเมล + รหัสผ่าน — `POST /auth/email/*` (ส่ง `X-Client: app`)
เปิดเมื่อ `/auth/config` → `app.email: true` · route เดียวกับเว็บ แต่ใส่ header `X-Client: app` จะได้คู่ token แทนคุกกี้ · ใส่ `device_name`, `platform` ได้เหมือน Google
- สมัคร: `POST /auth/email/signup` `{ email, password, name? }` → `{ ok, resend_in }` (ส่งรหัส 6 หลักทางอีเมล ยังไม่สร้างบัญชี) → `POST /auth/email/verify` `{ email, code }` → token
- เข้าสู่ระบบ: `POST /auth/email/login` `{ email, password }` → token
- ลืมรหัสผ่าน: `POST /auth/email/reset` `{ email }` → `{ ok }` เสมอ (ไม่บอกว่าอีเมลมีบัญชีไหม) → `POST /auth/email/reset/confirm` `{ email, code, password }` → token (เครื่องอื่นของบัญชีนี้ถูกออกจากระบบหมด)
- รหัสผ่าน 8–72 ตัว มีทั้งตัวอักษรและตัวเลข · รหัสใช้ได้ 15 นาที ผิดได้ 5 ครั้ง ขอใหม่ได้ทุก 60 วินาที · เข้าผิด 10 ครั้ง/15 นาทีต่ออีเมล = พัก
- `code` ที่ตอบกลับตอนผิด: `bad_email` `weak_password` `exists`(409) `wrong_password`(401) `locked`(429) `bad_code` `wrong_code` `code_expired` `code_locked` `too_soon`(429 + `resend_in`) `too_many` `send_failed`(502) `not_configured`(503) `suspended`(403)
- อีเมลที่เคยเข้าด้วย Google: สมัครด้วยอีเมลเดิมหรือกดลืมรหัสผ่าน = ตั้งรหัสผ่านให้บัญชีเดิม ไม่สร้างบัญชีใหม่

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

`GET /chats` → `chats[]` แชทกับร้านของแต่ละออเดอร์ (ออเดอร์ที่ยังเปิด หรือปิดไม่เกิน 24 ชม.): `order_id` `shop_id` `shop_name` `last_body` `last_mine` `last_at` `unread` `open` · อ่านอย่างเดียว ไม่นับว่าอ่านแล้ว (เปิด `GET /orders/:id/messages` ถึงนับ) · ใช้ในแท็บแชทของแอป iOS · ร้านที่บล็อก: ไม่โชว์ข้อความล่าสุดของร้าน และไม่นับยังไม่อ่าน

`GET /auth/config` → `app.google` / `app.line` / `app.apple` (true/false) บอกว่าเปิดปุ่มล็อกอินแบบไหนได้

`GET /app/version` → `{ "ios": { "min_version", "store_url" }, "android": { ... } }` (ไม่ต้องล็อกอิน · แคช 60 วิ) · เวอร์ชันในเครื่องต่ำกว่า `min_version` = ขึ้นหน้าให้อัปเดต · ค่าว่าง = ไม่บังคับ · ดู [RELEASE-APPS.md](RELEASE-APPS.md)

## ลบบัญชี — `DELETE /account`
(ข้อกำหนด App Store 5.1.1(v) · ต้องล็อกอิน · Bearer หรือคุกกี้ · ไม่มี body)
- สำเร็จ `200 { "ok": true }` → token ทุกเครื่องและคุกกี้เว็บของบัญชีนี้ใช้ไม่ได้ทันที (`/me` ได้ `user: null`, API อื่นได้ `401 invalid_token`, refresh ได้ `401 invalid_grant`) → แอปลบ token ที่เก็บไว้แล้วกลับหน้าแรกแบบไม่ล็อกอิน
- สิ่งที่เกิด: ชื่อเป็น "ผู้ใช้ที่ลบบัญชีแล้ว" · ล้างชื่อเล่น ที่ส่งประจำ รูป อีเมล การผูก Apple · ปิดรับข่าวโปร · ลบร้านโปรด บัญชีรับเงินคืนที่บันทึกไว้ Push กล่องแจ้งเตือน รายการบล็อก เครื่องที่เข้าสู่ระบบ · ออเดอร์ที่ยังไม่จ่ายถูกยกเลิก · ออเดอร์เก่าเก็บไว้ให้ร้านแต่ล้างเบอร์โทร จุดส่ง หมายเหตุ และแชท · รีวิวยังอยู่ (ชื่อแสดงเป็นผู้ใช้ที่ลบบัญชีแล้ว)
- บัญชี Google/LINE/Apple เดิมเข้าสู่ระบบใหม่ได้ = ได้บัญชีใหม่ว่าง ๆ (ข้อมูลเก่าไม่กลับมา)
- ลบไม่ได้ `409 { "error": "…", "code": … }`:

| code | เมื่อ |
|---|---|
| `has_shop` | เป็นเจ้าของร้าน (ต้องติดต่อทีมงานปิดร้านก่อน) |
| `is_staff` | เป็นพนักงานร้านอยู่ (ออกจากร้านก่อน) |
| `open_orders` | มีออเดอร์ที่จ่ายแล้วแต่ยังไม่จบ (สถานะอื่นที่ไม่ใช่ `completed` / `cancelled` / `rejected`) |
| `open_refund` | มีเรื่องคืนเงินที่ยังไม่ปิด |
| `is_admin` | บัญชีแอดมิน |

- บัญชีทดลอง = `403` (`demo: true`)

### เจ้าของร้านและพนักงาน — เติม `?with_shop=1`
- `GET /account/delete-check?with_shop=1` → `{ ok, block, shop: { role, name, tokens, staff, payback } | null }` · `payback` เป็นสตางค์ · บอกผู้ใช้ก่อนว่าร้านปิดถาวรและ Token หาย
- `DELETE /account?with_shop=1` = ปิดร้านถาวร (เจ้าของ) หรือออกจากร้าน (พนักงาน) แล้วลบบัญชี · `409` เพิ่ม `shop_orders` `shop_refunds` `shop_disputes` `is_demo`
- ไม่ส่ง `with_shop` = ตอบ `has_shop` / `is_staff` เหมือนเดิม

## แชทปลอดภัย: แจ้งและบล็อก (ข้อกำหนด App Store 1.2)
แชทต่อออเดอร์ใช้ `GET/POST /orders/:id/messages` เหมือนเว็บ · `GET` ตอบ `{ me, open, closes_note, blocked, messages: [{ id, sender, body, created_at, mine }] }` (`blocked` = ลูกค้าบล็อกร้านนี้อยู่)

### แจ้งแชทไม่เหมาะสม — `POST /orders/:id/report`
```json
{ "reason": "ข้อความหยาบคาย", "message_id": "(ไม่บังคับ) id ข้อความของร้านที่จะแจ้ง" }
```
- เฉพาะลูกค้าเจ้าของออเดอร์ · `reason` 1–500 ตัวอักษร · `message_id` ต้องเป็นข้อความที่ร้านส่ง (`sender: "shop"`) ในออเดอร์นี้
- ตอบ `200 { "ok": true, "id": "<report id>" }` · แจ้งข้อความเดิมซ้ำขณะเรื่องยังเปิด = ได้ id เดิม
- ไม่ส่ง `message_id` = แจ้งทั้งแชท (เก็บสำเนา 20 ข้อความล่าสุด) · เก็บสำเนาไว้ในเรื่องเพราะแชทจริงถูกลบ 24 ชม. หลังออเดอร์จบ
- ผิดพลาด: `400` ไม่มีเหตุผล · `404` ไม่พบออเดอร์/ข้อความ · `429` เกิน 10 ครั้ง/ชม.
- แอดมินได้แจ้งเตือนทันที แล้วดูที่หน้า "เรื่องร้องเรียนและธง" แท็บ "แจ้งแชทไม่เหมาะสม" (`GET /admin/chat-reports?status=open|closed`, ปิดเรื่อง `POST /admin/chat-reports/:id/close { note }`)

### แจ้งรีวิว — `POST /reviews/:id/report`
`{ reason, part: "review" | "reply" }` ต้องเข้าสู่ระบบ · `id` มาจาก `GET /shops/:id/reviews` (`reviews[].id`) หรือ `order_id` ในรีวิวฝั่งร้าน

### ร้านแจ้ง/บล็อกลูกค้า
- `POST /shop/orders/:id/report-customer` `{ reason }` (เจ้าของ + หน้าร้าน)
- `POST /shop/orders/:id/block-customer` · `GET /shop/blocked` → `{ customers: [{ id, name, created_at }] }` · `DELETE /shop/blocked/:id` (เจ้าของ)
- ลูกค้าที่ถูกบล็อกสั่งแล้วได้ `403 blocked_by_shop`

### บล็อกร้าน
| คำขอ | ตอบ |
|---|---|
| `POST /shops/:id/block` | `{ "ok": true }` (ซ้ำได้ · ไม่พบร้าน = 404) |
| `DELETE /shops/:id/block` | `{ "ok": true }` |
| `GET /blocks` | `{ "shop_ids": ["…"] }` |

ผลของการบล็อก (สำหรับลูกค้าคนนี้ ตอนส่ง token/คุกกี้มา):
- ร้านส่งแชทหาลูกค้าไม่ได้ (`POST /orders/:id/messages` ฝั่งร้านได้ `403 { "code": "blocked" }`) · ลูกค้ายังส่งหาร้านได้
- `GET /orders/:id/messages` ฝั่งลูกค้าไม่มีข้อความของร้านนั้น
- ร้านหายจาก `GET /shops`, `GET /search`, `GET /spin/menu`, `GET /banners` (เปิดลิงก์ร้านตรง `/shops/:id` ยังได้)

## การ์ดในแชทและขอเพิ่มเมนู (12 ธ.ค. 2569)

ทุกข้อความมี `kind` (`text` ค่าเริ่มต้น) `meta` (JSON หรือ null) และ `body` อ่านได้เสมอ (หน้าเว็บเก่าและตัวอย่างในรายการแชทใช้ body)

- `POST /orders/:id/messages` ลูกค้าส่งการ์ดได้ด้วย `kind`:
  - `order` + `order_id` (ออเดอร์ของตัวเองที่ร้านนี้): ร้านเห็นรายการ ยอด สถานะ รหัสรับ ไม่เห็นเบอร์โทร
  - `arrived`: ถึงร้านแล้ว + รหัสรับ (แอปเปิดให้เฉพาะออเดอร์รับที่ร้าน)
  - `pickup` + `note` และ/หรือ `lat` `lng`: จุดรับของ ส่งครั้งเดียว ไม่ติดตามสด
- `GET /orders/:id/messages` คืน `extras` (คำขอเพิ่มเมนู) และ `order` (`code status method total new_total pickup_code`) เพิ่ม
  - การ์ดออเดอร์ที่ขึ้นเอง (ช่องเพิ่ม ไม่มีก็ได้): `order.placed_at` เวลาที่จ่าย (`null` = ไม่มีการ์ด) · `items[]{name,qty,note}` · `ahead` จำนวนคิวที่เหลือ · `arrived` · `reason` เหตุผลที่ยกเลิก · `refund{amount,status}` หรือ `null` (คนส่งได้ `null` เสมอ) · `events[].key` = accepted ready out served arrived delivered completed cancelled rejected
- `GET /orders/:id/chat/shareable` ออเดอร์ของฉันที่ร้านนี้ (30 วัน) ให้เลือกส่ง
- ขอเพิ่มเมนู (ตาราง `order_extras`): `POST /orders/:id/extras` `{items:[{item_id, qty}], note}` → ร้าน `POST .../extras/:eid/answer {accept}` → ลูกค้า `GET .../extras/:eid/qr` (ข้อความ QR พร้อมเพย์ของร้าน เฉพาะยอดส่วนเพิ่ม) แล้ว `POST .../extras/:eid/slip` (multipart file + qr ตรวจเหมือนสลิปออเดอร์) → ร้าน `POST .../extras/:eid/confirm {ok}` · ลูกค้ายกเลิกได้ก่อนจ่าย `POST .../extras/:eid/cancel`
- เงินเข้าพร้อมเพย์ของร้านโดยตรง ไม่แก้ `orders.total` · `GET /orders/:id` มี `extras_total` (ยอดใหม่ = total + extras_total)
- ออเดอร์จบแล้วส่งข้อความได้อีก 24 ชม.: `GET /orders/:id/messages` ส่ง `open: true` พร้อม `deletes_at` (เวลาที่แชทปิดและลบ)
- ลบแชทฝั่งตัวเอง: `DELETE /orders/:id/chat` (ลูกค้า เจ้าของร้าน หน้าร้าน) · `DELETE /shops/:id/ask` (ลูกค้า) · `DELETE /shop/asks/:id` (ร้าน) · 409 `chat_pending` = มีเรื่องที่ต้องตอบค้างอยู่ · `GET /shop/orders` มี `chat_hidden` = ร้านลบแล้วและยังไม่มีข้อความใหม่ หรือออเดอร์จบโดยไม่เคยคุยกัน (ไม่ต้องแสดงแถวในรายการแชท)
- ส่งรูปในแชท (ลูกค้าและร้าน): `POST /orders/:id/messages/photo` multipart `file` (JPG/PNG/WEBP ไม่เกิน 3 MB · แอปย่อเป็น WebP 1280px คุณภาพ 75 ก่อนส่ง) → ข้อความ `kind: "image"` `meta: { photo }` · ดูรูป `GET /orders/:id/messages/:mid/photo` (ต้องส่ง token · เฉพาะลูกค้าและร้านของออเดอร์ แอดมินดูได้เฉพาะรูปที่ถูกแจ้ง) · ส่งได้ไม่จำกัดจำนวน · เก็บเข้ารหัสใน R2 `chat/{orderId}/` ลบพร้อมแชท 24 ชม. หลังออเดอร์ปิด

## แจ้งเตือนแอป iOS — `POST /push/apns`

`{token, environment: "sandbox"|"production"}` เก็บ device token ไว้ (`DELETE /push/apns/:token` ตอนออกจากระบบ) · ยังไม่ส่งจริง ต้องมีบัญชี Apple Developer แบบเสียเงิน + คีย์ APNs ก่อน

## ใบเสร็จของลูกค้า
หลังบ้านคิดยอดให้ทั้งหมด (`shared/receipt.ts` `worker/services/receipt.ts`) แอปแสดงตามนั้น ช่องใหม่ทุกช่องต้องอ่านแบบ "ไม่มีก็ได้"
- `GET /orders/:id` → `receipt` หรือ `null` (ร้านยังไม่ยืนยันเงิน หรือไม่เคยได้รับเงิน):
  - `state`: `paid` · `free` (0฿) · `refunding` รอเงินคืน · `refunded` คืนแล้ว
  - `paid` จ่ายจริงทั้งหมด · `order_paid` เฉพาะออเดอร์ · `extras[]{name,qty,price}` และ `extras_paid` ส่วนเพิ่มในแชทที่ร้านยืนยันเงินแล้ว
  - `paid_at` · `refund_amount` `refunded_at` (น้อยกว่า `paid` = คืนบางส่วน) · `cancelled_by` `shop`/`customer`/`null` · `reason`
  - `receipt_down: true` = คลังออเดอร์เก่าเปิดไม่ได้ชั่วคราว ให้บอกว่าลองใหม่ ไม่ใช่ "ไม่มีใบเสร็จ"
- `GET /orders/history?month=YYYY-MM` → `orders[]` เพิ่ม `pay_at` (เวลาที่จ่าย ใช้จัดเดือนและวัน) `paid_total` (รวมส่วนเพิ่ม) `receipt_state` (`null` = ยังไม่มีใบเสร็จ) · `paid` `refunded` `spent` นับจากเงินที่จ่ายจริง · `partial: true` = ใบเก่ายังไม่ครบ
- `GET /orders/:id/messages` → `order.receipt` (`true` เมื่อออเดอร์จบแล้วและมีใบเสร็จ เฉพาะลูกค้า)

## แจ้งเตือนสด — ช่อง `live` ใน `GET /orders/:id`

`{phase, ahead, pin, left, waited}` หรือ `null` · `POST /orders/:id/live` และ `DELETE /live/:token` สำหรับ iPhone · รายละเอียดทั้งหมดใน [LIVE-NOTIFICATIONS.md](LIVE-NOTIFICATIONS.md)

## แจ้งเตือนแอป Android — `POST /push/fcm`

`{token}` เก็บ FCM token ของเครื่อง (`DELETE /push/fcm/:token` ตอนออกจากระบบ · ลบบัญชี = ลบทั้งหมด) · ส่งจริงเมื่อตั้ง secret `FCM_SERVICE_ACCOUNT` (JSON service account ของ Firebase) บน `kin-taew-nee` · ไม่ตั้ง = เก็บไว้เฉย ๆ · ทุกแจ้งเตือนที่เข้ากล่องแจ้งเตือนจะส่งไปด้วย (data `{title, body, url}` · แอปแตะแล้วเปิดหน้าตาม url) · token ที่ FCM บอกว่าใช้ไม่ได้แล้ว = ลบเอง

`GET /auth/config` → `app.google_web_client_id` = Client ID แบบ Web (ไม่ใช่ความลับ) ให้แอป Android ขอ ID token ผ่าน Credential Manager

## ความปลอดภัย (สรุป)
- เก็บแค่แฮช SHA-256 ของ token ทั้งสองแบบในฐานข้อมูล
- access token อายุสั้นและไม่ต่ออายุเอง · refresh token หมุนทุกครั้งและจับการใช้ซ้ำได้
- บัญชีถูกระงับ/ออกจากระบบ/ยกเลิกเครื่อง = token ของเครื่องนั้นใช้ไม่ได้ทันที
- cron รายวันลบเครื่องที่หมดอายุ
- ลบบัญชีแล้ว token เดิมใช้ไม่ได้ (ลบ session + เครื่องทั้งหมด และตรวจ `users.deleted_at` อีกชั้น)
- โค้ด: `worker/services/app-tokens.ts`, `worker/routes/app-auth.ts`, `worker/services/google-id.ts`, `worker/services/apple-id.ts`, `worker/lib/jwt.ts` · ลบบัญชี `worker/services/account-delete.ts` · แจ้ง/บล็อก `worker/routes/safety.ts`, `worker/services/blocks.ts` · ตาราง `app_grants` (migration 0020), `shop_blocks` `chat_reports` `users.deleted_at` `users.apple_sub` (migration 0028) · เทสต์ `tests/unit/app-tokens.test.ts`, `tests/unit/appstore.test.ts`

## รูปร้าน/เมนู: รูปเล็กสำหรับการ์ด

- `GET /search?q=` ค้นหาร้านและเมนู → `{ results: [{ shop_id, count, items }], similar: [{ shop_id }], suggest: [{ text, kind: dish|group|shop, shop_id?, shops }], query: { text, fixed }, items }` · `results` เรียงแล้ว เมนูไม่เกิน 6 ต่อร้าน · `similar` มีเมื่อไม่เจอเลย · `items` รูปแบบเดิม
- `POST /places` `{ q }` ค้นหาสถานที่ด้วยชื่อ → `{ places: [{ name, detail, lat, lng }] }` ไม่เกิน 6 ที่ (สั้นกว่า 2 ตัวอักษร = ว่าง) · ไม่ต้องล็อกอิน · ค้นไม่ได้ = 503 `search_down`
  - รายชื่อสถานที่รอบ มจพ. ที่แอดมินใส่ (`/admin/places`) ขึ้นก่อนผลจากแผนที่กลาง รูปแบบเดียวกัน
- `POST /places/near` `{ lat, lng }` ชื่อใกล้หมุดจุดส่ง → `{ auto: ชื่อที่เติมให้ได้หรือ null, list }` · ไม่เก็บพิกัด · ห้ามใช้กับตำแหน่งปัจจุบันที่ลูกค้าไม่ได้ปักหมุด
- `GET /places/names` → `{ names: [[ชื่อ, lat, lng]] }` หอและตึกทั้งหมด ให้แอปหาชื่อ "สั่งจาก" ในเครื่อง · แคชได้ 1 ชั่วโมง
- `/account/addresses` เพิ่ม `place` (ไม่บังคับ) = ชื่อสถานที่ที่ร้านเห็น · `label` = ชื่อเรียกที่เจ้าของเห็นคนเดียว ห้ามใส่ในหมายเหตุออเดอร์เมื่อมี `place` · `place` ว่าง = แถวเดิม ใช้ `label`
- `POST /orders` เพิ่ม `placeBy` (ไม่บังคับ): `typed` พิมพ์เอง · `search` เลือกจากผลค้นหา · `near` ระบบเติมจากหมุด · ชื่อหออยู่หน้าหมายเหตุจุดส่งรูปแบบ `ชื่อหอ · ชั้น ห้อง`
- `GET /shops` · `GET /demo/shops` → `shops[].groups`: หมวดในหน้าแรก (8 หมวดใน `shared/dishes.ts` FOOD_GROUPS · 1 ร้านมีได้หลายหมวด · ว่างได้)
- `PATCH /shop/menu/bulk` (เจ้าของ) `{ ids, available?, price_add?: สตางค์บวกหรือลบ, category_id?: id หรือ null, deleted?: true หรือ false (เลิกลบ) }` → `{ changed }` · ครั้งละไม่เกิน 300 เมนู
- `PUT /shop/menu/order` `{ items: [id] }` หรือ `{ categories: [id] }` · `PATCH /shop/menu/categories/:id` `{ name }` หรือ `{ deleted: true }` (เมนูไม่หาย) · `POST /shop/menu/reopen` เปิดเมนูและวัตถุดิบที่หมดทั้งหมด
- `GET /shop/menu` → `category_ideas`: หมวดสำเร็จรูปที่ร้านยังไม่มี · `GET /shops/:id` ไม่ส่งหมวดที่ไม่มีเมนู
- `GET /shop/discount-codes/:id/stats` (เจ้าของ) → `{ days: [{d, uses}] 30 วัน, total: {uses, discount, sales}, orders: [{code, total, discount, paid_at}] ล่าสุด 20 }` นับเฉพาะที่จ่ายแล้ว ไม่มีชื่อลูกค้า
- `GET /shop/setup` (เจ้าของ) → `{ menus, photos, auto: [หมวดที่ระบบจัดให้], steps: { cover, menu, photos, hours, groups } }`
- `PATCH /shop` `{ food_groups: ["อีสาน"] | null }` ไม่เกิน 3 หมวด · `null` = ระบบจัดจากชื่อเมนู
- `GET /shop/deliveries` → `jobs[].phone`: มีค่าเฉพาะ `status = "delivering"` นอกนั้น `null`
- `GET /shop/deliveries` → `jobs[]` มี `chat_unread` `chat_last{body,mine,read,at}` และ `photo` (รหัสข้อความรูปตอนส่งถึง หรือ null · เปิดที่ `GET /orders/:id/messages/:photo/photo`)
- `POST /shop/deliveries/:id/done` แนบรูปได้ (multipart ช่อง `file` JPG/PNG/WEBP ≤ 3 MB) · ส่ง JSON เปล่า = จบงานไม่มีรูปเหมือนเดิม · `POST /shop/deliveries/:id/photo` = ส่งรูปตามหลังเมื่อส่งถึงแล้ว
- `GET /orders/:id` → `order.delivered_photo` (รหัสข้อความรูป หรือ null) ให้ลูกค้าเปิดรูปจากหน้าออเดอร์
- `image_url` ของร้านและเมนูเป็น `/api/img/...` · ต่อท้าย `?s=sm` เพื่อขอรูปเล็ก (ร้าน 480×270, เมนู 320) ใช้ในการ์ดและรายการ · หน้ารายละเอียด/ปกร้านใช้รูปเต็ม
- รูปเก่าที่ยังไม่มีรูปเล็ก เซิร์ฟเวอร์ส่งรูปเต็มแทน (แคช 1 วัน) จึงขอ `?s=sm` ได้เสมอ
- อัปโหลดรูป (`POST /shop/image`, `POST /shop/menu/items/:id/image`) ส่ง field `thumb` เพิ่มได้ (WebP/JPEG ไม่เกิน 200 KB) · ไม่ส่งก็ได้

## หน้าบัญชีใหม่ ชวนเพื่อน แจ้งปัญหา (16 ธ.ค. 2569 · migration 0039)

ใช้ร่วมกันทั้งเว็บ iOS Android · เงินเป็นสตางค์ · เวลาเป็น unix วินาที · ทุกเส้นต้องล็อกอิน

**สั่งอาหาร (เพิ่มจากเดิม)**
- `POST /quote`, `POST /orders`: `discountCode` รับได้ทั้งโค้ดร้าน รหัสชวนเพื่อน และโค้ดรางวัล (ใช้ได้ทุกร้าน) · 1 โค้ดต่อออเดอร์เหมือนเดิม
- `/quote` ตอบเพิ่ม `platform_discount` (ส่วนลดที่แอปออกให้ ร้านได้เต็มราคา · 0 = โค้ดร้านหรือไม่มีโค้ด)
- `POST /orders` รับเพิ่ม `sendDiet: true` = ส่งข้อมูลการกินที่ตั้งไว้ให้ร้านในออเดอร์นี้ (ร้านเห็นใน `diet_note`)
- ออเดอร์ตอบเพิ่ม `platform_discount`, `diet_note`
- `GET /orders?filter=pickup|delivery|dinein|cancelled&q=คำค้น&before=<created_at>&limit=20` (ไม่ส่ง = 50 ล่าสุดเหมือนเดิม)

**บัญชี**
- `GET /account/summary?month=YYYY-MM` → `{ month, orders, spent, avg, prev_spent, weekly: number[], top_shops: [{id,name,orders,spent}], top_menu: {name,qty}|null, usual_hour: 0–23|null }` (นับออเดอร์ที่ร้านยืนยันเงินแล้ว ไม่รวมยกเลิก)
- `GET|PUT /account/diet` → `{ diet: { allergies: string[], spice: "none"|"mild"|"normal"|"hot"|null, diets: string[], note } }` (ตัวเลือกมาตรฐานใน `shared/diet.ts`)
- `GET|PUT /account/notify-prefs` → `{ prefs: { order, chat, daily_spin, review, fav_open, promo: boolean } }` (ปิด = ไม่ส่ง Push หมวดนั้น ยังเก็บในกล่อง)
- `GET /account/addresses` → `{ addresses: [{id,label,note,lat,lng,is_default,created_at}], max: 10 }` · `POST` `{label,note?,lat,lng,is_default?}` → `{id}` · `PATCH /account/addresses/:id` · `DELETE /account/addresses/:id`
- `GET /account/favorites` → `{ shops: [{id,name,image_url,rating}], menus: [{id,name,price,available,image_url,shop_id,shop_name}] }` · `PUT|DELETE /account/favorite-menus/:menuId` (ร้านโปรดใช้ `PUT|DELETE /favorites/:shopId` เดิม)
- `GET /account/codes` → `{ codes: [{id,code,source:"invite"|"platform"|"shop",shop_id,shop_name,description,discount:{kind:"baht"|"percent",value,min_order,max_discount},expires_at,state:"available"|"used"|"expired"}] }` · `discount.value` = สตางค์ (baht) หรือ 1–100 (percent) · `max_discount` สตางค์หรือ null · ยอดตัวใหญ่ใช้ช่องนี้ ไม่ต้องอ่านจากคำอธิบาย · `POST /account/codes {code, shop_id?}` เก็บโค้ดร้าน · `DELETE /account/codes/:id`
- `GET /account/invite` → `{ enabled:false }` (แอดมินปิด/งบหมด = ซ่อนการ์ด) หรือ `{ enabled:true, code, friend_amount, reward_amount, min_order, reward_days, invited_count, invited: [{name,state:"ordered"|"completed",at}] }`
- `GET /blocks` → ตอบเพิ่ม `shops: [{id,name,image_url}]` (ร้านที่บล็อกไว้ ล่าสุดก่อน · `shop_ids` เหมือนเดิม) ใช้ในหน้าร้านที่บล็อกไว้ · เลิกบล็อกด้วย `DELETE /shops/:id/block` เดิม
- `GET /account/reviews` → `{ pending: [{order_id,code,completed_at,shop_id,shop_name,items}], written: [{order_id,rating,body,tags,reply,replied_at,created_at,edited_at,shop_id,shop_name,items,editable}], shown_as }`
- `POST /orders/:id/review {rating, body, tags?}` · `PATCH /orders/:id/review {rating, body, tags?}` · `DELETE /orders/:id/review` (ภายใน 7 วันหลังรีวิว)
- ป้ายรีวิว `tags`: รายการรหัส `tasty` อร่อย · `generous` ได้เยอะ · `fast` เร็ว · `kind` ใจดี (`shared/review-tags.ts`) · รหัสที่ไม่รู้จักให้ข้าม · ไม่ส่ง `tags` ตอนแก้ = ป้ายเดิมอยู่ต่อ ส่ง `[]` = ลบป้าย · มากับรีวิวทุกที่ (`/orders/:id/review` `/shops/:id/reviews` `/shop/reviews` `/account/reviews`)

**แจ้งปัญหาออเดอร์** (ส่งถึงร้านในแชท · ร้านไม่ตอบ 24 ชม. → ทีมงาน)
- `POST /orders/:id/problem {category, body}` → `{id}` · category: `missing` `wrong` `food` `not_confirmed` `no_refund` `other` (other ต้องมี body) · แนบรูปต่อด้วย `POST /orders/:id/messages/photo` เดิม (ไม่เกิน 4 รูป)
- แชทได้การ์ด `kind: "problem"` meta `{problem_id, category}`
- ออเดอร์จบแล้ว (completed/cancelled/rejected) แต่มีเรื่องที่ยังไม่ปิด → แชทเปิดคุยและส่งรูปได้ (`open: true`) · ปิดเรื่องแล้วแชทเก็บต่อ 24 ชม. นับจากเวลาปิดเรื่อง
- `GET /orders/:id/problem` → `{ problem: {id,category,category_text,body,status:"open"|"escalated"|"following"|"closed",created_at,shop_replied_at,escalated_at,closed_at} | null }`
- `GET /account/problems` → `{ problems: [...] }`

**ร้าน**: `GET /shop/payback` (ยอดโอนคืนส่วนลดโค้ดของแอป) · `GET /shop/problems`

**แชทลูกค้ากับทีมงาน** (migration 0041 · ข้อความเก็บ 90 วัน · สายสดที่ `/team-chat/ws` ดู CHAT-REALTIME · ต่อไม่ได้ให้ดึงซ้ำทุก ~8 วินาที):
- `GET /chats` มี `team: { unread, last: { body, mine, at } | null }` ข้าง `chats` = แถว "ทีมงานกินแถวนี้" ในรายการแชท (ไม่นับว่าอ่าน)
- `GET /team-chat` → `{ messages: [{ id, sender: "customer"|"team", author_name, body, created_at, mine }], now }` (นับว่าอ่านแล้ว · 500 ข้อความล่าสุด · มี `peer_seen_at` = ทีมงานเปิดอ่านล่าสุดเมื่อไร)
- `POST /team-chat/messages { body }` (ไม่เกิน 1,000 ตัวอักษร · ไม่จำกัดจำนวน) → `{ ok, id, created_at }`
- `GET /chats/unread` มี `team` = ข้อความจากทีมงานที่ยังไม่อ่าน (ตัวเลขบนแท็บแชท = `chats` + 1 ถ้า `team` > 0)
- แจ้งเตือน `kind: "team_chat"` `url: "/chat/team"`

**แจ้งเตือนใหม่ในกล่อง**: `slip_passed` (สลิปผ่านอัตโนมัติ ร้านยังต้องกดรับเอง · ไม่เด้ง Push) · `refund_sent` (ร้านโอนคืนแล้ว ลูกค้าเช็กบัญชีแล้วกดยืนยัน) · ทั้งคู่ `url: "/o/{id}"`

**ร้าน · ออเดอร์และรายงาน**
- `GET /shop/orders` → `items[].price` ราคาต่อหน่วยรวมตัวเลือกแล้ว (สตางค์) เฉพาะเจ้าของร้าน · พนักงานไม่มีช่องนี้ = ไม่แสดงราคา
- `GET /shop/orders` → `chats[]` หน้าตาเดียวกับ `orders[]`: ออเดอร์ที่มีแชทแต่ไม่อยู่หน้าออเดอร์ (ยังไม่จ่าย ยกเลิก หรือจบเกิน 6 ชม.) ใช้ในเมนูแชทและนับข้อความยังไม่อ่านเท่านั้น ห้ามเอาไปขึ้นบอร์ด · ยังไม่จ่าย/ยกเลิก = `phone` `delivery_*` เป็น null · `GET /shop/badges` → `chat_unread` นับจาก `orders` + `chats` (migration 0042)
- `GET /shop/orders/done` → `{ since, orders, walkins }` ที่จบแล้วตั้งแต่เที่ยงคืน (อย่างน้อย 6 ชม. ย้อนหลัง ไม่เกิน 200 ใบ) ใหม่สุดก่อน · เรียกเฉพาะตอนเปิดหน้า "เสร็จ" อย่าดึงซ้ำถี่
- `GET /shop/report` เพิ่ม `hours_today: [{ h, orders, revenue }]` (เฉพาะชั่วโมงที่มีออเดอร์ รวมแล้วเท่ายอดวันนี้) · `top_today` · `rejected_today`
**แอดมิน**: `GET|PUT /admin/invite` · `GET|POST /admin/paybacks` · `GET /admin/problems?tab=waiting|following|closed` · `GET /admin/problems/:id` · `POST /admin/problems/:id/action {action: follow|message_customer|flag_shop|close, text}`

## เพิ่มพร้อมเว็บแอดมินแบบใหม่ (27 ธ.ค. 2569 · migration 0059)
ทุกช่องเป็นของเพิ่ม แอปรุ่นเก่าใช้ต่อได้
- รีวิว (`GET /shops/:id/reviews`, `GET /orders/:id/review`, `GET /shop/reviews`) มี `team_reply`: คำตอบในชื่อ "ทีมงานกินแถวนี้" หรือ `null`
- `GET /shop/reviews` มี `can_reply`: `false` = ซ่อนปุ่มตอบ
- ห้องทีมงานและห้องถามร้านต่อ WebSocket ได้แล้ว: `/team-chat/ws` `/shop/support/ws` `/shops/:id/ask/ws` `/shop/asks/:id/ws` (docs/CHAT-REALTIME.md)
- ข้อความที่ทีมงานยกเลิกมี `kind: "unsent"` `body: "ยกเลิกข้อความแล้ว"` · `id` เดิม
- `GET /team-chat` ข้อความรูปมี `kind: "image"` · โหลดรูปที่ `GET /team-chat/photos/:id` ใช้ `id` ของข้อความ (ต้องล็อกอิน)
- `POST /ads/card-views { shops: [id] }` เรียกเมื่อการ์ดโฆษณาขึ้นจอ (ไม่เกิน 5 ร้าน) → 204
- `GET /app/version` และ `/app/version/shop` มี `latest_version` และ `notes`: สูงกว่ารุ่นในเครื่อง = หน้าต่างชวนอัปเดตที่กดปิดได้

## ลบแชททีมงานฝั่งตัวเอง (28 ธ.ค. 2569)
- `case.deletes_at` ใน `GET /shop/support` และ `GET /team-chat`: เวลาที่แชทของเคสที่ปิดแล้วจะลบเอง (48 ชม. หลังปิด) · เคสเปิดอยู่ = `null`
- `DELETE /shop/support/chat` และ `DELETE /team-chat/chat`: ลบฝั่งตัวเอง ได้หลังปิดเคสแล้ว ไม่งั้นได้ 409 · อีกฝั่งยังเห็นจนครบ 48 ชม.
