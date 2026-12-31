# โครงสร้างโปรเจกต์

```
kin-taew-nee/
├─ src/                      แอปฝั่งหน้าเว็บ (React + Vite, build ด้วย preact/compat)
│  ├─ main.tsx               จุดเริ่มต้น + ตารางเส้นทาง (route)
│  ├─ app/                   ของระดับแอป: router, session (ผู้ใช้ที่ล็อกอิน)
│  ├─ components/            UI ใช้ร่วมทุกแอป (Loading, ErrorBox, BackBar …)
│  ├─ lib/                   โค้ดฝั่งเบราว์เซอร์ที่ไม่ใช่ UI: api, cart, location, image
│  ├─ features/
│  │  ├─ customer/           แอปลูกค้า (มือถือ)
│  │  │  ├─ pages/           1 ไฟล์ = 1 หน้าจอ ชื่อลงท้าย Page
│  │  │  └─ components/      ชิ้นส่วนที่ใช้เฉพาะแอปลูกค้า
│  │  ├─ shop/               แอปร้านค้า (ShopApp = layout + เมนูซ้าย)
│  │  └─ admin/              แอปเจ้าของเว็บ
│  └─ styles/                CSS แยกตามหน้าที่ (index.css รวมตามลำดับ)
├─ worker/                   API บน Cloudflare Workers (Hono) — ทุกอย่างอยู่ใต้ /api
│  ├─ index.ts               ประกอบ route + middleware (CSRF, โหลดผู้ใช้)
│  ├─ routes/                1 ไฟล์ต่อกลุ่มผู้ใช้: auth, customer, shop, admin
│  ├─ services/              ตรรกะที่แตะฐานข้อมูล/ที่เก็บไฟล์ (session, ออเดอร์, คืนเงิน …)
│  ├─ lib/                   ฟังก์ชันล้วน ไม่แตะ DB ทดสอบง่าย (QR พร้อมเพย์, QR สลิป, ค่าส่ง …)
│  └─ types.ts               ชนิดข้อมูลแถวใน DB + Env
├─ shared/                   โค้ดที่ใช้ทั้ง worker และหน้าเว็บ (ตัวเลือกเมนู, หมวดอาหาร, ระยะทาง)
├─ ios-shared/               โค้ด Swift ที่แอปลูกค้า (ios/) และแอปร้าน (ios-shop/) ใช้ร่วมกัน: เข้าสู่ระบบ ชิ้นส่วนห้องแชท คิวส่งแชท Keychain
├─ migrations/               schema ของ D1 (เพิ่มไฟล์ใหม่เท่านั้น ห้ามแก้ไฟล์เก่า)
├─ scripts/db/               SQL สำหรับข้อมูลตัวอย่าง
├─ tests/unit/               unit test ของ worker/lib และ shared
└─ docs/                     เอกสาร
```

