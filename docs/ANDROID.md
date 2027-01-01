# งาน Android (สำหรับคนที่รับช่วงต่อ)

ตั้งแต่ 24 ธ.ค. 2569 เจ้าของแบ่งงานแบบนี้

| ใคร | ทำอะไร | โฟลเดอร์ |
|---|---|---|
| ทีมเว็บ + iOS | เว็บทุกหน้า หลังบ้าน ฐานข้อมูล แอป iOS | `src/` `worker/` `shared/` `migrations/` `ios/` `ios-shop/` |
| คนทำ Android | แอป Android ทั้งสองตัว | `android-native/` (ลูกค้า) `android-shop-native/` (ร้านค้า) |

ฟีเจอร์ใหม่ออกบนเว็บกับ iOS ก่อน แล้ว Android ทำตาม

## เริ่มงานครั้งแรก
1. อ่าน [HANDOFF.md](HANDOFF.md) → [PRODUCT-RULES.md](PRODUCT-RULES.md) → [APP-API.md](APP-API.md) → README ของแอปที่จะทำ ([ลูกค้า](../android-native/README.md) · [ร้านค้า](../android-shop-native/README.md))
2. เปิดโฟลเดอร์ `android-native/` หรือ `android-shop-native/` ใน Android Studio (JDK 17) แล้วกด Run
3. ขอสิทธิ์เข้า repo และค่าที่เป็นความลับจากเจ้าของโปรเจกต์ตัวต่อตัว ห้ามส่งผ่าน GitHub หรือแชทของ AI

## หางานจากไหน
1. ตาราง "คิวงาน" ท้ายไฟล์นี้ เรียงจากบนลงล่าง
2. ช่อง Android ที่เป็น ❌ หรือ ⚠️ ใน [FEATURES.md](../FEATURES.md) (ลูกค้า) และ [FEATURES-SHOP.md](../FEATURES-SHOP.md) (ร้านค้า) หมายเหตุบอกว่าต้องดูไฟล์ไหน

ตารางฟีเจอร์คือคำตอบสุดท้ายว่าอะไรมีแล้ว ถ้าคิวงานไม่ตรงกับตาราง ให้เชื่อตารางแล้วแก้คิวงาน

## ทำแต่ละงาน
1. แตก branch จาก `main` ล่าสุด ชื่อ `android/ชื่องานสั้นๆ` · 1 PR = 1 เรื่อง
2. ใช้ iOS เป็นต้นแบบ ไฟล์ชื่อคู่กัน เช่น `ios-shop/.../Views/PhoneMenu.swift` กับ `android-shop-native/.../ui/screens/PhoneMenu.kt` · กฎและข้อความไทยต้องตรงกัน ส่วนท่าทางของระบบ (ปุ่มกลับ แผ่นล่าง) ทำแบบ Android
3. ใช้ชิ้นส่วนที่มีใน `ui/components/` ก่อนสร้างใหม่ · ทำทั้งมือถือ (`Phone*.kt`) และจอกว้าง (`Wide*.kt`)
4. เพิ่มการกดจริงใน `ci-phone.sh` / `ci-phone-flow.py` / `ci-tablet*` ของแอปนั้น
5. ก่อน push รัน `npm run check` · หลัง push รอ GitHub Actions ให้เขียว แล้วเปิดดูภาพหน้าจอใน artifact ด้วยตา
6. ใน PR เดียวกัน: เปลี่ยนช่อง Android เป็น ✅ ลบหมายเหตุที่หมดความหมาย และลบแถวออกจากคิวงาน
7. ขอเจ้าของอนุมัติก่อนรวมทุก PR (เช็ก "Workers Builds" แดงบน branch เป็นเรื่องปกติ ไม่ต้องสนใจ)

