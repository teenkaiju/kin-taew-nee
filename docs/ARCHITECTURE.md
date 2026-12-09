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
├─ migrations/               schema ของ D1 (เพิ่มไฟล์ใหม่เท่านั้น ห้ามแก้ไฟล์เก่า)
├─ scripts/db/               SQL สำหรับข้อมูลตัวอย่าง
├─ tests/unit/               unit test ของ worker/lib และ shared
└─ docs/                     เอกสาร
```

## กติกา

- **ทิศทาง import**: `features/*` → `components/`, `lib/`, `app/`, `@shared/` ได้ แต่ feature หนึ่งไม่ควร import ของอีก feature
  (ยกเว้นชนิดข้อมูล) · `worker/lib` และ `shared/` ห้าม import อะไรที่แตะ DB
- **path alias** (เฉพาะ `src/`): `@/…` = `src/…`, `@shared/…` = `shared/…`
  ฝั่ง `worker/` และ `tests/` ใช้ path แบบ relative เพราะ test รันด้วย Node ตรง ๆ
- **ชื่อไฟล์**: component/หน้าจอเป็น PascalCase (`ShopPage.tsx`), ไฟล์อื่นเป็น kebab-case (`delivery-fee.ts`)
- **เงิน**: เก็บและส่งเป็น **สตางค์** (integer) เสมอ แปลงเป็นบาทตอนแสดงผลด้วย `baht()`
- **ราคาจริงคิดที่เซิร์ฟเวอร์**: หน้าเว็บคำนวณไว้แสดงผลเท่านั้น `/api/quote` และ `/api/orders` คิดใหม่ทุกครั้ง
- **ข้อความ UI เป็นภาษาไทย**, ชื่อตัวแปร/ฟังก์ชันเป็นภาษาอังกฤษ, คอมเมนต์ใช้ภาษาไทยได้
- **รูปแบบโค้ด**: Prettier (`npm run format`) · ก่อน push ให้ผ่าน `npm run check`

## การไหลของข้อมูล (ย่อ)

ลูกค้าเลือกเมนู → ตะกร้าใน localStorage (`src/lib/cart.ts`, key ต่อรายการรวมตัวเลือก) →
`POST /api/quote` คิดราคา/ค่าส่ง → `POST /api/orders` สร้างออเดอร์ + QR พร้อมเพย์ → ลูกค้าแนบสลิป →
เซิร์ฟเวอร์อ่าน QR บนสลิป ตรวจ CRC และกันสลิปซ้ำ → ร้านยืนยันรับเงิน → ทำอาหาร → ส่ง/รับ → จบ