## เว็บกลาง (`/web`)
- `worker/site/`: `index.ts` (เส้นทาง + header ความปลอดภัย) · `layout.ts` (โครงหน้า `esc()`) · `pages.ts` · `news.ts` · `notes.ts` (หมายเหตุ เลขเรียงเองตามที่ใช้ในหน้า)
- ไม่ใช้ JS ของแอป: `public/site/site.css` และ `site.js` เท่านั้น · CSP อนุญาตเฉพาะไฟล์ของเว็บเอง · ปิดสคริปต์แล้วยังอ่านได้ครบ
- ราคา ช่วงใช้ฟรี และวันผ่อนผันดึงจาก `PLATFORM_TIERS` และ `platform_settings` ห้ามพิมพ์ตัวเลขลงในหน้า
- โพสต์: ตาราง `site_posts` · ทุกข้อความผ่าน `esc()` ลิงก์ผ่าน `isPostUrl()` (`shared/site-posts.ts`)
- เปลี่ยนรูปใน `public/site/img/` ให้เปลี่ยนชื่อไฟล์ (แคช 7 วัน)
- ให้ Google อ่าน: `worker/site/seo.ts` (`/sitemap.xml` `/robots.txt` ไฟล์ยืนยันเจ้าของ) · ชื่อเว็บ `shared/site-name.ts` ใส่ใน `index.html` ตอน build เพราะ Google อ่านชื่อจาก `/` เท่านั้น · เว็บร้านค้าและแอดมินไม่ให้เก็บ (`public/_headers`)
- เว็บแอดมิน: เพิ่มหน้า = ใส่แท็บใน `src/features/admin/lib/sections.ts` + `page()` ใน `AdminApp.tsx` · งานรอตรวจชนิดใหม่ = เพิ่มใน `WAITING` ของ `worker/routes/admin-home.ts` (D1 รวม SELECT ด้วย UNION ได้ไม่เกิน 5 ชุด จึงใช้ `batch`) + `lib/tasks.ts` + `TaskBody` ใน `TodayPage.tsx`
- หน้าต่างช่วยตั้งค่าร้าน: `/admin/window/:id/…` เปิด `ShopApp` ตัวจริงใน iframe ของเว็บแอดมิน · `router.tsx` แปลงที่อยู่ให้โค้ดร้านเห็นเป็น `/shop/…` · `api.ts` แนบ `X-Help-Shop` · สิทธิ์จริงตรวจที่ `worker/services/help.ts` (เพิ่มสิ่งที่แก้ได้ต้องถามเจ้าของ) · `public/_headers` ให้เว็บเดียวกันครอบได้เฉพาะที่อยู่นี้

## กติกา

- **ทิศทาง import**: `features/*` → `components/`, `lib/`, `app/`, `@shared/` ได้ แต่ feature หนึ่งไม่ควร import ของอีก feature
  (ยกเว้นชนิดข้อมูล) · `worker/lib` และ `shared/` ห้าม import อะไรที่แตะ DB
- **path alias** (เฉพาะ `src/`): `@/…` = `src/…`, `@shared/…` = `shared/…`
  ฝั่ง `worker/` และ `tests/` ใช้ path แบบ relative เพราะ test รันด้วย Node ตรง ๆ
- **ชื่อไฟล์**: component/หน้าจอเป็น PascalCase (`ShopPage.tsx`), ไฟล์อื่นเป็น kebab-case (`delivery-fee.ts`)
- **เงิน**: เก็บและส่งเป็น **สตางค์** (integer) เสมอ แปลงเป็นบาทตอนแสดงผลด้วย `baht()`
- **ราคาจริงคิดที่เซิร์ฟเวอร์**: หน้าเว็บคำนวณไว้แสดงผลเท่านั้น `/api/quote` และ `/api/orders` คิดใหม่ทุกครั้ง
- **2 ภาษา (ไทย/อังกฤษ)**: เขียนข้อความ UI เป็นภาษาไทยครอบด้วย `t("…")` (`src/lib/i18n.ts`) แล้วเพิ่มคำแปลใน `src/locales/en.ts`
  ค่าแทรกใช้ `t("ออเดอร์ #{code}", { code })` · ตารางข้อความระดับโมดูลครอบด้วย `translated({...})` · ข้อความ error จากเซิร์ฟเวอร์ (ไทย) แปลผ่าน `ErrorBox`
  ข้อมูลที่ผู้ใช้พิมพ์ (ชื่อร้าน เมนู แชท) ไม่แปล · `npm run i18n:check` ฟ้องข้อความที่ยังไม่มีคำแปล
- ชื่อตัวแปร/ฟังก์ชันเป็นภาษาอังกฤษ, คอมเมนต์ใช้ภาษาไทยได้
- **รูปแบบโค้ด**: Prettier (`npm run format`) · ก่อน push ให้ผ่าน `npm run check`
- **ตัวเตือนโค้ด**: `npm run lint` (อยู่ใน `check`) จับการลืม `await` ตัวแปรที่ไม่ได้ใช้ และกฎของ hook · กฎอยู่ใน `tools/lint/` ติดตั้งแยกเพราะ typescript-eslint ยังไม่รองรับ TypeScript 7 · หลังบ้านลืม `await` = ไม่ผ่าน · หน้าเว็บเป็นคำเตือน จำนวนคำเตือนมีเพดาน แก้ได้เท่าไรให้ลดเพดานตาม