## ห้าม
- ห้ามแก้เว็บ หลังบ้าน ฐานข้อมูล หรือ iOS ใน PR ของ Android · ต้องการ API เพิ่ม ให้เปิด Issue บอกทีมเว็บ + iOS
- ห้ามเปลี่ยนกฎใน `PRODUCT-RULES.md` เอง
- แอปร้านค้าห้ามมีปุ่ม ข้อความ หรือลิงก์พาไปเติม Token · แอปร้านค้าใช้โหมดสว่างอย่างเดียว
- ห้ามเรียกแชทว่า "เข้ารหัส 2 ด้าน" ใช้ "เข้ารหัสก่อนจัดเก็บ"
- ห้าม commit `google-services.json` กุญแจ release หรือความลับอื่น (repo สาธารณะ)

## สิ่งที่ทีมเว็บ + iOS ต้องทำให้ Android
แอปที่ลงในเครื่องแล้วอัปเดตช้ากว่าเว็บ ดังนั้น
- เปลี่ยน API แบบเพิ่มอย่างเดียว: ห้ามลบ เปลี่ยนชื่อ หรือเปลี่ยนชนิดของช่องที่แอป Android ใช้ และห้ามบังคับช่องใหม่ที่แอปเดิมไม่ได้ส่ง · จำเป็นต้องทำให้แอปเดิมใช้ไม่ได้ ต้องถามเจ้าของก่อน
- ข้อความแชทชนิดใหม่ต้องมี `body` ที่อ่านรู้เรื่อง เพราะแอปที่ยังไม่รู้จักจะแสดง `body`
- งานที่เปลี่ยนสิ่งที่ผู้ใช้เห็น: ใส่ ❌ (ยังไม่มี) หรือ ⚠️ (มีแต่เป็นแบบเก่า) ในช่อง Android พร้อมหมายเหตุ และเพิ่มแถวในคิวงานใน PR เดียวกัน
- แก้ข้อมูลทดสอบ `scripts/db/seed-ci-*.sql` หรือ `scripts/ci-*` แล้วชุดทดสอบ Android พัง คนแก้ต้องทำให้กลับมาผ่าน
- ไม่แก้โค้ดในโฟลเดอร์ Android เว้นแต่เจ้าของสั่ง หรือแก้ชุดทดสอบตามข้อบน

## คิวงาน
รูปแบบ: ทำอะไร · ดูต้นแบบที่ไหน · API ที่ใช้

