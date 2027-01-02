# API สำหรับแอปมือถือ (แอปสโตร)

แอป Android/iOS ใช้ API ตัวเดียวกับเว็บทั้ง 3 (worker `kin-taew-nee`) ต่างกันแค่วิธีล็อกอิน:
เว็บใช้คุกกี้ · แอปใช้ **token** ส่งใน header `Authorization: Bearer …`

> รายชื่อคำสั่งทั้งหมด (สร้างจากโค้ด ตรงกันเสมอ) อยู่ใน [API-LIST.md](API-LIST.md) · รายละเอียดที่แอปต้องรู้อยู่ในไฟล์นี้

## สารบัญ
1. พื้นฐาน: [ที่อยู่ API](#ที่อยู่-api) · [แก้ API โดยไม่ให้แอปรุ่นเก่าพัง](#แก้-api-โดยไม่ให้แอปรุ่นเก่าพัง) · [รูปแบบที่ใช้ร่วมกัน](#รูปแบบที่ใช้ร่วมกัน) · [ข้อผิดพลาด](#ข้อผิดพลาดที่เจอได้ทุกคำสั่ง) · [สถานะออเดอร์](#สถานะออเดอร์และเงินคืน)
2. บัญชี: [token สองตัว](#token-สองตัว) · [ล็อกอิน](#ล็อกอิน) · [หลังล็อกอิน](#หลังล็อกอิน) · [ลบบัญชี](#ลบบัญชี--delete-account)
3. ตารางคำสั่งของแอปลูกค้า: [ล็อกอินและเริ่มใช้](#ล็อกอินและเริ่มใช้) · [หน้าแรกและร้าน](#หน้าแรกและร้าน) · [สั่งและจ่าย](#สั่งและจ่าย) · [ออเดอร์ของฉัน](#ออเดอร์ของฉัน) · [แชท](#แชท) · [หน้าบัญชี](#หน้าบัญชี) · [แจ้งเตือนและวิดเจ็ต](#แจ้งเตือนและวิดเจ็ต)
4. ตารางคำสั่งของแอปร้าน: [ร้านและสมัครร้าน](#ร้านและสมัครร้าน) · [ออเดอร์ของร้าน](#ออเดอร์ของร้าน) · [งานส่ง](#งานส่ง) · [เมนูและวัตถุดิบ](#เมนูและวัตถุดิบ) · [โปรและโค้ด](#โปรและโค้ด) · [แชทกับแอดมิน](#แชทกับแอดมิน) · [พนักงาน](#พนักงาน) · [รายงาน รีวิว และการเงิน](#รายงาน-รีวิว-และการเงิน)
5. [ตัวอย่างข้อมูล](#ตัวอย่างข้อมูล) (ข้อมูลสมมติทั้งหมด)

## ที่อยู่ API
| ช่วง | Base URL |
|---|---|
| ตอนนี้ | `https://kin-taew-nee.kintaewnee.workers.dev/api` |
| มีโดเมนของตัวเองแล้ว | `https://api.<โดเมน>/api` (ที่อยู่ workers.dev ยังใช้ได้ตลอด แอปรุ่นเก่าไม่พัง) |

- คำขอและคำตอบเป็น JSON · เงินในออเดอร์เป็นสตางค์ · เวลาเป็น Unix วินาที
- ข้อความผิดพลาด: `{ "error": "ข้อความภาษาไทย", "code": "รหัสให้แอปเช็ก" }`
- แอปไม่ต้องส่ง `Origin` (Bearer ไม่โดนตรวจ CSRF) · จำกัดอัตราเหมือนเว็บ (ตอบ 429)

เว็บของเราที่อยู่คนละโดเมนย่อยกับ API (เช่น เว็บ `kintaewnee.com` เรียก `api.kintaewnee.com`) เรียกได้ด้วย CORS อัตโนมัติ · เว็บอื่นไม่ได้ · แอปมือถือไม่ต้องใช้ CORS

## แก้ API โดยไม่ให้แอปรุ่นเก่าพัง
คนที่ไม่กดอัปเดตยังใช้แอปรุ่นเก่ากับหลังบ้านตัวใหม่ หลังบ้านจึงต้องตอบแบบที่รุ่นเก่าอ่านได้เสมอ

**ทำได้เลย:** เพิ่มคำสั่งใหม่ · เพิ่มช่องใหม่ในคำตอบ · รับช่องใหม่ที่ไม่บังคับ

**ห้ามทำ**
| ห้าม | เพราะ |
|---|---|
| ลบหรือเปลี่ยนชื่อคำสั่ง | แอปรุ่นเก่ายังเรียกอยู่ |
| ลบหรือเปลี่ยนชื่อช่องในคำตอบ | แอปอ่านไม่เจอ หน้าอาจว่างหรือเปิดไม่ได้ |
| เปลี่ยนชนิดของช่อง (รวมถึงจำนวนเต็มเป็นทศนิยม และช่องที่มีค่าเสมอให้เป็น `null`) | แอปอ่านค่าไม่ได้ ทั้งหน้าอาจพัง |
| บังคับช่องที่แอปรุ่นเก่าไม่ได้ส่ง | รุ่นเก่าจะทำรายการไม่ได้ |

ค่าใหม่ในช่องเดิม (เช่น สถานะออเดอร์ใหม่ `kind` ข้อความใหม่) แอปรุ่นเก่าไม่รู้จัก: ดูก่อนว่ารุ่นเก่าจะแสดงอะไร และให้ `body` หรือข้อความสำรองอ่านรู้เรื่องเสมอ

**ตัวเช็กอัตโนมัติ** (อยู่ใน `npm run check` ทุก PR ต้องผ่าน)
| ตัวเช็ก | ไม่ผ่านเมื่อ | ทำอย่างไร |
|---|---|---|
| `npm run api:check` | `docs/API-LIST.md` ไม่ตรงกับโค้ด · คำสั่งที่แอปเคยใช้หายไป · แอปเรียกคำสั่งที่ไม่มี · คำสั่งที่แอปใช้ยังไม่มีในไฟล์นี้ | เพิ่มหรือเปลี่ยนคำสั่ง: รัน `npm run api:list` แล้วเขียนแถวในไฟล์นี้ · คำสั่งหาย: เอากลับมา |
| `tests/unit/api-shape.test.ts` | ช่องในคำตอบหายไปหรือเปลี่ยนชนิด · คำขอแบบที่แอปส่งอยู่ถูกปฏิเสธ | แก้โค้ดให้ตอบแบบเดิม · ช่องใหม่ไม่ทำให้ตก มีแค่คำเตือนให้รัน `npm run api:shapes` |

- `tests/shapes/*.json` จดทุกช่องและชนิดที่หลังบ้านตอบ (เช่น `"orders[].total": "int"`) แยกตามกลุ่ม: `home` หน้าแรกและร้าน · `orders` ออเดอร์ · `chat` แชท · `account` บัญชี · `shop-orders` `shop-menu` `shop-manage` ร้าน · **อยากรู้ทุกช่องของคำสั่งไหน เปิดไฟล์นี้**
- ยังไม่ได้จดช่องในคำตอบ (เช็กแค่ว่าคำสั่งยังอยู่): ล็อกอินที่ต้องใช้ Google Apple หรืออีเมล · สายสด · รูปบางชนิด · ค้นหาสถานที่ `POST /places` · จ่ายส่วนที่ขาด · ตรวจสลิปซ้ำ
- `tests/shapes/app-commands.json` จดคำสั่งที่แอปเคยใช้ เพิ่มได้ ห้ามลบ (รุ่นเก่าในเครื่องคนยังเรียกอยู่)
- `npm run api:shapes` เพิ่มช่องใหม่ให้เท่านั้น ไม่ลบและไม่แก้ชนิดให้ · คำสั่งใหม่ที่แอปใช้ ให้เพิ่มการเรียกใน `api-shape.test.ts` ด้วย

**ถ้าจำเป็นต้องเลิกช่องหรือคำสั่งจริง ๆ:** ถามเจ้าของก่อน → ออกแอปรุ่นที่ไม่ใช้แล้ว → ตั้งรุ่นต่ำสุดในหน้าแอดมิน (`GET /app/version` บอกให้รุ่นเก่ากว่าอัปเดต ดู [RELEASE-APPS.md](RELEASE-APPS.md)) → ค่อยลบออกจากโค้ดและแก้ไฟล์ใน `tests/shapes` ด้วยมือ พร้อมบอกเหตุผลใน PR

## รูปแบบที่ใช้ร่วมกัน
- **เงิน** เป็นสตางค์ จำนวนเต็ม (4500 = 45 บาท) · **Token** เป็นจำนวนเต็ม 1 = 1 Token ไม่ใช่สตางค์ · **เวลา** เป็น Unix วินาที · ช่วงเวลาในวันเป็นนาทีจากเที่ยงคืน (540 = 9:00) · วันในสัปดาห์ 0 = อาทิตย์
- **ตอบสำเร็จ**: คำสั่งที่แค่บันทึกตอบ `{ "ok": true }` · คำสั่งที่สร้างของใหม่ตอบ `{ "id": "…" }`
- **ค่าใช่/ไม่ใช่** บางช่องที่มาจากฐานข้อมูลตรง ๆ เป็น `1`/`0` (เช่น `available` `is_open` ใน `GET /shop`) บางช่องเป็น `true`/`false` ดูใน `tests/shapes`
- **อัปโหลดรูป** ส่งแบบ `multipart/form-data` ช่อง `file` (JPG PNG WEBP) · รูปร้านและเมนูแนบรูปเล็กช่อง `thumb` เพิ่มได้ · สลิปแนบ `qr` (ข้อความที่แอปอ่านจาก QR บนสลิป) และ `text` (ตัวหนังสือที่แอปอ่านจากรูป) เพิ่มได้ ไม่บังคับ
- **รูปส่วนตัว** (สลิป รูปในแชท QR) ต้องแนบ token ทุกครั้ง · ห้ามแอปเก็บถาวร · **รูปร้านและเมนู** (`image_url`) เปิดได้เลย ต่อท้าย `?s=sm` ได้รูปเล็ก
- **ส่งข้อความซ้ำอย่างปลอดภัย** ใส่หัว `X-Send-Id` และ `X-Send-Try` ดู [CHAT-REALTIME.md](CHAT-REALTIME.md)
- **สายสด (WebSocket)** ใช้แค่บอกว่ามีของใหม่ แล้วแอปโหลดคำสั่งปกติซ้ำ · ต่อไม่ได้ให้ดึงเป็นระยะแทน · รายละเอียดใน [CHAT-REALTIME.md](CHAT-REALTIME.md)
- **ภาษา** ข้อความจากเซิร์ฟเวอร์เป็นไทย · กล่องแจ้งเตือนขออังกฤษได้ด้วย `?lang=en`

## ข้อผิดพลาดที่เจอได้ทุกคำสั่ง
```json
{ "error": "ร้านปิดอยู่ตอนนี้", "code": "shop_closed" }
```
`error` เป็นข้อความไทยพร้อมแสดง · `code` มีเฉพาะเรื่องที่แอปต้องทำต่างออกไป (ไม่มี = แสดง `error` อย่างเดียว)

| status | ความหมาย | แอปทำอะไร |
|---|---|---|
| 400 | ข้อมูลที่ส่งไม่ครบหรือไม่ถูก | แสดง `error` ให้แก้ |
| 401 | `login_required` ยังไม่ล็อกอิน · `invalid_token` token หมดอายุ | ต่ออายุแล้วส่งซ้ำ 1 ครั้ง ไม่ได้ = หน้าล็อกอิน |
| 403 | ไม่มีสิทธิ์ · มี `needs` = ต้องทำอะไรก่อน: `terms` ยอมรับข้อกำหนด `profile` กรอกชื่อ `shop_terms` ข้อกำหนดร้าน | พาไปหน้าที่ต้องทำแล้วกลับมาทำต่อ |
| 404 | ไม่พบ (หรือเป็นของคนอื่น) | กลับหน้าก่อนหรือโหลดใหม่ |
| 409 | ทำตอนนี้ไม่ได้ เพราะสถานะเปลี่ยนไปแล้วหรือติดเงื่อนไข | แสดง `error` แล้วโหลดใหม่ |
| 410 | QR หมดอายุ | ขอใหม่ |
| 422 | รูปหรือสลิปใช้ไม่ได้ | ให้เลือกรูปใหม่ |
| 429 | กดถี่เกินไป | รอแล้วลองใหม่ ห้ามวนส่งเอง |
| 5xx | ระบบมีปัญหา | แสดงปุ่มลองใหม่ |

`code` ที่ใช้อยู่ · แอปต้องรับ `code` ที่ไม่รู้จักได้ด้วย (แสดง `error`)
| เรื่อง | `code` |
|---|---|
| บัญชี | `login_required` `invalid_token` `suspended` `invalid_grant` `reused` `refresh_in_progress` `invalid_id_token` `bad_request` `not_configured` `not_found` · อีเมลดูที่ [ล็อกอิน](#ล็อกอิน) |
| บล็อก | `blocked` คู่สนทนาบล็อกไว้ · `blocked_by_shop` ร้านไม่รับออเดอร์จากบัญชีนี้ |
| สั่งและจ่าย | `order_too_old` สั่งไว้นานเกินไป · `shop_closed` · `item_gone` เมนูหมด · `slip_qr_unreadable` `slip_date_mismatch` `slip_too_old` `slip_refused` แนบสลิปไม่ผ่าน ให้แสดง `error` · `refund_short` ยอดบนสลิปคืนเงินไม่พอ |
| แชทและค้นหา | `chat_pending` มีเรื่องค้างตอบ ลบแชทไม่ได้ · `search_down` ค้นแผนที่ไม่ได้ตอนนี้ |
| ลบบัญชีไม่ได้ | `open_orders` `open_refund` `has_shop` `is_staff` `is_admin` `is_demo` `shop_orders` `shop_refunds` `shop_disputes` |

## สถานะออเดอร์และเงินคืน
`method` วิธีรับ: `pickup` รับที่ร้าน · `delivery` ร้านส่ง · `dinein` กินที่ร้าน — `pay_method`: `promptpay` โอนแล้วแนบสลิป · `payshop` จ่ายตรงกับร้าน

| `status` | ความหมาย | ไปต่อ |
|---|---|---|
| `pending_payment` | รอจ่าย | `slip_review` · `awaiting_slip` |
| `awaiting_slip` | QR หมดเวลาแล้ว ยังแนบสลิปหรือขอ QR ใหม่ได้ | `slip_review` |
| `slip_review` | จ่ายแล้ว รอร้านยืนยันเงินเข้าและรับออเดอร์ | `preparing` · `rejected` |
| `preparing` | กำลังทำ | รับที่ร้าน `ready` · ร้านส่ง `delivering` · กินที่ร้าน `served` |
| `ready` `delivered` `served` | พร้อมรับ / ส่งถึงแล้ว / เสิร์ฟแล้ว | `completed` (ลูกค้ากดได้รับแล้ว หรือร้านกดจบ) |
| `delivering` | กำลังไปส่ง | `delivered` |
| `completed` `cancelled` `rejected` | จบแล้ว / ลูกค้ายกเลิก / ร้านปฏิเสธ | จบ |

`refund.status`: `awaiting_info` รอลูกค้าบอกบัญชี → `awaiting_transfer` รอร้านโอน → `sent` ร้านโอนแล้ว → `done` ลูกค้าได้รับ หรือ `disputed` ลูกค้าแจ้งว่าไม่ได้รับ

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
- ร้านเก็บเงินเพิ่มด้วย QR (#211): `POST /orders/:id/charges {amount, note?}` สร้างแถวใน `extras` ที่ `asked_by: "shop"` `items` ว่าง และ `status` เริ่มที่ `accepted` (รอลูกค้าจ่าย) · QR สลิป และยืนยันเงินใช้คำสั่งเดิม · `POST .../extras/:eid/cancel` ลูกค้ากด = ไม่จ่าย (`rejected`) ร้านกด = `cancelled` · ร้านยืนยัน `{ok:true}` ได้ทั้งตอน `paid_review` และตอนรอสลิปใหม่ (`accepted` ที่มี `has_slip`) · ข้อความในแชทเป็น `kind: "charge"` `meta.extra_id` แอปที่ยังไม่รู้จักแสดง `body`
- เงินเข้าพร้อมเพย์ของร้านโดยตรง ไม่แก้ `orders.total` · `GET /orders/:id` มี `extras_total` (ยอดใหม่ = total + extras_total)
- ออเดอร์จบแล้วส่งข้อความได้อีก 24 ชม.: `GET /orders/:id/messages` ส่ง `open: true` พร้อม `deletes_at` (เวลาที่แชทปิดและลบ)
- ลบแชทฝั่งตัวเอง: `DELETE /orders/:id/chat` (ลูกค้า เจ้าของร้าน หน้าร้าน) · `DELETE /shops/:id/ask` (ลูกค้า) · `DELETE /shop/asks/:id` (ร้าน) · 409 `chat_pending` = มีเรื่องที่ต้องตอบค้างอยู่ · `GET /shop/orders` มี `chat_hidden` = ร้านลบแล้วและยังไม่มีข้อความใหม่ หรือออเดอร์จบโดยไม่เคยคุยกัน (ไม่ต้องแสดงแถวในรายการแชท)
- ส่งรูปในแชท (ลูกค้าและร้าน): `POST /orders/:id/messages/photo` multipart `file` (JPG/PNG/WEBP ไม่เกิน 3 MB · แอปย่อเป็น WebP 1280px คุณภาพ 75 ก่อนส่ง) · ช่องเสริม `thumb` (รูปเล็ก WebP/JPG ด้านยาว 320px ไม่เกิน 200 KB) `w` `h` (ขนาดรูปเต็ม) ไม่ส่งก็ได้ ใช้กับการส่งรูปทุกห้องและรูปตอนส่งถึง → ข้อความ `kind: "image"` `meta: { photo, sm, w, h }` · ดูรูป `GET /orders/:id/messages/:mid/photo` เติม `?s=1` = รูปเล็ก ไม่มีรูปเล็กได้รูปเต็ม (ใช้ได้ทุกที่อยู่รูปในแชท) (ต้องส่ง token · เฉพาะลูกค้าและร้านของออเดอร์ แอดมินดูได้เฉพาะรูปที่ถูกแจ้ง) · ส่งได้ไม่จำกัดจำนวน · เก็บเข้ารหัสใน R2 `chat/{orderId}/` ลบพร้อมแชท 24 ชม. หลังออเดอร์ปิด
- ตอบกลับข้อความ (ทุกห้อง): ส่ง `reply_to` (รหัสข้อความในห้องเดียวกัน ไม่ส่งก็ได้) ไปกับ `POST` ข้อความของห้องนั้น · ข้อความที่ตอบมี `reply: { id, body, kind, mine, gone?, by?, author_name? }` · `gone` = `deleted` หรือ `unsent` (body ว่างหรือไม่ต้องแสดง) · รหัสที่ไม่มีในห้อง = 400
- ยกเลิกข้อความ: `DELETE /orders/:id/messages/:mid` · `DELETE /shops/:id/ask/messages/:mid` (ลูกค้า) · `DELETE /shop/asks/:id/messages/:mid` (ร้าน) · ข้อความที่คนเปิดอยู่ยกเลิกได้มี `unsend_until` (วินาที) ให้โชว์เมนูถึงเวลานั้น · เกินเวลา = 409 `too_late` · ข้อความที่ยกเลิกแล้วมี `kind: "unsent"` และ `body` = "ยกเลิกข้อความแล้ว" (แอปที่ยังไม่รู้จักแสดง body ได้เลย) · ข้อความถามก่อนสั่งมี `kind` เพิ่ม
- สติกเกอร์ (ทุกห้อง): ส่ง `{ "kind": "sticker", "sticker": "<รหัส>", "reply_to"? }` ไปที่ `POST` ข้อความของห้องนั้น ไม่ต้องส่ง `body` · รหัส `hello thanks ok wait cooking done coming here yummy hungry sorry nevermind` รหัสอื่น = 400 · ข้อความที่ได้มี `kind: "sticker"` `sticker` และ `body` = "สติกเกอร์ สวัสดี" (แอปที่ยังไม่รู้จักแสดง body)
- `GET /orders/:id/messages` มี `quick_now[]` = ข้อความด่วนของคนที่เปิดอยู่ตามสถานะตอนนี้ (ลูกค้า ร้าน คนส่ง) · `quick` ของเดิมยังอยู่
- หมายเหตุที่ร้านใส่ในออเดอร์จากแชท (#213): ช่องใหม่ `shop_notes[]{id, body}` ใน `items[]` และในตัวออเดอร์ (ทั้งออเดอร์) ของ `GET /orders/:id` · `GET /shop/orders` · `GET /shop/orders/done` · `GET /orders/:id/messages` (`order.items[]` `order.shop_notes`) · `note` เดิมยังเป็นของที่ลูกค้าเขียน แสดงต่อกันด้วย " · " · `events[]` มี `key: "note"` พร้อม `note_id` `note` (แอปที่ยังไม่รู้จักแสดง `text` ได้เลย)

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
- เงินที่ร้านเก็บเพิ่มด้วย QR (#211) อยู่ใน `receipt.extras` เป็นบรรทัดเดียว: `name` = เหตุผลที่ร้านพิมพ์ (ไม่พิมพ์ = "เก็บเงินเพิ่ม") `qty` = 1 · ขึ้นเมื่อร้านยืนยันว่าเงินเข้าแล้วเท่านั้น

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

# คำสั่งที่แอปใช้
อ่านตาราง: **ส่ง** = ช่องใน JSON (มี `?` ท้าย = ไม่บังคับ) · **ได้** = ช่องหลักในคำตอบ ทุกช่องพร้อมชนิดอยู่ใน `tests/shapes/` · **ผิดพลาด** = เฉพาะที่ต่างจาก [ข้อผิดพลาดที่เจอได้ทุกคำสั่ง](#ข้อผิดพลาดที่เจอได้ทุกคำสั่ง) (ไม่พบของที่ขอ = 404 ทุกคำสั่ง จึงไม่เขียนซ้ำ) · 🌐 = ไม่ต้องล็อกอิน

## ล็อกอินและเริ่มใช้
รายละเอียดการล็อกอินแต่ละแบบอยู่ที่ [ล็อกอิน](#ล็อกอิน) · ล็อกอินสำเร็จได้คู่ token เหมือนกันทุกแบบ

| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /auth/config` 🌐 | | `app{google, line, apple, email, google_web_client_id}` เปิดปุ่มไหนได้ · ช่องนอก `app` เป็นของเว็บ | |
| `POST /auth/app/google` 🌐 | `id_token` `nonce?` `device_name?` `platform?` | คู่ token | 401 `invalid_id_token` · 403 `suspended` · 503 `not_configured` |
| `POST /auth/app/apple` 🌐 | `identity_token` `nonce` `name?` `authorization_code?` `device_name?` `platform?` | คู่ token | เหมือน Google |
| `POST /auth/email/signup` 🌐 | `email` `password` `name?` | `resend_in` ส่งรหัสทางอีเมลแล้ว | 400 `bad_email` `weak_password` · 409 `exists` · 429 `too_soon` |
| `POST /auth/email/verify` 🌐 | `email` `code` + หัว `X-Client: app` | คู่ token | 400 `wrong_code` `code_expired` · 429 `code_locked` |
| `POST /auth/email/login` 🌐 | `email` `password` + หัว `X-Client: app` | คู่ token | 401 `wrong_password` · 429 `locked` |
| `POST /auth/email/reset` 🌐 | `email` | `resend_in` ตอบเหมือนกันเสมอ | 429 `too_soon` |
| `POST /auth/email/reset/confirm` 🌐 | `email` `code` `password` + หัว `X-Client: app` | คู่ token (เครื่องอื่นออกจากระบบหมด) | เหมือน verify |
| `POST /auth/demo` 🌐 | `as`: `customer` `shop` `admin` + หัว `X-Client: app` | คู่ token ของบัญชีทดลอง | 403 ปิดอยู่ |
| `POST /auth/app/refresh` 🌐 | `refresh_token` | คู่ token ใหม่ | ดู [ต่ออายุ](#ต่ออายุ--post-authapprefresh) |
| `POST /auth/app/logout` | `refresh_token?` | `ok` เสมอ | |
| `GET /me` 🌐 | | `user` หรือ `null` · `needs{terms, profile, shop_terms}` ต้องทำอะไรก่อน · `shop{id, name, status, is_open}` ร้านของฉัน · `staff{id, name, role}` ร้านที่เป็นพนักงาน · `removed_from{name, at}` เพิ่งถูกนำออกจากร้าน · `unread` แจ้งเตือนที่ยังไม่อ่าน | ไม่ตอบ 401 |
| `POST /account/terms` | ลูกค้า: `accept` `privacy` `promo?` · ร้าน: `kind: "shop"` `accept` `customer_data` | `ok` | 400 ยังไม่ติ๊ก |
| `POST /account/profile` | `name` `nickname` `home_note?` `promo?` | `ok` | 400 |
| `GET /app/version` 🌐 | | `ios` และ `android`: `min_version` ต่ำกว่านี้ต้องอัปเดต · `latest_version` · `notes` · `store_url` | |
| `GET /app/version/shop` 🌐 | | เหมือนบน สำหรับแอปร้าน | |
| `POST /funnel` 🌐 | `step`: `view_shop` `add_cart` | 204 ไม่มีเนื้อหา · นับแบบไม่ระบุตัวคน | 400 |

## หน้าแรกและร้าน
คำสั่งกลุ่มนี้ดูได้โดยไม่ล็อกอิน ล็อกอินแล้วร้านที่บล็อกไว้จะหายไป

| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /shops` 🌐 | | `shops[]`: `id` `name` `description` `image_url` `cuisine` `groups[]` `lat` `lng` · เปิดไหม `is_open` `hours` `closure` `closure_part` · คิว `queue_count` `queue_minutes` `prep_minutes` `busy` · รับแบบไหน `methods{pickup, delivery, dinein}` `payshop` `pickup_slots` · ค่าส่ง `delivery` `delivery_summary` · `rating` `rating_count` · `sponsored` การ์ดโฆษณา · เมนูขายดีที่ยังสั่งได้ไม่เกิน 3 อย่าง `top_items[]{id, name, price, image_url}` | |
| `GET /demo/shops` | | เหมือน `/shops` แต่เป็นร้านตัวอย่าง (บัญชีทดลองเท่านั้น คนอื่นได้รายการว่าง) | |
| `GET /shops/:id` 🌐 | | `shop` เหมือนบน · `categories[]{id, name}` · `items[]{id, category_id, name, description, price, available, image_url, options[]}` · `promos[]` โปรของร้าน · `deals` เมนูที่ลดราคา (คีย์ = รหัสเมนู) | 404 |
| `GET /shops/:id/slots` 🌐 | | `slots[]{at, left}` ช่วงเวลานัดรับที่เลือกได้ | |
| `GET /shops/:id/codes` 🌐 | | `codes[]{code, description, audience, ends_at, left}` โค้ดที่ร้านเปิดให้เห็น | |
| `GET /shops/:id/reviews` 🌐 | `?tag=` ป้ายเดียว เช่น `tasty` | `reviews[]{id, name, rating, body, tags[], reply, team_reply, created_at, menu, menu_more}` ล่าสุด 30 รายการ · `name` ปิดไว้เหลือตัวแรก (`ก***`) · `menu` เมนูหลักที่สั่ง `menu_more` จำนวนเมนูที่เหลือ · `summary{stars[5], tags{}}` นับทุกรีวิว (`stars[0]` = 1 ดาว) · `recommended[]{id, reviews}` เมนูแนะนำจากออเดอร์ 4–5 ดาว (`reviews: 0` = ยังไม่มีรีวิว เป็นเมนูขายดี) | |
| `GET /search` 🌐 | `?q=` ไม่เกิน 60 ตัว | `results[]{shop_id, count, items[], named, score}` เรียงแล้ว · `similar[]` เมื่อไม่เจอ · `suggest[]{text, kind, shops}` · `query{text, fixed}` · `items[]` แบบเดิม · `ads[]{shop_id, related}` ร้านโฆษณาเหนือผลค้นหา ต้องมีป้าย "โฆษณา" ข้ามร้านที่ปิดหรือส่งไม่ถึง | |
| `GET /spin/menu` 🌐 | | `items[]{id, name, price, image_url, shop_id, shop_name}` สำหรับวงล้อสุ่มเมนู | |
| `GET /home/extras` 🌐 | | `pin` แถบปักหมุดหรือ `null`: `{id, level, title, body, target, closable, until}` `level` = `info` `warn` `urgent` · `groups[]` ชุดการ์ดที่ขึ้นตอนนี้ทุกหน้า: `{id, kind, title, sub, cover, image_url, color, page, spot, ad, ends_at, tag, shop_ids[], tiles[]}` · จับ `shop_ids` กับ `GET /shops` เอง แสดงเฉพาะร้านที่เปิด เหลือน้อยกว่า 2 = ซ่อน · `target` `shop:ID` `group:ID` `find:คำ` `codes` `spin` `search` `orders` `invite` หรือว่าง · ไม่รู้จัก = ข้าม | |
| `GET /home/groups/:id` 🌐 | `id` = ชุด หรือ `free` `code` `new` `rating` | `group` ช่องเดียวกับด้านบน | 404 ชุดหมดเวลา |
| `GET /home/popups` 🌐 | | `popups[]{id, kind, layout, image_url, title, body, cta, target, often}` ที่คนนี้มีสิทธิ์เห็น · แอปเลือก 1 อันต่อวันและจำในเครื่องเอง (`shared/home-extras.ts` `pickPopup`) | |
| `POST /home/seen` 🌐 | `{ id, tap? }` | นับคนเห็น/คนกด คนละครั้งต่ออัน | |
| `GET /status` 🌐 | `?app=shop` = ขอแถบปักหมุดของแอปร้านด้วย | `maintenance{on, note, until}` · `pin` เฉพาะแอปร้าน | |
| `GET /banners` 🌐 | | `banners[]{id, shop_id, shop_name, image_url, weight, new_shop}` `weight` = โอกาสขึ้นก่อน | |
| `POST /ads/banner-events` 🌐 | `views[]` รหัสแบนเนอร์ที่เห็น (ไม่เกิน 5) · `tap` รหัสที่แตะ | 204 | 400 |
| `POST /ads/card-views` 🌐 | `shops[]` รหัสร้านของการ์ดโฆษณาที่ขึ้นจอ (ไม่เกิน 5) | 204 | 400 |
| `POST /ads/click` 🌐 | `shopId` | `ok` | 400 |
| `GET /favorites` | | `shop_ids[]` | |
| `PUT /favorites/:shopId` | | `ok` (ซ้ำได้) | 404 |
| `DELETE /favorites/:shopId` | | `ok` | |
| `POST /places` 🌐 | `q` | `places[]{name, detail, lat, lng}` ไม่เกิน 6 | 503 `search_down` |
| `POST /places/near` 🌐 | `lat` `lng` ของหมุดที่ลูกค้าปักเอง | `auto` ชื่อที่เติมให้ได้หรือ `null` · `list[]{name, detail, lat, lng, m}` | |
| `GET /places/names` 🌐 | | `names[]` = `[ชื่อ, lat, lng]` | |
| `GET /img/*` 🌐 | `?s=sm` รูปเล็ก | ไฟล์รูป ใช้ตาม `image_url` ที่ได้มา ไม่ต้องประกอบเอง | 404 |

`closure` = ช่วงที่ร้านหยุดทั้งวัน `{from, to, now, reopen, note}` วันที่แบบ `YYYY-MM-DD` · `closure_part` = หยุดบางเวลา/บางวิธี `{from, to, now, at: [นาทีเริ่ม, นาทีจบ], only: ["delivery"]}` · `hours` = `{auto, days: 7 วันเริ่มวันอาทิตย์ แต่ละวันเป็นช่วง [นาทีเปิด, นาทีปิด]}`

`options[]` ตัวเลือกเมนู: `{id, name, min, max, choices: [{id, name, price, sold_out}]}` · `price` บวกเพิ่มจากราคาเมนู · `min` 1 = ต้องเลือก

## สั่งและจ่าย
| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `POST /quote` 🌐 | ตะกร้า (ข้างล่าง) | `subtotal` `delivery_fee` `free_delivery` `next_free_at` `distance_m` · `discount` จากโค้ด `discount_code` `discount_error` โค้ดใช้ไม่ได้เพราะอะไร · `promo_discount` `promos[]{id, name, amount}` · `platform_discount` · `total` | 400 ร้านปิด เมนูหมด ไม่ถึงขั้นต่ำ ไกลเกิน · `needsPin: true` = ยังไม่ปักหมุด · `distanceM` = ระยะที่ไกลเกิน |
| `POST /orders` | ตะกร้า | `id` `code` เลขที่ลูกค้าเห็น | 400 เหมือน `/quote` หรือโค้ดใช้ไม่ได้ · 403 + `needs` · 403 `blocked_by_shop` · 409 ช่วงนัดรับเต็ม โค้ดหมด |
| `GET /orders/:id/qr` | | `payload` ข้อความทำ QR · `amount` · แอปวาด QR และกรอบ Thai QR เอง | 410 QR หมดอายุ |
| `GET /orders/:id/pay-to` | | `pay_to` ช่องทางโอนที่ร้านเปิดไว้ หรือ `null` เมื่อไม่มียอดต้องจ่าย: `ways[]` (`qr` `number` `bank` ไม่รู้จัก = ข้าม) · `qr_name` · `promptpay{no, show, name}` · `bank{code, bank, logo_url, no, show, name}` · มากับ `GET /orders/:id` ด้วย | 404 |
| `GET /banks` 🌐 | | `banks[]{code, name, listed, logo_url}` · `marks{thaiqr, promptpay, qricon}` รูปบนกรอบ QR (`null` = ใช้ตัวหนังสือ) · `updated_at` · จำไว้ในเครื่องได้ | |
| `GET /orders/:id/qr.svg` | | รูป QR พร้อมเพย์ (SVG) เมื่อ `status = pending_payment` | 410 QR หมดอายุ |
| `POST /orders/:id/new-qr` | | `qr_expires_at` (ยังไม่หมดอายุ = เวลาเดิม) | 409 `order_too_old` `shop_closed` `item_gone` หรือขอไม่ได้แล้ว |
| `POST /orders/:id/slip` | multipart `file` `qr?` `text?` | `status: "slip_review"` · `check` ผลอ่านสลิปไว้แสดง (`verdict` `amount_expected` `amount_read` `needs_shop_confirm` …) | 400/422 รูปหรือ QR ใช้ไม่ได้ · 409 สลิปใช้กับออเดอร์นี้ไม่ได้ หรือแนบไม่ได้แล้ว · แสดง `error` ตามที่ได้ |
| `GET /orders/:id/slip` | | รูปสลิปของออเดอร์ (ลูกค้าและร้าน) | 404 |
| `GET /orders/:id/rest-qr` | | `payload` ข้อความทำ QR · `amount` ส่วนที่ขาด · `promptpay_name` | 409 ไม่มียอดค้าง |
| `POST /orders/:id/rest-slip` | multipart เหมือนสลิป | `paid` ครบแล้วหรือรอร้านตรวจ | เหมือนสลิป |
| `GET /orders/:id/rest-slip` | | รูปสลิปส่วนที่จ่ายเพิ่ม | 404 |
| `GET /orders/:id/payshop-qr` | | รูป QR ของร้าน เมื่อ `pay_method = payshop` | 404 |
| `POST /orders/:id/paid-at-shop` | | `ok` ลูกค้าแจ้งว่าจ่ายกับร้านแล้ว | 409 |

**ตะกร้า** (ใช้ทั้ง `/quote` และ `/orders`)
| ช่อง | ชนิด | ความหมาย |
|---|---|---|
| `shopId` | ข้อความ | รหัสร้าน |
| `items[]` | รายการ | `{id, qty, choices?: ["g1:c1"], note?}` · `id` = รหัสเมนู หรือ `combo:<รหัสโปร>` · `choices` = `รหัสกลุ่ม:รหัสตัวเลือก` |
| `method` | ข้อความ | `pickup` `delivery` `dinein` |
| `payMethod?` | ข้อความ | `promptpay` (ไม่ส่ง = ค่านี้) `payshop` |
| `lat?` `lng?` `phone?` `note?` `placeBy?` | | บังคับเมื่อร้านส่ง: หมุดและเบอร์โทร · `note` จุดส่ง · `placeBy` = `typed` `search` `near` |
| `pickupAt?` | เวลา | นัดรับ ใช้ค่า `at` จาก `/shops/:id/slots` · ไม่ส่ง = เร็วที่สุด |
| `tableLabel?` `tableSession?` | ข้อความ | กินที่ร้าน: โต๊ะ และรหัสรอบโต๊ะที่แอปสร้างเอง (สั่งเพิ่มหลายรอบ) |
| `discountCode?` | ข้อความ | โค้ดร้าน รหัสชวน หรือโค้ดรางวัล 1 โค้ดต่อออเดอร์ |
| `sendDiet?` `fromAd?` `savePhone?` | ใช่/ไม่ใช่ | ส่งข้อมูลการกินให้ร้าน · เข้าร้านจากการ์ดโฆษณา · ลูกค้าติ๊ก "จำเบอร์นี้ไว้ใช้ครั้งหน้า" (จำเมื่อสั่งสำเร็จ) |

## ออเดอร์ของฉัน
| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /orders` | `?filter=` `pickup` `delivery` `dinein` `cancelled` · `?q=` · `?before=<created_at>` · `?limit=` (สูงสุด 50) | `orders[]` ช่องเดียวกับ `order` ข้างล่าง เพิ่ม `shop_name` `item_count` `item_summary` `refund_status` `my_rating` (ดาวที่ลูกค้าให้ไว้ 1–5 หรือ null) | |
| `GET /orders/:id` | | `order` · `items[]{id, menu_item_id, name, qty, price, choices[], options_text, note}` · `shop{id, name, phone, lat, lng, promptpay_name}` · `queue{no, ahead, calling, wait_min, slip_wait_min}` หรือ `null` · `refund` หรือ `null` · `rounds[]` ออเดอร์อื่นของโต๊ะเดียวกัน · `extras_total` · `chat_unread` · `live` ดู [LIVE-NOTIFICATIONS.md](LIVE-NOTIFICATIONS.md) · `promptpay_hint` | 404 |
| `GET /orders/history` | `?month=YYYY-MM` | `month` `months[]` · `orders[]{id, code, shop_name, status, method, total, refund_status, refund_amount, paid_at, created_at}` · `paid` `refunded` `spent` ของเดือน | |
| `GET /orders/again` | | `orders[]{id, total, items[], shop}` สั่งซ้ำได้ทันที | |
| `POST /orders/:id/cancel` | `reason?` | `refund` = ร้านต้องคืนเงินไหม | 409 ร้านรับไปแล้ว |
| `POST /orders/:id/received` | | `ok` ลูกค้าได้รับแล้ว → `completed` | 409 ยังไม่ถึงขั้น |
| `POST /orders/:id/refund-info` | `channel` `promptpay` หรือ `bank` · `account_no` `account_name` · `bank` (เมื่อเป็นธนาคาร) · `save?` เก็บไว้ใช้ครั้งหน้า · หรือ `use_saved: true` อย่างเดียว | `ok` | 400 เลขไม่ถูก · 409 แก้ไม่ได้แล้ว |
| `GET /orders/:id/refund-slip` | | รูปสลิปที่ร้านโอนคืน | 404 |
| `POST /orders/:id/refund-received` | | `ok` ปิดเรื่องคืนเงิน | 409 |
| `POST /orders/:id/refund-not-received` | `note?` | `ok` ส่งเรื่องให้ทีมงาน | 409 |
| `GET /orders/:id/dispute` | | `dispute{kind, can_share, slip_shared}` หรือ `null` | |
| `POST /orders/:id/dispute/share-slip` | | `ok` ยินยอมให้ทีมงานดูสลิปของเรื่องนี้ | 409 |
| `GET /orders/:id/review` | | `can_review` · `review{rating, body, tags[], reply, team_reply, created_at}` หรือ `null` | |
| `POST /orders/:id/review` | `rating` 1–5 · `body?` ไม่เกิน 300 ตัว · `tags?` `tasty` `generous` `fast` `kind` | `ok` | 400 · 409 รีวิวแล้วหรือเกิน 7 วัน |
| `PATCH /orders/:id/review` | เหมือนบน (ไม่ส่ง `tags` = ป้ายเดิม) | `ok` | 409 เกิน 7 วัน |
| `DELETE /orders/:id/review` | | `ok` | 409 เกิน 7 วัน |
| `POST /orders/:id/problem` | `category` `missing` `wrong` `food` `not_confirmed` `no_refund` `other` · `body?` (`other` ต้องมี) | `id` | 409 แจ้งไว้แล้ว ยังไม่จ่าย หรือเกิน 7 วัน |
| `GET /orders/:id/problem` | | `problem{id, category, category_text, body, status, created_at, shop_replied_at, escalated_at, closed_at}` หรือ `null` | |
| `POST /reviews/:id/report` | `reason` · `part?` `review` หรือ `reply` | `id` | 400 |

ช่องหลักใน `order`: `id` `code` `status` `method` `pay_method` · เงิน `subtotal` `delivery_fee` `discount` `promo_discount` `platform_discount` `total` · รับของ `pickup_code` `pickup_at` `queue_no` `table_label` · ส่ง `delivery_lat` `delivery_lng` `delivery_note` `distance_m` `phone` `delivered_photo` · จ่าย `qr_active` `qr_expires_at` `has_slip` `slip_check` `paid_at` · เหตุผล `cancel_reason` `reject_reason` · เวลา `created_at` `ready_at` `arrived_at` `updated_at`

## แชท
มี 4 ห้อง: ออเดอร์ (`/orders/:id/messages`) · ถามร้านก่อนสั่ง (`/shops/:id/ask`) · ลูกค้ากับทีมงาน (`/team-chat`) · ร้านกับแอดมิน ([ข้างล่าง](#แชทกับแอดมิน)) · การ์ดในแชทดู [การ์ดในแชทและขอเพิ่มเมนู](#การ์ดในแชทและขอเพิ่มเมนู-12-ธค-2569)

| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /chats` | | `chats[]` แชทตามออเดอร์ · `asks[]` ถามก่อนสั่ง · `team{unread, last}` | |
| `GET /chats/unread` | | `chats` `asks` `team` จำนวนที่ยังไม่อ่าน · `latest` ข้อความใหม่สุด `{order_id, code, shop_name, body, at}` · `latest_ask` | |
| `GET /orders/:id/messages` | `?open=1` เปิดห้องอยู่ (นับว่าอ่านแล้ว) | `messages[]{id, sender, kind, body, meta, mine, by, created_at}` · `me` `open` `blocked` `muted` `courier` · `peer_seen_at` `peer_typing` · `extras[]` (`asked_by` customer หรือ shop · `has_slip` `slip_uploaded_at` `updated_at`) `events[]` `order` `shop` · `can_charge` ร้านเก็บเงินเพิ่มได้ · `quick[]` ข้อความด่วนของร้าน · `deletes_at` | |
| `POST /orders/:id/messages` | `body` ไม่เกิน 500 ตัว · หรือการ์ด `kind` `order` + `order_id` / `arrived` / `pickup` + `note` หรือ `lat` `lng` · `reply_to?` รหัสข้อความที่ตอบ | `id` `created_at` | 403 `blocked` · 409 แชทปิดแล้ว |
| `POST /orders/:id/messages/photo` | multipart `file` ไม่เกิน 3 MB | `id` `created_at` | 400 · 403 `blocked` · 409 |
| `GET /orders/:id/messages/:mid/photo` | | รูป | 404 |
| `DELETE /orders/:id/messages/:mid` | | `ok` ยกเลิกข้อความของฝั่งตัวเองภายใน 15 นาที (รูปตอนส่งถึงยกเลิกไม่ได้) | 403 · 404 · 409 `too_late` |
| `POST /orders/:id/typing` | | `ok` บอกว่ากำลังพิมพ์ (ใช้เมื่อสายสดต่อไม่ได้) | |
| `GET /orders/:id/ws` | WebSocket | สัญญาณว่ามีของใหม่ | ดู CHAT-REALTIME |
| `POST /orders/:id/chat/mute` | `muted` | `muted` | |
| `DELETE /orders/:id/chat` | | `ok` ลบฝั่งตัวเอง | 409 `chat_pending` |
| `POST /orders/:id/report` | `reason` `message_id?` | `id` | 400 |
| `GET /orders/:id/chat/shareable` | | `orders[]{id, code, item_summary, method, status, total, created_at}` ออเดอร์ที่ส่งเป็นการ์ดได้ | |
| `POST /orders/:id/extras` | `items[]{item_id, qty}` ไม่เกิน 10 เมนู · `note?` | `id` `amount` `status: "pending"` | 409 ขอไม่ได้ตอนนี้ เมนูหมด หรือค้างครบ 3 คำขอ |
| `POST /orders/:id/charges` | (ร้าน คนส่งไม่ได้) `amount` สตางค์ 100–50000 · `note?` ไม่เกิน 140 ตัว | `id` | 400 `too_much` เกิน 500฿ หรือน้อยกว่า 1฿ · 409 `already_sent` ยอดนี้เพิ่งส่ง หรือเก็บเพิ่มตอนนี้ไม่ได้ · 403 `blocked` |
| `POST /orders/:id/extras/:eid/cancel` | ลูกค้า · ร้านเฉพาะที่ `asked_by: "shop"` | `ok` `status` | 409 แนบสลิปแล้ว |
| `POST /orders/:id/extras/:eid/answer` | (ร้าน) `accept` | `status` `accepted` หรือ `rejected` | 409 ตอบไปแล้ว |
| `GET /orders/:id/extras/:eid/qr` | | `payload` ข้อความทำ QR · `amount` · `promptpay_name` | 410 |
| `POST /orders/:id/extras/:eid/slip` | multipart เหมือนสลิปออเดอร์ | `status: "paid_review"` | เหมือนสลิปออเดอร์ |
| `GET /orders/:id/extras/:eid/slip` | | รูปสลิป | 404 |
| `POST /orders/:id/extras/:eid/confirm` | (ร้าน) `ok` เงินเข้าไหม | `status` | 409 |
| `GET /orders/:id/swaps` | (ร้าน) | `lines[]{id, name, qty, price, choices[]}` เมนูที่เสนอแทนได้ (ราคาเท่ากัน) | |
| `POST /orders/:id/swaps` | (ร้าน) `line_id` `menu_item_id` | `id` | 403 `blocked` · 409 |
| `POST /orders/:id/swaps/:mid/answer` | (ลูกค้า) `accept` | `ok` | 409 ตอบไปแล้ว |
| `GET /orders/:id/notes` | (ร้าน คนส่งไม่ได้) | `code` `open` ยังใส่ได้ · `items[]{id, name, qty, options_text, note}` · `notes[]{id, item_id, body}` `item_id` ว่าง = ทั้งออเดอร์ | 404 |
| `POST /orders/:id/notes` | (ร้าน) `body` ไม่เกิน 140 ตัว · `item_id?` ไม่ส่ง = ทั้งออเดอร์ | `id` ไม่เปลี่ยนราคา | 400 · 409 `food_ready` อาหารเสร็จหรือออเดอร์จบแล้ว · 409 ครบ 20 อัน |
| `PATCH /orders/:id/notes/:nid` | (ร้าน) `body` | `ok` | 404 ถูกลบไปแล้ว · 409 `food_ready` |
| `DELETE /orders/:id/notes/:nid` | (ร้าน) | `ok` | 404 · 409 `food_ready` |
| `GET /shops/:id/ask` | | `messages[]{id, sender, body, mine, auto, created_at}` · `shop{id, name, open}` · `blocked` `keep_days` `peer_seen_at` `now` | |
| `POST /shops/:id/ask` | `body` ไม่เกิน 500 ตัว · `reply_to?` รหัสข้อความที่ตอบ | `id` `created_at` | 403 `blocked_by_shop` · 409 ร้านของตัวเอง หรือบล็อกร้านอยู่ |
| `DELETE /shops/:id/ask/messages/:mid` | | `ok` ยกเลิกข้อความของตัวเองภายใน 15 นาที | 403 · 404 · 409 `too_late` |
| `DELETE /shops/:id/ask` | | `ok` ลบฝั่งตัวเอง | |
| `GET /shops/:id/ask/ws` | WebSocket | | |
| `POST /shops/:id/ask/report` | `reason` | `ok` | 400 |
| `GET /team-chat` | | `messages[]{id, sender, kind, body, author_name, mine, created_at}` · `case{no, topic, title, open, opened_at, closed_at, deletes_at, can_rate, stars, note}` หรือ `null` · `help[]` คำถามที่พบบ่อย · `peer_seen_at` `now` | |
| `POST /team-chat/photo` | รูปใน `file` ไม่เกิน 3 MB (`thumb` `w` `h` ไม่บังคับ) · `?topic=` เหมือนข้อความ | `id` | 400 |
| `POST /team-chat/messages` | `body` ไม่เกิน 1,000 ตัว · `topic?` เรื่องที่ถาม (รหัสจาก `help[]`) · `reply_to?` รหัสข้อความที่ตอบ | `id` `created_at` | 400 |
| `GET /team-chat/photos/:id` | | รูปที่ทีมงานส่ง | 404 |
| `GET /team-chat/ws` | WebSocket | | |
| `POST /team-chat/cases/:no/rate` | `stars` 1–5 · `note?` | `ok` | 400 ให้คะแนนไม่ได้แล้ว |
| `DELETE /team-chat/chat` | | `ok` ลบฝั่งตัวเอง | 409 เคสยังไม่ปิด |
| `GET /blocks` | | `shop_ids[]` · `shops[]{id, name, image_url}` | |
| `POST /shops/:id/block` | | `ok` | |
| `DELETE /shops/:id/block` | | `ok` | |

## หน้าบัญชี
| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /account/summary` | `?month=YYYY-MM` | `month` `orders` `spent` `avg` `prev_spent` `weekly[]` `top_shops[]` `top_menu` `usual_hour` | |
| `GET /account/phone` | | `phone` เบอร์ที่ลูกค้าให้จำไว้ หรือ `null` | |
| `PUT /account/phone` | `phone` มือถือ 10 หลัก (06 08 09) | `phone` | 400 |
| `DELETE /account/phone` | | `ok` | |
| `GET /account/diet` | | `diet{allergies[], spice, diets[], note}` | |
| `PUT /account/diet` | ช่องใน `diet` (ส่งทั้งชุด) · `spice` `none` `mild` `normal` `hot` หรือ `null` | `diet` ที่บันทึก | |
| `GET /account/notify-prefs` | | `prefs{order, chat, daily_spin, review, fav_open, promo}` | |
| `PUT /account/notify-prefs` | เฉพาะหมวดที่เปลี่ยน | `prefs` ทั้งชุด | |
| `GET /account/addresses` | | `addresses[]{id, label, place, note, lat, lng, is_default, created_at}` · `max` | |
| `POST /account/addresses` | `label` `lat` `lng` · `place?` `note?` `is_default?` | `id` | 400 · 409 ครบ 10 ที่ |
| `PATCH /account/addresses/:id` | เฉพาะช่องที่เปลี่ยน | `ok` | 400 |
| `DELETE /account/addresses/:id` | | `ok` | |
| `GET /account/favorites` | | `shops[]{id, name, image_url, rating}` · `menus[]{id, name, price, available, image_url, shop_id, shop_name}` | |
| `PUT /account/favorite-menus/:id` | | `ok` | 404 |
| `DELETE /account/favorite-menus/:id` | | `ok` | |
| `GET /account/codes` | | `codes[]{id, code, source, shop_id, shop_name, description, discount{kind, value, min_order, max_discount}, expires_at, state}` | |
| `POST /account/codes` | `code` `shop_id?` | `ok` | 400 · 404 · 409 โค้ดนี้ใส่ตอนสั่งได้เลย |
| `DELETE /account/codes/:id` | | `ok` | |
| `GET /account/invite` | | `enabled: false` = ซ่อนการ์ด · เปิดอยู่ได้ `code` `friend_amount` `reward_amount` `min_order` `reward_days` `invited_count` `invited[]{name, state, at}` | |
| `GET /account/reviews` | | `pending[]` รอรีวิว · `written[]` เขียนแล้ว (`editable`) · `shown_as` ชื่อที่คนอื่นเห็น | |
| `GET /account/problems` | | `problems[]` ช่องเดียวกับ `GET /orders/:id/problem` เพิ่ม `code` `shop_name` | |
| `GET /account/refund-account` | | `saved{channel, bank, account_hint, account_name, updated_at}` หรือ `null` · เลขแสดงแค่ท้าย | |
| `DELETE /account/refund-account` | | `ok` | |
| `GET /account/delete-check` | `?with_shop=1` | `ok` ลบได้ไหม · `block{error, code}` ติดอะไร · `shop{role, name, tokens, staff, payback}` | |
| `DELETE /account` | `?with_shop=1` | `ok` | 409 + `code` ดู [ลบบัญชี](#ลบบัญชี--delete-account) |

## แจ้งเตือนและวิดเจ็ต
| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /notifications` | `?lang=en` | `notifications[]{id, kind, title, body, url, shop_id, read, created_at}` · `shop_id` ไว้ขึ้นรูปร้าน ไม่เกี่ยวกับร้าน = null · `days` เก็บกี่วัน · `url` คือหน้าที่จะเปิดเมื่อแตะ | |
| `POST /notifications/read` | `ids[]` หรือ `category` · ไม่ส่งอะไร = อ่านทั้งหมด | `ok` | 400 |
| `POST /push/apns` | `token` `environment` `sandbox` หรือ `production` | `ok` | 400 |
| `DELETE /push/apns/:token` | | `ok` เรียกตอนออกจากระบบ | |
| `POST /push/fcm` | `token` | `ok` | 400 |
| `DELETE /push/fcm/:token` | | `ok` | |
| `POST /orders/:id/live` | `token` ของการ์ดสดบน iPhone · `environment` | `push` เซิร์ฟเวอร์ส่งสดได้ไหม | 400 |
| `DELETE /live/:token` | | `ok` | |
| `POST /widget/token` | `site` `customer` หรือ `shop` | `token` สำหรับวิดเจ็ตเท่านั้น อ่านได้อย่างเดียว | 403 ใช้ได้เฉพาะแอป |
| `GET /widget` | หัว `X-Widget-Token` | ลูกค้า: `at` `order{id, code, shop, method, live}` หรือ `null` · `more` · `again` · `favs[]{id, name, queue}` — ร้าน: `kind` `none` / `jobs` (งานส่ง `out` `total` `jobs[]`) / `board` (`shop` `state` `wait` `cooking` `ready`) | 401 `invalid_token` ขอใหม่ |

## ร้านและสมัครร้าน
คำสั่งที่ขึ้นต้นด้วย `/shop` ใช้กับร้านของบัญชีที่ล็อกอิน (เจ้าของหรือพนักงาน) · ใครใช้คำสั่งไหนได้ดูช่อง "ใครใช้ได้" ใน [API-LIST.md](API-LIST.md) · ไม่มีสิทธิ์ = 403 · บัญชีที่ไม่มีร้าน = 404 "ยังไม่มีร้าน"

| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /shop` | | `shop` (ข้างล่าง) หรือ `null` · `role` `owner` `front` `delivery` `help` · `on_duty` พนักงานส่งเปิดรับงานไหม | |
| `POST /shop` | `name` `promptpay_id` `promptpay_name` · `description?` `phone?` `lat?` `lng?` `ref_code?` | `id` ร้านใหม่ รออนุมัติ | 400 · 403 + `needs: "shop_terms"` · 409 มีร้านแล้ว |
| `POST /shop/code-check` | `ref_code` | `kind` `free` หรือ `invite` · `title` `months` `tokens` | 400 ไม่พบโค้ด |
| `GET /shop/signup-offer` | | `free_months` | |
| `GET /shop/signup-code` | | `code` ที่ใส่ไว้ตอนสมัคร หรือ `null` | 404 อนุมัติแล้ว |
| `PUT /shop/signup-code` | `ref_code` | `code{kind, code, title, months, tokens}` | 400 · 409 อนุมัติแล้ว |
| `PATCH /shop` | เฉพาะช่องที่เปลี่ยน (ข้างล่าง) | `shop` | 400 · 409 เปิดร้านไม่ได้ตอนนี้ |
| `POST /shop/image` | multipart `file` `thumb?` | `image_url` รูปปก | 400 |
| `GET /shop/front` | | `listed` ลูกค้าเห็นร้านในรายการไหม · `rating` `rating_count` · `top[]{id, name, price, image_url, sold}` 3 เมนูในการ์ดหน้าแรก (ขายได้ใน 30 วัน) · `recommended[]{id, name, price, image_url, reviews}` เมนูแนะนำ `reviews` 0 = ยังไม่มีรีวิว ใช้เมนูขายดี · `menus` · `no_photo[]{id, name, first}` เมนูที่ไม่มีรูป `first` = ลูกค้าเห็นก่อน · `has{cover, about, pin, hours}` | |
| `GET /shop/setup` | | `steps{cover, menu, photos, hours, groups}` ทำอะไรไปแล้ว · `menus` `photos` `auto[]` | |
| `POST /shop/busy` | `action` `extra` + `minutes` 10 20 · `pause_delivery` + `minutes` 15 30 · `clear` | `shop` | 400 · 409 ร้านไม่ได้เปิดส่ง |
| `POST /shop/payshop-qr` | multipart `file` | `ok` | 400 |
| `GET /shop/payshop-qr` | | รูป QR ของร้าน | 404 |
| `GET /shop/slip-bank` | | `available` `on` `used` `cap` เช็กเงินเข้ากับธนาคาร | |
| `POST /shop/slip-bank` | `on` | เหมือนบน | 409 ยังเปิดไม่ได้ |
| `GET /shop/payout-history` | | `changes[]{id, kind, by_name, device, old_name, old_tail, new_name, new_tail, created_at}` เปลี่ยนบัญชีรับเงินเมื่อไร เห็นแค่เลขท้าย | |

ช่องหลักใน `shop`: `id` `name` `status` (`pending` `changes_requested` `approved` …) `admin_note` · เปิดไหม `open_state` (`open` `paused` `closed`) `is_open` `opens_at` `closed_until` `hours` `closures[]` `hold` · `accept_pickup` `accept_delivery` `accept_dinein` · คิว `prep_minutes` `queue_minutes` `queue_auto` `slot_capacity` `busy_extra_min` `busy_until` `delivery_pause_until` · `delivery_config` · `payshop_*` · `food_groups[]` · ช่องเรื่องเงิน (`promptpay_*` `token_balance` `fee_overdue`) ส่งให้เจ้าของเท่านั้น พนักงานไม่ได้ช่องเหล่านี้เลย

`PATCH /shop` รับ: `pay_ways[]` (`qr` `number` `bank` อย่างน้อย 1) · `bank_code` `bank_account` `bank_holder` (เจ้าของเท่านั้น) · `name` `description` `phone` `lat` `lng` `cuisine` `food_groups` (ไม่เกิน 3 หรือ `null`) · `open_state` `open` `paused` `closed` · `hours{auto, days}` · `closures[]{from, to, note?, at?, only?, ahead?}` · `accept_pickup` `accept_delivery` `accept_dinein` · `prep_minutes` 1–120 · `queue_minutes` 1–30 · `queue_auto` · `slot_capacity` 0–50 · `delivery_config{min_order, fee_tiers[]{up_to_km, fee}, rules[]{type, min_subtotal, discount?}}` · `payshop_enabled` `payshop_pickup` `payshop_dinein` · `promptpay_id` `promptpay_name`

## ออเดอร์ของร้าน
| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /shop/orders` | | `orders[]` ออเดอร์บนบอร์ด · `walkins[]` คิวหน้าร้าน · `chats[]` ออเดอร์ที่มีแต่แชท ห้ามขึ้นบอร์ด · `asks[]` ลูกค้าถามก่อนสั่ง · `stats{today, sales_today, month_completed, refunds_pending, platform}` (เงินเห็นเฉพาะเจ้าของ) | |
| `GET /shop/orders/done` | | `since` `orders[]` `walkins[]` ที่จบแล้ววันนี้ | |
| `GET /shop/badges` | | `new_orders` `chat_unread` `ask_unread` `support_unread` `alerts_unread` `refunds_pending` ตัวเลขบนแท็บ | |
| `GET /shop/live/ws` | WebSocket | สัญญาณว่าออเดอร์ของร้านเปลี่ยน | |
| `POST /shop/orders/:id/confirm-payment` | `undo?: true` แอปมีปุ่มย้อนกลับ | `ok` `status` เงินเข้าแล้ว รับออเดอร์ → `preparing` · ส่ง `undo` = ได้ `undo{id, from, to, left_ms}` ลูกค้ายังไม่รู้จนครบ 10 วินาที (`null` = แจ้งไปแล้ว) | 409 ไม่ได้รอตรวจสลิป หรือมีคนกดไปแล้ว |
| `POST /shop/orders/:id/recheck-slip` | | `found` ธนาคารตอบว่าเจอไหม | 409 ตรวจไม่ได้ตอนนี้ |
| `POST /shop/orders/:id/advance` | `undo?: true` · `from?` สถานะบนจอ (กันอีกเครื่องกดไปก่อนแล้วข้ามขั้น) | `status` ขั้นถัดไปตามวิธีรับ · `undo` เหมือนข้างบน (พร้อมรับ ออกไปส่ง เสิร์ฟ) | 409 ไปต่อไม่ได้ หรือ `from` ไม่ตรง |
| `POST /shop/orders/:id/undo` | `id` จาก `undo.id` | `status` สถานะเดิม | 409 `too_late` แจ้งลูกค้าไปแล้ว |
| `POST /shop/orders/:id/reject` | `reason?` ลูกค้าเห็น · `not_paid?` ไม่พบเงินเข้า | `ok` | 409 · `not_paid` หลังทีมงานตรวจแล้วว่าเงินเข้า |
| `POST /shop/orders/:id/not-paid` | `note?` | `ok` แจ้งทีมงานภายหลังว่าเงินไม่เข้า | 409 ยังไม่ยืนยัน เกิน 7 วัน หรือทีมงานปิดเรื่องของออเดอร์นี้แล้ว |
| `POST /shop/orders/:id/assign` | `courier_id` หรือ `null` ให้หน้าร้านส่งเอง | `ok` | 409 มอบไม่ได้ หรือคนส่งปิดรับงาน |
| `POST /shop/orders/:id/report-customer` | `reason` | `id` | 400 |
| `POST /shop/orders/:id/block-customer` | | `ok` | |
| `GET /shop/blocked` | | `customers[]{id, name, created_at}` | |
| `DELETE /shop/blocked/:id` | | `ok` | |
| `POST /shop/walkins` | `items[]{id, qty}` · `dine_in?` `note?` | `walkin{id, queue_no, status, dine_in, items[], note, total, created_at, ready_at, updated_at}` | 400 |
| `POST /shop/walkins/:id/advance` | | `status` | 409 |
| `POST /shop/walkins/:id/cancel` | | `ok` | 409 |
| `GET /shop/asks/:id` | | `messages[]` `customer_name` `blocked` `keep_days` `peer_seen_at` `now` | |
| `POST /shop/asks/:id/messages` | `body` ไม่เกิน 500 ตัว · `reply_to?` รหัสข้อความที่ตอบ | `id` `created_at` | 403 `blocked` |
| `DELETE /shop/asks/:id/messages/:mid` | | `ok` ยกเลิกข้อความของฝั่งร้านภายใน 15 นาที | 403 · 404 · 409 `too_late` |
| `GET /shop/asks/:id/ws` | WebSocket | | |
| `DELETE /shop/asks/:id` | | `ok` ลบฝั่งร้าน | |
| `POST /shop/asks/:id/block` | | `ok` | 403 เจ้าของเท่านั้น |
| `POST /shop/asks/:id/report` | `reason` | `ok` | 400 |
| `GET /shop/chat-settings` | | `quick[]` ข้อความด่วน · `auto_reply` · `defaults[]` · `max` | |
| `PUT /shop/chat-settings` | `quick[]` `auto_reply` (ว่าง = ปิด) | `quick[]` `auto_reply` | 400 |

`orders[]` ฝั่งร้านมีช่องของ `order` ปกติ เพิ่ม: `customer_name` `customer_flagged` ทีมงานตั้งธงไว้ · `courier_id` `courier_name` · `items[]{menu_item_id, name, qty, price, options_text, note}` (`price` เฉพาะเจ้าของ) · `chat_unread` `chat_last` `chat_hidden` · `not_paid_report` (`null` ยังไม่เคยแจ้ง · `open` รอทีมงานตรวจ · `closed` ปิดเรื่องแล้ว: ซ่อนปุ่มแจ้งไม่ได้รับเงิน) · `extras_paid`

## งานส่ง
ใช้ได้เฉพาะพนักงานส่งของร้าน เห็นเฉพาะงานที่ร้านมอบให้

| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /shop/deliveries` | | `jobs[]{id, code, status, queue_no, items[], total, paid, customer_name, phone, delivery_lat, delivery_lng, delivery_note, distance_m, arrived_at, photo, chat_unread, chat_last, updated_at}` · `on_duty` · `shop{name, lat, lng}` · `phone` มีค่าเฉพาะตอนกำลังไปส่ง | 403 |
| `POST /shop/duty` | `on` | `on_duty` | 403 |
| `POST /shop/deliveries/:id/out` | `undo?: true` | `status: "delivering"` ออกจากร้าน · `undo` เหมือน `advance` | 409 สถานะเปลี่ยนแล้ว |
| `POST /shop/deliveries/:id/undo` | `id` จาก `undo.id` | `status` สถานะเดิม | 409 `too_late` |
| `POST /shop/deliveries/:id/here` | | `ok` ถึงจุดส่งแล้ว ลูกค้าได้แจ้งเตือน | 409 |
| `POST /shop/deliveries/:id/done` | JSON เปล่า หรือ multipart `file` | `status: "delivered"` · `photo` | 400 · 409 |
| `POST /shop/deliveries/:id/photo` | multipart `file` ส่งรูปตามหลัง | `photo` | 409 |

## เมนูและวัตถุดิบ
| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /shop/menu` | | `categories[]{id, name, sort}` · `items[]{id, category_id, name, description, price, available, sellable, stock_out[], options[], ingredients[], image_url, sort}` · `ingredients[]{id, name, available}` · `category_ideas[]` `cuisines[]` · `sellable` = ขายได้จริงตอนนี้ (เปิดอยู่และวัตถุดิบไม่หมด) | |
| `POST /shop/menu/items` | `name` `price` · `category_id?` `description?` `options?` `ingredient_names?` ไม่เกิน 8 · `available?` | `id` | 400 |
| `PATCH /shop/menu/items/:id` | เฉพาะช่องที่เปลี่ยน · `ingredients[]` รหัส หรือ `ingredient_names[]` · `deleted: true` = ลบ | `ok` | 400 |
| `POST /shop/menu/items/:id/image` | multipart `file` `thumb?` | `image_url` | 400 |
| `PATCH /shop/menu/bulk` | `ids[]` ไม่เกิน 300 · `available?` `price_add?` `category_id?` `deleted?` | `changed` | 400 ราคาจะติดลบ |
| `PUT /shop/menu/order` | `items[]` หรือ `categories[]` รหัสตามลำดับใหม่ | `ok` | 400 |
| `POST /shop/menu/reopen` | | `ok` เปิดของที่หมดทั้งหมด | |
| `POST /shop/menu/categories` | `name` ไม่เกิน 40 ตัว | `id` | 400 |
| `PATCH /shop/menu/categories/:id` | `name` หรือ `deleted: true` | `ok` | 400 |
| `POST /shop/ingredients` | `name` หรือ `names[]` · `item_ids?` ผูกกับเมนู · `set_item?` ตั้งวัตถุดิบทั้งชุดของเมนูเดียว | `id` `ids[]` `added` | 400 เกิน 60 รายการ |
| `PATCH /shop/ingredients/:id` | `available?` `name?` `deleted?` | `ok` | |
| `GET /shop/ingredient-names` | `?for=ชื่อเมนู` | `groups[]{title, names[]{name, also[]}}` · `suggest[]` น่าจะใช้ในเมนูนี้ | |

## โปรและโค้ด
เจ้าของร้านเท่านั้น

| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /shop/promotions` | | `promotions[]{id, kind, name, config, schedule, active, starts_at, ends_at}` · `month{orders, saving}` · `max` | |
| `POST /shop/promotions` | `kind` `name` `config` · `schedule?{days[], from, to}` `starts_at?` `ends_at?` `active?` | `id` | 400 · 409 ครบ 30 โปร |
| `PATCH /shop/promotions/:id` | `active` อย่างเดียว หรือส่งทั้งชุด (เปลี่ยน `kind` ไม่ได้) | `ok` | 400 |
| `POST /shop/promotions/:id/delete` | | `ok` | |
| `GET /shop/discount-codes` | | `codes[]{id, code, description, kind, value, min_order, max_discount, total_limit, per_user_limit, audience, show_public, active, expired, used, starts_at, ends_at}` · `month{uses, discount_total}` | |
| `POST /shop/discount-codes` | `code` อังกฤษหรือเลข 3–16 ตัว · `kind` `baht` `percent` · `value` · `min_order?` `max_discount?` `total_limit?` `per_user_limit?` `audience?` `all` `new` · `show_public?` `starts_at?` `ends_at?` | `id` | 400 · 409 ชื่อซ้ำ |
| `PATCH /shop/discount-codes/:id` | `active` อย่างเดียว หรือช่องที่เปลี่ยน (เปลี่ยน `code` ไม่ได้) | `ok` | 400 · 409 ถูกทีมงานระงับ |
| `GET /shop/discount-codes/:id/stats` | | `days[]{d, uses}` · `total{uses, discount, sales}` · `orders[]{code, total, discount, paid_at}` | |

`config` ตาม `kind`: `combo` `{items: [{id, qty}], price}` · `item` `{item_ids, mode, value, max}` · `spend` `{min, mode, value, max}` (`mode` มี `free_delivery` ด้วย) · `bogo` `{item_id}` · `mode` = `baht` (สตางค์) หรือ `percent` (1–90)

## แชทกับแอดมิน
| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /shop/support` | `?peek=1` ดูแค่ข้อความล่าสุด ไม่นับว่าอ่าน | `messages[]{id, sender, kind, body, meta, mine, created_at}` · `case` เหมือน `/team-chat` · `grant{id, status, requested_at, expires_at}` แอดมินขอช่วยตั้งค่า · `edits[]` แอดมินแก้อะไรไป · `help[]` — แบบ `peek`: `unread` `last` | |
| `POST /shop/support/messages` | `body` · หรือ `kind` `order` + `order_id` / `problem` + `note` `topic?` / `setup` + `note` / `callback` + `phone` `when?` `note?` · `reply_to?` รหัสข้อความที่ตอบ | `id` `created_at` | 400 |
| `POST /shop/support/photo` | multipart `file` · `?topic=` | `id` | 400 |
| `GET /shop/support/photos/:mid` | | รูป | 404 |
| `GET /shop/support/ws` | WebSocket | | |
| `POST /shop/support/cases/:no/rate` | `stars` 1–5 · `note?` | `ok` | 400 |
| `DELETE /shop/support/chat` | | `ok` ลบฝั่งร้าน | 409 เคสยังไม่ปิด |
| `POST /shop/support/grants/:id/accept` | | `grant` อนุญาตให้แอดมินช่วยตั้งค่าร้าน (หมดเวลาเอง) | 404 ตอบไปแล้ว |
| `POST /shop/support/grants/:id/decline` | | `grant: null` | 404 |
| `POST /shop/support/grants/revoke` | | `ok` เลิกอนุญาตทันที | 404 |

## พนักงาน
| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /shop/staff` | | `owner{name}` · `staff[]{id, user_id, name, email, role, on_duty, active_jobs, created_at}` · `invites[]{code, role, created_at, expires_at}` · `invite_hours` | 403 |
| `POST /shop/staff/invites` | `role` `front` หน้าร้าน `delivery` คนส่ง | `code` 6 ตัว · `role` `expires_at` | 400 |
| `POST /shop/staff/invites/:code/revoke` | | `ok` | |
| `PATCH /shop/staff/:id` | `role` | `ok` | 400 |
| `POST /shop/staff/:id/remove` | | `ok` | |
| `GET /shop/staff/couriers` | | `couriers[]{id, name, on_duty, active_jobs}` ใช้เลือกคนส่ง | |
| `POST /staff/preview` | `code` | `shop{name, image_url}` `role` `expires_at` ดูก่อนเข้าร่วม | 404 รหัสไม่ถูก ใช้แล้ว หรือหมดอายุ |
| `POST /staff/join` | `code` | `role` | 403 + `needs: "shop_terms"` · 404 · 409 มีร้านอยู่แล้ว |
| `POST /staff/leave` | | `ok` | |

## รายงาน รีวิว และการเงิน
| คำสั่ง | ส่ง | ได้ | ผิดพลาด |
|---|---|---|---|
| `GET /shop/inbox` | `?lang=en` | `todo[]{kind, title, action, url}` เรื่องที่ต้องทำ · `notes[]{id, kind, category, title, body, url, thread, read, created_at}` · `categories[]` `prefs` `days` | 403 |
| `PUT /shop/inbox/prefs` | เฉพาะหมวดที่เปลี่ยน `money` `chat` `problem` `promote` `shop` (`order` ปิดไม่ได้) | `prefs` | 403 |
| `GET /shop/report` | | `today` `days[]{d, orders, revenue}` `month` `months[]` `methods[]` `top_items[]` `top_today[]` `hours_today[]` `rejected_today` `rejected_this_month` | |
| `GET /shop/reviews` | | `rating` `rating_count` `can_reply` · `summary{stars[5] (ช่องแรก = 1 ดาว), tags{รหัสป้าย: จำนวน}}` · `reviews[]{order_id, code, name, rating, body, tags[], menu, menu_more, reply, team_reply, created_at}` | |
| `POST /shop/reviews/:orderId/reply` | `reply` ไม่เกิน 300 ตัว | `ok` | 400 · 409 ปิดการตอบชั่วคราว |
| `GET /shop/refunds` | | `refunds[]{id, order_id, code, amount, reason, status, channel, bank, account_no, account_name, deadline_at, has_slip, updated_at}` · เลขบัญชีลูกค้ามีเฉพาะช่วงที่ร้านต้องโอน | |
| `POST /shop/refunds/:id/slip` | multipart `file` `qr?` `text?` | `ok` | 400 · 409 สลิปใช้ไม่ได้หรือยังไม่ถึงขั้น · `refund_short` |
| `GET /shop/problems` | | `problems[]{id, order_id, code, category, category_text, body, status, created_at, shop_replied_at, escalated_at, closed_at}` | |
| `GET /shop/payback` | | `today_amount` `due_amount` `next_round_at` · `orders[]` · `history[]{id, amount, order_count, cutoff_at, paid_at, slip_ref}` ส่วนลดที่แอปออกให้แล้วโอนคืนร้าน | |
| `GET /shop/referral` | | `code` `reward` `orders` · `invited[]` ร้านที่ชวนมา | 403 ยังไม่อนุมัติ |
| `GET /shop/tokens` | | `balance` `ledger[]{kind, delta, note, created_at}` · `platform` ค่าบริการเดือนนี้และประวัติ · `ads{search, banner, order_price}` · `fee_overdue` · `topup` เป็นของเว็บ แอปห้ามแสดงปุ่มหรือลิงก์เติม | 403 ยังไม่อนุมัติ |
| `PUT /shop/ads/search` | `active` `daily_budget` Token ต่อวัน | `ok` | 400 งบอยู่นอกช่วง |
| `POST /shop/ads/banner` | multipart `file` · `?daily_budget=` | `id` `review: "pending"` รอตรวจ | 400 · 409 Token ไม่พอ หรือมีแบนเนอร์อยู่แล้ว |
| `PUT /shop/ads/banner/budget` | `daily_budget` | `ok` | 400 |
| `POST /shop/ads/banner/stop` | | `ok` | 404 ไม่มีแบนเนอร์ |

## ตัวอย่างข้อมูล
ชื่อ รหัส เบอร์ และยอดทั้งหมดเป็นข้อมูลสมมติ · ตัดช่องที่ไม่จำเป็นออกเพื่อให้อ่านง่าย ทุกช่องอยู่ใน `tests/shapes/`

**ร้านในหน้าแรก** `GET /shops`
```json
{
  "shops": [
    {
      "id": "shop-demo-1",
      "name": "ครัวตัวอย่าง",
      "description": "ข้าวราดแกงและตามสั่ง",
      "image_url": "/api/img/images/demo/cover.webp",
      "is_open": true,
      "groups": ["ตามสั่ง"],
      "lat": 13.8, "lng": 100.5,
      "rating": 4.5, "rating_count": 12,
      "queue_count": 3, "queue_minutes": 3, "prep_minutes": 10,
      "methods": { "pickup": true, "delivery": true, "dinein": false },
      "delivery": { "min_order": 5000, "fee_tiers": [{ "up_to_km": 1.5, "fee": 1000 }], "rules": [{ "type": "free_over", "min_subtotal": 20000 }] },
      "sponsored": false
    }
  ]
}
```

**เมนูในหน้าร้าน** หนึ่งรายการใน `items[]` ของ `GET /shops/:id`
```json
{
  "id": "menu-demo-1", "category_id": "cat-demo-1", "name": "ข้าวกะเพรา", "description": "",
  "price": 4500, "available": 1, "image_url": null,
  "options": [
    { "id": "g1", "name": "เพิ่มไข่", "min": 0, "max": 1, "choices": [{ "id": "c1", "name": "ไข่ดาว", "price": 1000, "sold_out": false }] }
  ]
}
```

**คิดราคาและสั่ง** `POST /quote` และ `POST /orders` ส่งตะกร้าเดียวกัน
```json
{
  "shopId": "shop-demo-1",
  "method": "delivery",
  "items": [{ "id": "menu-demo-1", "qty": 2, "choices": ["g1:c1"], "note": "ไม่เผ็ด" }],
  "lat": 13.8, "lng": 100.5, "phone": "0800000000", "note": "หอตัวอย่าง · ชั้น 2",
  "discountCode": "DEMO10"
}
```
`POST /quote` ตอบ
```json
{
  "subtotal": 11000, "delivery_fee": 1000, "distance_m": 400, "free_delivery": false, "next_free_at": 20000,
  "discount": 1000, "discount_code": "DEMO10", "discount_error": null,
  "promo_discount": 0, "promos": [], "platform_discount": 0, "total": 11000
}
```
`POST /orders` ตอบ `{ "id": "order-demo-1", "code": "A12" }`

**ออเดอร์** `GET /orders/:id`
```json
{
  "order": {
    "id": "order-demo-1", "code": "A12", "status": "preparing", "method": "pickup", "pay_method": "promptpay",
    "subtotal": 11000, "delivery_fee": 0, "discount": 1000, "promo_discount": 0, "platform_discount": 0, "total": 10000,
    "pickup_code": "00", "queue_no": 5, "has_slip": true, "qr_active": false, "paid_at": 1800000300, "created_at": 1800000000
  },
  "items": [{ "id": "line-1", "menu_item_id": "menu-demo-1", "name": "ข้าวกะเพรา", "qty": 2, "price": 5500, "choices": ["g1:c1"], "options_text": "ไข่ดาว", "note": "ไม่เผ็ด" }],
  "shop": { "id": "shop-demo-1", "name": "ครัวตัวอย่าง", "phone": "0800000000", "lat": 13.8, "lng": 100.5, "promptpay_name": "ชื่อสมมติ" },
  "queue": { "no": 5, "ahead": 2, "calling": 3, "wait_min": 10, "slip_wait_min": null },
  "refund": null, "rounds": [], "extras_total": 0, "chat_unread": 1
}
```

**แชทของออเดอร์** `GET /orders/:id/messages`
```json
{
  "me": "customer", "open": true, "blocked": false, "muted": false, "peer_seen_at": 1800000400, "peer_typing": false,
  "messages": [
    { "id": "msg-1", "sender": "customer", "kind": "text", "body": "ขอช้อนด้วยครับ", "meta": null, "mine": true, "created_at": 1800000350 },
    { "id": "msg-2", "sender": "shop", "kind": "text", "body": "ได้ค่ะ", "meta": null, "mine": false, "created_at": 1800000390 }
  ],
  "extras": [], "deletes_at": null
}
```
ส่ง `POST /orders/:id/messages` ด้วย `{ "body": "ถึงหน้าร้านแล้วครับ" }` ได้ `{ "id": "msg-3", "created_at": 1800000500 }`

**ออเดอร์ฝั่งร้าน** `GET /shop/orders`
```json
{
  "orders": [
    {
      "id": "order-demo-1", "code": "A12", "status": "slip_review", "method": "pickup", "queue_no": 5, "total": 10000,
      "customer_name": "ลูกค้าสมมติ", "customer_flagged": false, "has_slip": true, "chat_unread": 0,
      "items": [{ "menu_item_id": "menu-demo-1", "name": "ข้าวกะเพรา", "qty": 2, "price": 5500, "options_text": "ไข่ดาว", "note": null }]
    }
  ],
  "walkins": [{ "id": "walkin-1", "queue_no": 6, "status": "preparing", "dine_in": false, "items": [{ "name": "ข้าวไข่เจียว", "qty": 1 }], "note": "", "total": 4000, "created_at": 1800000200, "updated_at": 1800000200 }],
  "chats": [], "asks": [],
  "stats": { "today": 8, "sales_today": 65000, "month_completed": 120, "refunds_pending": 0 }
}
```