## เพิ่มฟีเจอร์ต้องแก้ตรงไหน (31 ธ.ค. 2569)

**แชทออเดอร์บนเว็บ** `ChatPanel.tsx` ประกอบส่วนต่าง ๆ เท่านั้น ของจริงอยู่ใน `src/components/chat/`

| อยากทำ | แก้ที่ |
|---|---|
| การ์ดหรือข้อความแบบใหม่ (เช่น สติกเกอร์) | `MessageBody.tsx` เพิ่ม 1 บรรทัดใน `CARDS` หรือ `PLAIN` ชื่อ = `kind` · แอปรุ่นเก่าเห็น `body` เป็นข้อความ |
| คำสั่งใหม่ของการ์ด (จ่าย ตอบ ยกเลิก) | เรียก `room.post("…", ข้อมูล)` จาก `useOrderRoom.ts` ได้สั่น ข้อผิดพลาด และโหลดใหม่ให้เอง |
| ปุ่มในแผง ＋ | ลูกค้า `CustomerMenu.tsx` เพิ่มใน `tiles` · ร้าน `ShopChatMenu.tsx` |
| ข้อความด่วน | `shared/chat-quick.ts` (เซิร์ฟเวอร์เลือกให้) |
| สติกเกอร์ | `src/components/Stickers.tsx` `shared/stickers.ts` |
| แถบพิมพ์ รูปที่จะส่ง | `Composer.tsx` |
| เวลา ชื่อคนพิมพ์ อ่านแล้ว จัดกลุ่ม ลำดับแถว | `ChatRows.tsx` |
| ข้อมูลใหม่จากเซิร์ฟเวอร์ | `types.ts` แล้วส่งออกจาก `useOrderRoom.ts` |

**หลังบ้าน**: `routes/` ตรวจสิทธิ์และแปลงคำขอเป็นคำตอบ · ขั้นตอนและคำสั่งฐานข้อมูลอยู่ใน `services/` · คำนวณหรือข้อความล้วนอยู่ใน `lib/` และมีเทสต์ · ตัวอย่างให้ทำตาม: แนบสลิป `routes/customer.ts` → `services/order-slip.ts` → `lib/order-slip-note.ts`

- เช็กร้านและสิทธิ์: ใส่ `withShop` · `withApproved` (เจ้าของร้านที่อนุมัติแล้ว) · `withOrder` (ออเดอร์ของร้านนี้) จาก `services/shop-access.ts` ไว้ก่อน handler แล้วใช้ `c.var.shop` / `c.var.order` ห้ามเขียนเช็กซ้ำเอง
- ออเดอร์: คิดราคาและบันทึก `order-create.ts` · เปลี่ยนสถานะ `order-moves.ts` · สลิป `order-slip.ts` `order-rest-slip.ts` · คืนเงิน `refunds.ts` `refund-slip.ts`

**เปลี่ยนสถานะออเดอร์ รายการเติม Token เรื่องคืนเงิน และเรื่องร้องเรียน**: ใส่สถานะเดิมใน `WHERE` ทุกครั้ง แล้วเช็ก `meta.changes` ก่อนแจ้งเตือนหรือทำอย่างอื่นต่อ · มีหลายคำสั่งใน `batch` ให้ใส่ `orderStillIn()` ในคำสั่งอื่นและวาง UPDATE สถานะไว้ท้ายสุด · ตัวอย่าง: `reject` ใน `routes/shop.ts` · เทสต์ `tests/unit/order-status-race.test.ts` และ `money-status-race.test.ts`

**ขนาด**: ฟังก์ชันเกิน 100 บรรทัด หรือไฟล์เกิน 500 บรรทัด ให้แยกก่อนเพิ่มของใหม่ · แยกและเพิ่มฟีเจอร์คนละ PR

## การไหลของข้อมูล (ย่อ)