| งาน | แอป | ต้นแบบ iOS / เว็บ | API และข้อควรรู้ |
|---|---|---|---|
| **หน้าแรกแบบใหม่: แถวเมนูขายดีในการ์ดร้าน** | ลูกค้า | `HomeView.swift` (`ShopCard`) `FoundShops.swift` (`topRow`) `Components.swift` (`Route.menu`) | ช่องใหม่ `shops[].top_items[]{id, name, price, image_url}` ไม่เกิน 3 อย่าง ว่างได้ = ไม่มีแถว · แตะแล้วเข้าหน้าร้านและเปิดเมนูนั้นเลยถ้ายังสั่งได้ · คะแนนย้ายมาอยู่แถวเดียวกับคิว ไม่มีรีวิวขึ้น "ใหม่" · เอา "วันนี้กินอะไรดี?" ออก |
| **หน้าร้าน แผ่นรีวิว และรายละเอียดร้าน** | ลูกค้า | `PhoneShop.swift` `ShopInfo.swift` | #290 · `GET /shops/:id/reviews` ช่องใหม่ `summary` `recommended` `reviews[].menu` `menu_more` และ `?tag=` |
| **หน้าเลือกเมนูเต็มจอ** | ลูกค้า | `PhoneItemSheet` ใน `PhoneShop.swift` | #291 · ไม่มี API ใหม่ |
| **ตะกร้า และหน้าปักหมุด "สั่งจาก"** | ลูกค้า | `PhoneCart.swift` `PlacePin.swift` | ไม่มี API ใหม่ · ชื่อใกล้หมุดหาในเครื่องจาก `/places/names` (`namesNear` ใน `shared/spot-name.ts`) |
| **ออเดอร์ที่ผ่านมา แชท แจ้งเตือน และตั้งค่าแจ้งเตือน** | ลูกค้า | `PhoneLists.swift` `AccountPages2.swift` | #294 · `GET /orders` เพิ่ม `my_rating` · `GET /notifications` เพิ่ม `shop_id` |
| **หน้าจอระหว่างรอ เน็ตช้า และเน็ตหลุด** | ลูกค้า | `Splash.swift` `SlipWait` ใน `PhoneOrder.swift` | #295 · ไม่มี API ใหม่ |
| **รูปในแชท: แถวเดียว ดูเต็มจอ ส่งครั้งละ 10** | ลูกค้า + ร้านค้า | `Views/ChatPhotos.swift` (ไฟล์เดียวกันทั้งสองแอป) · ใช้ใน `ChatView.swift` `TeamChatView.swift` (ลูกค้า) `ChatViews.swift` (ร้าน) | กติกาใน CHAT-UI.md ข้อ 7 · โหลดรูปเล็กด้วย `?s=1` · ตอนส่งเพิ่มช่อง `thumb` `w` `h` (ไม่ส่งก็ยังใช้ได้) |
| **ตอบกลับ คัดลอก และยกเลิกข้อความ** | ลูกค้า + ร้านค้า | `Views/ChatMenu.swift` (ไฟล์เดียวกันทั้งสองแอป) · ใช้ในทุกห้อง: `ChatView.swift` `AskView.swift` `TeamChatView.swift` (ลูกค้า) `ChatViews.swift` `AskRoom.swift` `SupportPage.swift` (ร้าน) | กติกาใน CHAT-UI.md ข้อ 8 · ช่องใหม่ `reply` `unsend_until` ส่ง `reply_to` · ยกเลิกด้วย `DELETE …/messages/:mid` · ข้อความ `kind: "unsent"` ตอนนี้แสดง body ได้อยู่แล้ว |
| **สติกเกอร์ปิ่นโต และข้อความด่วนตามสถานะ** | ลูกค้า + ร้านค้า | `Views/Stickers.swift` · `QuickChips` ใน `ChatBits.swift` (ทั้งสองแอป) · เว็บ `Stickers.tsx` | กติกาใน CHAT-UI.md ข้อ 9–10 · รูป SVG ที่ `src/assets/stickers/` (ตัวหนังสือเป็นเส้นแล้ว ไม่ต้องใช้ฟอนต์) · ส่ง `kind: "sticker"` + `sticker` · ข้อความด่วนใช้ช่อง `quick_now` |
| **⚠️ ทำก่อน: หมายเหตุที่ร้านใส่จากแชท** | ร้านค้า + ลูกค้า | `Views/OrderNotes.swift` (ร้าน) · `NoteStrip` ใน `ChatCards.swift` · `noted` และ `shopNotes.line` ใน `Models.swift` | ครัวที่ใช้ Android ยังไม่เห็นหมายเหตุนี้บนการ์ดออเดอร์ · อย่างน้อยต้องอ่าน `shop_notes` แล้วต่อท้ายหมายเหตุเดิมทุกที่ก่อน · กติกาใน CHAT-UI.md ข้อ 11 · API `/orders/:id/notes` |
| **ย้อนกลับสถานะใน 10 วินาที** | ร้านค้า | `Views/UndoStep.swift` · เว็บ `src/features/shop/undo.ts` `components/UndoBar.tsx` | กติกาใน CHAT-UI.md ข้อ 13 · ส่ง `{undo: true, from: <สถานะบนจอ>}` กับ confirm-payment advance และ deliveries/:id/out แล้วได้ `undo{id, left_ms}` · ย้อนด้วย `POST …/undo {id}` · ไม่ส่ง = แจ้งทันทีเหมือนเดิม |
| **เก็บเงินเพิ่มด้วย QR ในแชท** | ลูกค้า + ร้านค้า | ลูกค้า `Views/ChargeCard.swift` · ร้าน `Views/ChargeViews.swift` ปุ่มใน `ChatPanel.swift` และแผ่น `OrderNotes.swift` | กติกาใน CHAT-UI.md ข้อ 12 · ข้อความ `kind: "charge"` คู่กับ `extras[]` ที่ `asked_by: "shop"` · ปุ่มขึ้นเมื่อ `can_charge` · `POST /orders/:id/charges` ที่เหลือใช้ API ส่วนเพิ่มเดิม · ตอนนี้แสดง body ได้อยู่แล้ว |
| **ใบเสร็จแบบใหม่** | ลูกค้า | `Views/ReceiptViews.swift` (`ReceiptPaper` `ReceiptView` `ReceiptsView`) · `ChatCards.swift` (`DoneCard` ช่อง `link`) · แบบ [design/receipt](design/receipt/README.md) | ยอดคิดจากหลังบ้าน แอปไม่ต้องบวกเอง: `GET /orders/:id` → `receipt` · `GET /orders/history` → `orders[].paid_total pay_at receipt_state` · `GET /orders/:id/messages` → `order.receipt` = มีลิงก์ "ดูใบเสร็จ" (docs/APP-API.md หัวข้อใบเสร็จ) · เปลี่ยนชื่อเมนู "ประวัติการจ่าย" เป็น "ใบเสร็จ" |
| **การ์ดในแชทแบบใหม่ และการ์ดออเดอร์อัปเดตเอง** | ลูกค้า + ร้านค้า | `Views/ChatCards.swift` ทั้งสองแอป · ลูกค้า `ChatView.swift` (`auto` `openOrder`) · ร้าน `ChatViews.swift` | หน้าตาและกติกาอยู่ใน CHAT-UI.md ข้อ 6 · ช่องใหม่ `order.placed_at items ahead reason refund` และ `events[].key` (docs/APP-API.md) · `placed_at` เป็น `null` = ใช้หัวห้องแบบเดิม |
| **แนบสลิปส่วนเพิ่มหลังออเดอร์จบ และยอดคืนรวมส่วนเพิ่ม** | ลูกค้า + ร้านค้า | ลูกค้า `ExtraCardBubble` ใน `ChatView.swift` `PayExtraSheet` ใน `ChatSheets.swift` · ร้าน `ShopOrder.refundDue` ใน `Models.swift` | `extras[].can_slip` = โชว์ปุ่ม "โอนไปแล้ว แนบสลิป" (ไม่มี QR) · ร้าน `orders[].extras_paid` บวกกับ `total` ตอนบอกยอดที่ต้องคืน |
| **ซ่อนปุ่มแจ้งไม่ได้รับเงินหลังแจ้งไปแล้ว** | ร้านค้า | `canReportUnpaid` `unpaidNote` ใน `Models.swift` · `DoneList` ใน `OrdersView.swift` · `PhoneClosed` ใน `PhoneOrders.swift` | ช่องใหม่ `orders[].not_paid_report` (`null` `open` `closed`) ไม่ว่าง = ขึ้นข้อความแทนปุ่ม · เซิร์ฟเวอร์กันกดซ้ำให้แล้ว แอปเดิมจะได้ข้อความแจ้ง · กดแล้วโหลด `/shop/orders/done` ใหม่ |
| **เติมชื่อสถานที่ในรายละเอียดจุดส่ง** | ลูกค้า | `PinPicker(onName:)` ใน `MapViews.swift` ใช้ที่ `PhoneCart.swift` และ `CheckoutView.swift` | เลือกผลค้นหาแล้วใส่ชื่อในช่องรายละเอียด ถ้าช่องว่างหรือยังเป็นชื่อที่ระบบเติมให้ · ไม่มี API ใหม่ |
| **ชื่อหอแยกช่อง และขึ้นชื่อตามหมุด** | ลูกค้า | `PlaceNamer` `NearNames` ใน `MapViews.swift` · `PhoneCart.swift` `CheckoutView.swift` | ช่อง "ชื่อหอ" กับ "ชั้น ห้อง" รวมเป็น `ชื่อหอ · ชั้น ห้อง` ตอนส่ง · หมุดนิ่งแล้วเรียก `POST /places/near` เติม `auto` ถ้าลูกค้าไม่ได้พิมพ์เอง · ส่ง `placeBy` (ไม่บังคับ) |
| **"สั่งจาก" เป็นชื่อสถานที่ และตั้งชื่อที่นี่** | ลูกค้า | `SpotNames` ใน `LocationProvider.swift` · `PlaceNameSheet.swift` | `GET /places/names` แล้วหาในเครื่อง ที่อยู่ที่บันทึก 100 ม. ก่อนหอ 80 ม. · แตะแล้วบันทึกด้วย `/account/addresses` |
| **ชื่อเรียกที่อยู่ที่เห็นคนเดียว** | ลูกค้า | `SavedAddress.placeName` ใน `AccountModels.swift` · `PlaceFields` ใน `PlaceNameSheet.swift` | แสดง `label` ให้ลูกค้า แต่ส่ง `place` ไปในหมายเหตุออเดอร์ (ไม่มี = `label`) · ตอนนี้แอป Android ยังส่ง `label` ร้านจึงเห็นชื่อเรียกถ้าสั่งจาก Android |
| **หน้าใส่โค้ดเปิดร้าน และการ์ดที่เปลี่ยนตามโค้ด** | ร้านค้า | iOS `EntryViews.swift` (`CodeStep` `SignupCard` `SignupCodeField` `GiftRow` `PendingCode`) · เว็บ `SignupCard.tsx` `SignupCode.tsx` | หน้าแยกก่อนขั้นที่ 1 ข้ามได้ ("ไม่มีโค้ด เริ่มกรอกเลย") · การ์ดตั้งต้นใช้ `GET /shop/signup-offer` → `{free_months}` · พิมพ์แล้วเรียก `POST /shop/code-check` → `{kind, months, tokens, title}` การ์ดเปลี่ยนเป็นเดือนฟรี Token หรือทั้งคู่ และใช้ `title` เป็นหัวการ์ดถ้ามี · เดือนฟรีไม่บวกกับช่วงฟรีปกติ · Token เข้าครั้งเดียวตอนอนุมัติ (หลังบ้านทำให้) · โชว์ของที่ได้ก่อนกดส่ง · ส่งด้วย `POST /shop {ref_code}` เดิม (ยาวได้ 12 ตัว) · หน้ารออนุมัติดูและใส่ทีหลังด้วย `GET/PUT /shop/signup-code` · ห้ามมีปุ่มหรือข้อความเติม Token |
| **อ่านตัวหนังสือบนสลิปในเครื่อง (ไม่ใช้ AI)** | ลูกค้า | `OrderView.swift` (`SlipReader.readText`) · เว็บ `src/lib/slip-ocr.ts` | ส่งช่อง `text` (ไม่เกิน 4,000 ตัว) ไปกับ `POST /orders/:id/slip` คู่กับ `file` และ `qr` · อ่านจากรูปต้นฉบับก่อนย่อ ทีละบรรทัดบนลงล่าง ป้ายซ้ายกับค่าขวาอยู่บรรทัดเดียวกัน · ต้องอ่านไทยได้ (ML Kit ยังไม่มีภาษาไทย ให้ใช้ Tesseract `tha`+`eng`) · อ่านไม่ได้ให้ส่งแค่รูป · ยังไม่ทำ = หลังบ้านใช้ AI อ่านให้เหมือนเดิม |
| หน้าเข้าสู่ระบบชุดใหม่ 4 ส่วน | ทั้งสอง | [design/login](design/login/README.md) เป็นต้นแบบ · เว็บและ iOS ทำแล้ว ดูได้ที่ `AuthKit.swift` `EmailAuthView.swift` `EntryViews.swift` · แบ่งงานใน [Issue ป้าย `android`](https://github.com/teenkaiju/kin-taew-nee/issues?q=is%3Aopen+label%3Aandroid) | API เดิม · ไม่มีปุ่ม Apple · ข้อความข้อตกลงใหม่ยังเป็นร่าง ใช้ของเดิมไปก่อน |
| จุดเล็กจากการตรวจ 25 ธ.ค. | ทั้งสอง | เว็บและ iOS แก้แล้ว: `initialOf` / `String.initial` · `PhoneCart.swift` · `AccountPages.swift` | ลูกค้า: ปุ่มตะกร้าขึ้น "ใส่เบอร์โทร" เมื่อปักหมุดแล้วแต่ขาดเบอร์ · ปี พ.ศ. ในประวัติ (`AcctCommon.kt` ขึ้น 2026) · ข้อความใต้หน้าที่อยู่ (ร้านเห็นเบอร์ของออเดอร์ที่ให้ส่ง) · "รอร้านรับ" ในประวัติการจ่าย · ร้านค้า: เวลาในแชทชิดขวา (`ChatViews.kt` ราวบรรทัด 229) · ชื่อร้านบนแท็บเล็ตถูกตัด · ทั้งสอง: ตัวอักษรแรกในวงกลมข้ามสระหน้า ("เจ" = จ) |
| ผลค้นหาเป็นรายการร้าน | ลูกค้า | `PhoneSearch.swift` `FoundShops.swift` · `SearchPage.tsx` `ShopCard.tsx` | `GET /search?q=` เพิ่มช่อง `results[]{shop_id,count,items[]}` (เรียงแล้ว) `similar[]{shop_id}` `suggest[]{text,kind,shop_id?,shops}` `query{text,fixed}` · ข้อมูลร้านเอาจาก `/shops` · `items` เดิมยังอยู่ · `q` ว่าง = หมวดที่มีร้านขายใน `suggest` |
| ปรับ UI ชุดแรก 25 ธ.ค. | ลูกค้า | `HomeView.swift` `PhoneShop.swift` (deals) `Theme.swift` (Labels) `Components.swift` (LoadError) `PhoneAccount.swift` | หมวดหน้าแรก 8 หมวด กรองจาก `groups[]` ใน `GET /shops` · โปรและโค้ดแถวเดียวเหนือช่องข้อมูลร้าน · คำสถานะชุดเดียว (รอจ่ายเงิน รอแนบสลิป รอร้านรับ กำลังทำ พร้อมรับ กำลังไปส่ง) · เน็ตหลุดมีปุ่มลองใหม่ · ตั้งค่าแจ้งเตือนอยู่หน้าเดียว |
| ปรับ UI ชุดแรก 25 ธ.ค. | ร้านค้า | `SetupViews.swift` `PhoneJobs.swift` `WideJobs.swift` `Format.swift` (waitText) | การ์ด "ตั้งร้านให้ครบ" จาก `GET /shop/setup` · เลือกหมวดด้วย `PATCH /shop {food_groups}` (null = ระบบจัดให้) · ปุ่มโทรของคนส่งเมื่อ `jobs[].phone` มีค่า · เวลารอเกินชั่วโมงเป็น "6 ชม. 35 นาที" |
| หน้าเมนูร้านแบบใหม่ | ร้านค้า | `MenuTools.swift` `PhoneMenu.swift` `WideMenu.swift` | ค้นหาเมื่อเกิน 10 เมนู · กรองหมดอยู่ · แก้หลายเมนูด้วย `PATCH /shop/menu/bulk` แล้วเลิกทำได้ 5 วินาที · จัดหมวด (เรียง ชื่อ ลบ) · ปิดทั้งหมวด · รายละเอียดใน APP-API |
| โปรและโค้ดแบบใหม่ | ร้านค้า | `PromoViews.swift` (DealsPage PromoKinds CodeDetail DealChecks) | สองแท็บในหน้าเดียว · สร้างโปร 3 ขั้น · เตือนลดเกินครึ่ง · ใช้อีกครั้ง/ทำสำเนา · ผลโค้ดจาก `GET /shop/discount-codes/:id/stats` |
| ลง Play Store | ทั้งสอง | ตัวจริงผ่านเกณฑ์ API 36 และ 16 KB แล้ว (#130) · เลขเวอร์ชัน กุญแจเซ็น และส่งสโตร์ใน #80 | เจ้าของต้องมีบัญชี Play Console และสร้างกุญแจอัปโหลดเอง · #74 (กุญแจเซ็น) ซ้ำกับ #80 เลือกอันเดียว |
| สแกน QR โต๊ะ | ลูกค้า | #72 (ทำแล้วแบบซ่อน รอแอดมินเปิด) | #72 แตะหลังบ้านและ iOS ด้วย และชนกับ `main` แล้ว · รอเจ้าของเลือกว่าจะเปิดใช้ไหม |
| แจ้งเตือนตอนปิดแอป | ทั้งสอง | แอปลูกค้าต่อสายไว้แล้วแต่ปิดอยู่ (README) · แอปร้านค้ายังไม่มี | เจ้าของต้องสร้างโปรเจกต์ Firebase ก่อน |
| แจ้งเตือนสดของออเดอร์ (Live Update) | ลูกค้า | [LIVE-NOTIFICATIONS.md](LIVE-NOTIFICATIONS.md) กติกา คำ และภาพ · `ios/LiveShared/OrderLive.swift` (LiveWords) | `GET /orders/:id` → `live{phase,ahead,pin,left,waited,until}` หรือ null · **ทำขั้นจ่ายเงินก่อนได้เลย ไม่ต้องรอ FCM** · ห้ามโชว์ที่อยู่ เบอร์ ยอดเงิน · ไม่บอกเวลาคาดการณ์ |
| วิดเจ็ตหน้าจอโฮม (ออเดอร์ตอนนี้ เขย่าปิ่นโต หน้าร้านตอนนี้) | ทั้งสอง | [WIDGETS.md](WIDGETS.md) กติกาและ API · `ios/LiveShared/WidgetViews.swift` `ios-shop/LiveShared/ShopWidget.swift` | `POST /widget/token` `GET /widget` · ทำด้วย Glance รีเฟรชทุก 15 นาทีขึ้นไป |
| ประวัติการเปลี่ยนบัญชีรับเงิน | ร้านค้า | `SettingsViews.swift` · `PayoutHistoryResponse` ใน `Models.swift` | กล่องยืนยันมีแล้ว เหลือหน้าประวัติจาก `GET /shop/payout-history` |
| เข้าด้วย Google ในแอปร้านค้า | ร้านค้า | โค้ดมีแล้ว | เจ้าของต้องสร้าง OAuth client ของ `com.kintaewnee.shop` + SHA-1 |
| วันหยุดร้านแบบปฏิทิน | ทั้งสอง | ร้าน: `HolidayViews.swift` · ลูกค้า: `ShopExtras.swift` PartClosureBox | ร้าน: `closures[]` เพิ่ม `at [นาทีเริ่ม,จบ]` `only [บริการ]` `ahead 3/7/14` · แอปใหม่ต้องส่ง `at` และ `only` เสมอ (ไม่มี = null) ถ้าไม่ส่งเซิร์ฟเวอร์เก็บค่าเดิมให้ · ลูกค้า: `shop.closure_part {from,to,note,at,only,now}` ใน `GET /shops/:id` |
| หน้า Token 3 การ์ด และหน้าโปรโมทร้าน | ร้านค้า | `TokenStaffViews.swift` TokensPage AdsPage | API เดิม · กติกาอยู่หลังปุ่ม "คิดเงินยังไง" และ ⓘ · ห้ามมีปุ่มหรือข้อความเติม Token |
| แจ้งเตือนแยกหมวด | ร้านค้า | `InboxViews.swift` | `GET /shop/inbox?lang=` → `todo[] notes[]{category,thread,…} categories[] prefs days` (ยุบแถวที่ `thread` เดียวกัน) · `PUT /shop/inbox/prefs {หมวด: true/false}` · `POST /notifications/read {category:"order"}` ตอนเปิดหน้าออเดอร์ · `GET /notifications` เดิมยังใช้ได้ |
| เปิดปิดการตรวจสลิปกับธนาคาร | ร้านค้า | `SettingsViews.swift` (SlipBankCard) | แอปโชว์ผลตรวจแล้ว เหลือสวิตช์ `GET /shop/slip-bank` → `{available,on,used,cap}` · `POST` `{on}` |
| ตั้งค่าร้านแยก 4 ส่วน | ร้านค้า | `SettingsViews.swift` (ShopSection) `PhoneMore.swift` (PhoneSetup) | API เดิม |

งานที่ทีมเดิมทำ Android ไว้ให้แล้วและกำลังทดสอบ **ไม่ต้องทำซ้ำ**: เพิ่มเมนูหน้าเดียว แผงเมนูแชทลูกค้า และตอบเมนูแทน (#128)