ลูกค้าเลือกเมนู → ตะกร้าใน localStorage (`src/lib/cart.ts`, key ต่อรายการรวมตัวเลือก) →
`POST /api/quote` คิดราคา/ค่าส่ง → `POST /api/orders` สร้างออเดอร์ + QR พร้อมเพย์ → ลูกค้าแนบสลิป →
เซิร์ฟเวอร์อ่าน QR บนสลิป ตรวจ CRC และกันสลิปซ้ำ → ร้านยืนยันรับเงิน → ทำอาหาร → ส่ง/รับ → จบ

## Token, โฆษณา, ค่าบริการ

- **Token** (1 token = 1 บาท): ยอดอยู่ที่ `shops.token_balance` และทุกการเปลี่ยนแปลงมีแถวใน `token_ledger`
  เขียนพร้อมกันใน D1 batch เดียว · การหักใช้ `UPDATE … WHERE token_balance >= ?` แล้ว `INSERT … WHERE changes() = 1` จึงไม่ติดลบและไม่หักซ้ำ
- **เติม Token**: ร้านสร้าง QR พร้อมเพย์ไปบัญชีแพลตฟอร์ม (`platform_settings.topup_promptpay_id`) → แนบสลิป
  (ตรวจ QR บนสลิป + กันสลิปซ้ำ ร่วมกับสลิปออเดอร์) → แอดมินกด "เพิ่ม Token"
- **โฆษณาค้นหา**: คิดตามคลิก 1 ผู้ชม/ร้าน/วัน (`ad_clicks`) มีงบต่อวัน · **แบนเนอร์**: เหมา 7 วัน จำกัดช่อง (`ad_banners`)
- **ค่าบริการ (บิลเงินบาท)**: cron รายวัน 00:05 เวลาไทย (`wrangler.jsonc` → `scheduled()` ใน `worker/index.ts`)
  ออกบิลเดือนก่อน (`platform_fees`) · เดือน ≤ `shops.free_until` = ฟรี 0 บาท · จ่ายผ่าน `/shop/bill/:token` → `routes/bills.ts` (ไม่ต้องล็อกอิน) · เลยกำหนด = `shops.fee_overdue` ร้านปิดรับออเดอร์ (`isShopOpen`) และไม่ขึ้นหน้าแรก
  โค้ดแจกลูกค้า: `platform_codes` kind `admin` ไม่มีเจ้าของ (`services/customer-codes.ts`) ตรวจซ้ำหลังบันทึกออเดอร์กันเกินจำนวน
  โค้ดใช้ฟรีของร้านใหม่: `shop_codes` + `shops.signup_code` มีผลตอนอนุมัติ (`services/shop-codes.ts`)
- **ส่วนลดเติม Token**: `token_promos` `token_promo_shops` · สูตรอยู่ที่ `shared/token-promo.ts` (เว็บใช้โชว์ เซิร์ฟเวอร์คิดเองเสมอ) · `services/token-promos.ts` · ยอดที่ต้องโอนคือ `token_topups.pay` ไม่ใช่ `amount` · ใช้เกินสิทธิ์ = ไม่ผ่านอัตโนมัติ ให้แอดมินตรวจ
- **สถิติโฆษณาเป็นคน**: `ad_people` 1 แถวต่อโฆษณา/วัน/ผู้ชม (เห็น กด สั่ง ชั่วโมง ช่องทาง) · แยกจาก `ad_banner_stats` ที่ใช้คิดเงิน

## แชท, แจ้งเตือน, รีวิว, เวลาเปิด-ปิด (ระบบเสริม)

- **แชทชั่วคราว** (`order_messages`): ต่อออเดอร์ ส่งได้จนออเดอร์จบ · หน้าเว็บเช็กทุก 4 วิขณะเปิด · ลบโดย cron 24 ชม. หลังออเดอร์จบ (API ซ่อนทันทีเมื่อครบ 24 ชม.)
- **Web Push** (`push_subscriptions`, `notifications`): ส่งสัญญาณแบบไม่มีเนื้อหา (VAPID) → `public/sw.js` ดึงข้อความจาก `/api/push/inbox` ตามภาษาของเครื่อง
  ส่งเมื่อ: ลูกค้าแนบสลิป (→ร้าน), สถานะออเดอร์เปลี่ยน (→ลูกค้า), ข้อความแชทใหม่, รีวิวใหม่ (→ร้าน) · `worker/services/notify.ts`
- **รีวิว** (`reviews`): 1 ออเดอร์สำเร็จ = 1 รีวิว ภายใน 7 วัน · คะแนนรวมเก็บที่ `shops.rating_sum/rating_count` · ร้านตอบได้ 1 ครั้ง
- **เวลาเปิด-ปิด** (`shops.hours` JSON, `shared/hours.ts`): โหมดอัตโนมัติคำนวณ "เปิดอยู่" ตอนอ่าน (ไม่ต้องมี cron) · `closed_until` = ปิดร้านถึงเมื่อไร (ค่า `PAUSED_UNTIL` = ปิดชั่วคราว ต้องกดเปิดเอง) · API ส่ง `open_state` (open/paused/closed) กับ `opens_at`
- **แผนที่**: MapLibre + ข้อมูล OpenStreetMap จาก OpenFreeMap (ไม่ต้องมี key) โหลดเมื่อเปิดหน้าที่มีแผนที่ · ปุ่มนำทางเปิด Google Maps
- **หน้าตาแผนที่**: `public/map-style.json` (สีของแอป · เจ้าของเลือก 22 ธ.ค.) สร้างจาก `node scripts/map-style.mjs` · iOS และ Android มีสำเนาไฟล์เดียวกันในแอป (`tests/unit/map-style.test.ts` เช็กว่าเหมือนกัน) · ต้องแสดงเครดิต © OpenMapTiles © OpenStreetMap เสมอ
- **สถานที่ของเรา**: `campus-places.ts` (ค้น) `place-learn.ts` (รวมหมุดทุกคืน) · ข้อมูลตั้งต้น Overture Maps Foundation places รุ่น 2026-11-18.0 สัญญาอนุญาต CDLA-Permissive-2.0
- **ค้นหาสถานที่**: `worker/services/places.ts` ถาม Photon ของ komoot (ข้อมูล OpenStreetMap ฟรี ใช้พอประมาณ ไม่รับประกัน) ส่งแค่คำค้น ไม่ส่งบัญชี IP หรือตำแหน่ง ไม่บันทึกคำค้น · ถ้าใช้เยอะขึ้นให้ตั้ง Photon เองหรือย้ายไปบริการอื่น เปลี่ยนไฟล์เดียว
- **PWA**: `public/manifest.webmanifest`, `public/sw.js` (หน้าออฟไลน์ + push) · ติดตั้งลงหน้าจอโฮมได้
- **คนออนไลน์** (`services/presence.ts`): `presence` เก็บเวลาล่าสุดของคนที่ล็อกอิน เขียนไม่เกินทุก 4 นาที ออนไลน์ = 5 นาทีล่าสุด · `presence_hours` ใช้ทำกราฟรายชั่วโมง
- **กติการีวิว** (`services/review-rules.ts`): เก็บใน `platform_settings` คีย์ `review_*` · คำตอบของทีมงานอยู่ช่อง `team_reply` แยกจาก `reply` เพราะแอปรุ่นเก่าขึ้นชื่อ `reply` ว่าร้านตอบ
- **แอดมิน**: `routes/admin-insights.ts` (ตัวเลข เงิน โฆษณา) `admin-details.ts` (โค้ด บิล ร้าน) `admin-reviews.ts` · เลขเวอร์ชันเว็บแอดมินเทียบกับ `/version.json` ถ้าใหม่กว่าขึ้นหน้าต่างให้โหลดใหม่ (`components/Update.tsx` ข้อความใน `whats-new.json`)

## คิวรวม, นัดเวลารับ, ร้านโปรด

- **เลขคิว**: `queue_counters` (ร้าน × วันไทย) เพิ่มทีละ 1 ใน D1 batch เดียวกับที่เขียนเลขคิว (`worker/services/queue.ts` → `bumpQueue` + `QUEUE_LAST`)
  ออเดอร์ได้ `orders.queue_no` ตอนแนบสลิป · คิวหน้าร้านอยู่ `walkin_tickets` (ร้านออกเอง ไม่มีลูกค้า/เงินในระบบ)
- **เวลารอ / ช่วงนัด**: ฟังก์ชันล้วนใน `shared/queue.ts` (`waitMinutes`, `pickupSlots`) ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ มี unit test
- จำนวนคิวอยู่ใน `/api/shops` และ `/api/shops/:id` (แคช edge 15 วิ) · ช่วงนัดที่ว่าง `/api/shops/:id/slots` ไม่แคช · `/api/orders` ตรวจช่วงนัดซ้ำก่อนสร้างออเดอร์
- **ร้านโปรด** (`favorites`): `GET/PUT/DELETE /api/favorites[/:shopId]` แยกจาก API ร้านที่แคช เพราะเป็นข้อมูลต่อผู้ใช้

## ความปลอดภัยและการขยาย
ดู [SECURITY.md](SECURITY.md) (ใครเห็นข้อมูลอะไร, การเข้ารหัส, rate limit) และ [SCALING.md](SCALING.md) (แคช, คอขวด, แผนทำแอปมือถือ)

## API สำหรับแอปมือถือในอนาคต
ทุกอย่างอยู่ใต้ `/api` ใช้ JSON · เว็บใช้คุกกี้ · แอปมือถือ/ระบบอื่นใช้ `Authorization: Bearer <access_token>` (1 ชม.) + refresh token (90 วัน หมุนทุกครั้ง) จาก `/api/auth/app/*` — คู่มือเต็ม [APP-API.md](APP-API.md) · รายการคำสั่งทั้งหมดที่สร้างจากโค้ด [API-LIST.md](API-LIST.md)
- **กันแอปรุ่นเก่าพัง**: `scripts/api-list.mjs` (`npm run api:check` รายการตรงกับโค้ด คำสั่งที่แอปใช้ไม่หาย) และ `tests/unit/api-shape.test.ts` (ช่องในคำตอบเทียบกับที่จดไว้ใน `tests/shapes/`) · กติกาใน APP-API.md "แก้ API โดยไม่ให้แอปรุ่นเก่าพัง"
- โค้ด: `worker/routes/app-auth.ts`, `worker/services/app-tokens.ts` (ตาราง `app_grants` = เครื่องที่เข้าสู่ระบบ), `worker/services/google-id.ts` + `worker/lib/jwt.ts` (ตรวจ Google ID token)
- ที่อยู่เว็บ/API/คุกกี้ทั้งหมดมาจาก `shared/site-config.ts` → `shared/sites.ts` (พร้อมย้ายไปโดเมนของตัวเอง เช่น `api.<โดเมน>`) · CORS อนุญาตเฉพาะเว็บของเรา (`worker/services/security.ts`)

## ความเร็วตอนเปิดเว็บ (27 ธ.ค. 2569)
- สไตล์แยกตามเว็บ: `styles/index.css` (ลูกค้าและของที่ใช้ร่วม) · `shop.css` โหลดกับ ShopApp · `admin.css` โหลดกับ AdminApp · คลาสที่ใช้ทั้งสองฝั่งอยู่ใน `shared-bits.css`
- `public/recover.js` ยิงคำขอที่หน้านั้นต้องใช้แน่ ๆ (`/me` และข้อมูลหน้าแรกของเครื่องที่เคยล็อกอิน) ก่อนโค้ดหลักโหลดเสร็จ `src/lib/api.ts` หยิบไปใช้ครั้งเดียวภายใน 15 วินาที
- ชื่อไฟล์ของเว็บร้านและแอดมินอยู่ใน `<meta name="ktn-shop|ktn-admin">` (ใส่ตอน build) ให้โหลดพร้อมโค้ดหลัก
- ลองแล้วไม่ใช้: navigation preload ของ service worker (วัดแล้วช้าลงราว 0.1 วินาที)
