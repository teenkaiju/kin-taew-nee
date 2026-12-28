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
| **เติมชื่อสถานที่ในรายละเอียดจุดส่ง** | ลูกค้า | `PinPicker(onName:)` ใน `MapViews.swift` ใช้ที่ `PhoneCart.swift` และ `CheckoutView.swift` | เลือกผลค้นหาแล้วใส่ชื่อในช่องรายละเอียด ถ้าช่องว่างหรือยังเป็นชื่อที่ระบบเติมให้ · ไม่มี API ใหม่ |
| **ชื่อหอแยกช่อง และขึ้นชื่อตามหมุด** | ลูกค้า | `PlaceNamer` `NearNames` ใน `MapViews.swift` · `PhoneCart.swift` `CheckoutView.swift` | ช่อง "ชื่อหอ" กับ "ชั้น ห้อง" รวมเป็น `ชื่อหอ · ชั้น ห้อง` ตอนส่ง · หมุดนิ่งแล้วเรียก `POST /places/near` เติม `auto` ถ้าลูกค้าไม่ได้พิมพ์เอง · ส่ง `placeBy` (ไม่บังคับ) |
| **"สั่งจาก" เป็นชื่อสถานที่ และตั้งชื่อที่นี่** | ลูกค้า | `SpotNames` ใน `LocationProvider.swift` · `PlaceNameSheet.swift` | `GET /places/names` แล้วหาในเครื่อง ที่อยู่ที่บันทึก 100 ม. ก่อนหอ 80 ม. · แตะแล้วบันทึกด้วย `/account/addresses` |
| **ชื่อเรียกที่อยู่ที่เห็นคนเดียว** | ลูกค้า | `SavedAddress.placeName` ใน `AccountModels.swift` · `PlaceFields` ใน `PlaceNameSheet.swift` | แสดง `label` ให้ลูกค้า แต่ส่ง `place` ไปในหมายเหตุออเดอร์ (ไม่มี = `label`) · ตอนนี้แอป Android ยังส่ง `label` ร้านจึงเห็นชื่อเรียกถ้าสั่งจาก Android |
| **ห้องทีมงานและห้องถามร้านขึ้นทันที** | ทั้งสอง | `ChatSocket.swift` (`.liveRoom`) ใน iOS ทั้งสองแอป | WebSocket แบบเดียวกับห้องออเดอร์ · รายชื่อสายใน docs/CHAT-REALTIME.md · ตอนนี้ยังดึงเป็นรอบ ใช้ได้ปกติ · `kind: "unsent"` แสดงตัวจาง |
| **หน้าต่างชวนอัปเดต (กดปิดได้)** | ทั้งสอง | `UpdateOfferView` ใน iOS ทั้งสองแอป | `GET /app/version` หรือ `/app/version/shop` เพิ่ม `latest_version` `notes` · ขึ้นครั้งเดียวต่อเวอร์ชัน · ต่ำกว่า `min_version` ยังเป็นหน้าบังคับเดิม |
| **คำตอบรีวิวจากทีมงาน** | ทั้งสอง | แถวรีวิวใน iOS | รีวิวมี `team_reply` แสดงหัวข้อ "ทีมงานกินแถวนี้ตอบ" · ร้านค้า: `can_reply: false` ให้ซ่อนปุ่มตอบ |
| **รูปจากทีมงานในแชท** | ลูกค้า | `TeamChatView.swift` | `GET /team-chat/photos/:id` · แอปรุ่นเก่าเห็นข้อความบอกให้เปิดบนเว็บ |
| **นับคนเห็นการ์ดโฆษณา** | ลูกค้า | `Ads.seeAdCard` | `POST /ads/card-views { shops }` ครั้งเดียวต่อการเปิดหน้าแรก |
| **หน้าใส่โค้ดเปิดร้าน และการ์ดที่เปลี่ยนตามโค้ด** | ร้านค้า | iOS `EntryViews.swift` (`CodeStep` `SignupCard` `SignupCodeField` `GiftRow` `PendingCode`) · เว็บ `SignupCard.tsx` `SignupCode.tsx` | หน้าแยกก่อนขั้นที่ 1 ข้ามได้ ("ไม่มีโค้ด เริ่มกรอกเลย") · การ์ดตั้งต้นใช้ `GET /shop/signup-offer` → `{free_months}` · พิมพ์แล้วเรียก `POST /shop/code-check` → `{kind, months, tokens, title}` การ์ดเปลี่ยนเป็นเดือนฟรี Token หรือทั้งคู่ และใช้ `title` เป็นหัวการ์ดถ้ามี · เดือนฟรีไม่บวกกับช่วงฟรีปกติ · Token เข้าครั้งเดียวตอนอนุมัติ (หลังบ้านทำให้) · โชว์ของที่ได้ก่อนกดส่ง · ส่งด้วย `POST /shop {ref_code}` เดิม (ยาวได้ 12 ตัว) · หน้ารออนุมัติดูและใส่ทีหลังด้วย `GET/PUT /shop/signup-code` · ห้ามมีปุ่มหรือข้อความเติม Token |
| **ค่าบริการเป็นบิลเงินบาท (ไม่หักจาก Token)** | ร้านค้า | `TokenStaffViews.swift` (billLine, feeLine, FeeSheet) | `GET /shop/tokens` → `platform` เพิ่ม `unit:"baht"` `free` `free_until` และ `history[]` เพิ่ม `free` `slip_status` · เปลี่ยน "ค่าแพลตฟอร์ม … Token" เป็น "ค่าบริการ … บาท" · ช่วงฟรีโชว์ "ฟรี" · แบนเนอร์ด้านบน "ค้างค่าบริการ ร้านปิดชั่วคราว" เมื่อ `GET /shop` → `shop.bill_closed` เป็น true · **ห้ามเรียก `GET /shop/bills` และห้ามมีลิงก์จ่ายในแอป** · แจ้งเตือน kind `bill` |
| **แชทต่อได้ 24 ชม. หลังออเดอร์จบ และลบแชท** | ลูกค้า + ร้านค้า | ลูกค้า `ChatBits.swift` (`DeleteChat`) `ChatView.swift` · ร้าน `SafetyViews.swift` (`DeleteChat`) `ChatViews.swift` | แอปเดิมแชทต่อได้เลย (หลังบ้านส่ง `open: true`) · เหลือเพิ่ม: ข้อความ "คุยต่อได้อีก N ชม." เมื่อ `open` และมี `deletes_at` · ปุ่มลบแชทในเมนู ⋯ ของห้องและแตะค้างที่แถว ถามก่อนลบ · `DELETE /orders/:id/chat` · `DELETE /shops/:id/ask` · `DELETE /shop/asks/:id` · 409 `chat_pending` = แสดงข้อความที่ได้ · ร้าน: ไม่แสดงแถวที่ `chat_hidden` เป็นจริง |
| **หน้าบังคับอัปเดตของแอปร้าน** | ร้านค้า | `ios-shop/KinTaewNeeShop/App/AppUpdate.swift` | เรียก `GET /app/version/shop` ตอนเปิดและกลับเข้าแอป · ต่ำกว่า `android.minVersion` = หน้าอัปเดตแทนทั้งแอป · แบบเดียวกับแอปลูกค้า (`store/AppUpdate.kt`) · เน็ตหลุดไม่บล็อก |
| **อ่านตัวหนังสือบนสลิปในเครื่อง (ไม่ใช้ AI)** | ลูกค้า | `OrderView.swift` (`SlipReader.readText`) · เว็บ `src/lib/slip-ocr.ts` | ส่งช่อง `text` (ไม่เกิน 4,000 ตัว) ไปกับ `POST /orders/:id/slip` คู่กับ `file` และ `qr` · อ่านจากรูปต้นฉบับก่อนย่อ ทีละบรรทัดบนลงล่าง ป้ายซ้ายกับค่าขวาอยู่บรรทัดเดียวกัน · ต้องอ่านไทยได้ (ML Kit ยังไม่มีภาษาไทย ให้ใช้ Tesseract `tha`+`eng`) · อ่านไม่ได้ให้ส่งแค่รูป · ยังไม่ทำ = หลังบ้านใช้ AI อ่านให้เหมือนเดิม |
| **เตือนเช็กเงินเข้าก่อนรับ** | ร้านค้า | `Models.swift` (`moneyAsk`) `PhoneIncoming.swift` · เว็บ `OrderCard.tsx` | ทุกใบที่มียอดขึ้น "เงินเข้า X฿ แล้วหรือยัง? เช็กแอปธนาคารก่อนกดรับ" · เปลี่ยน "จ่ายครบ" เป็น "สลิปตรง" · ส่วนเทียบชื่อผู้รับ เลขอ้างอิง และเวลาโอนทำแล้ว (`crossLines` `timeLine`) |
| **แชทแบบใหม่: กรอบตามความยาวข้อความ อ่านแล้ว/ส่งแล้ว ใครพิมพ์ล่าสุด** | ทั้งสอง | [CHAT-UI.md](CHAT-UI.md) ข้อ 1–3 กติกา ช่อง API และวิธีตรวจ · iOS `ChatBits.swift` ทั้งสองแอป | ไฟล์ที่ต้องแก้ ลูกค้า: `ChatScreen.kt` `PhoneLists.kt` `ListScreens.kt` `TeamChat.kt` · ร้าน: `ChatViews.kt` `PhoneChats.kt` · ตอนนี้ขึ้น "อ่านแล้ว" ทุกบรรทัดและไม่มี "ส่งแล้ว" · ช่องใหม่ใช้ได้หลังหลังบ้านขึ้นเว็บจริง ระหว่างนี้ต้องไม่พังเมื่อไม่มีช่อง |
| **ถามร้านก่อนสั่ง** | ทั้งสอง | [CHAT-UI.md](CHAT-UI.md) ข้อ 4 · ลูกค้า `AskView.swift` · ร้าน `AskRoom.swift` | ลูกค้า: ปุ่มบนหน้าร้าน ห้องใหม่ และแถวในรวมแชท · ร้าน: แถวป้าย "ยังไม่สั่ง" และห้องตอบ · ห้ามโชว์เบอร์หรือที่อยู่ลูกค้า · ลิงก์แจ้งเตือนใหม่ 2 แบบ |
| หน้าเข้าสู่ระบบชุดใหม่ 4 ส่วน | ทั้งสอง | [design/login](design/login/README.md) เป็นต้นแบบ · เว็บและ iOS ทำแล้ว ดูได้ที่ `AuthKit.swift` `EmailAuthView.swift` `EntryViews.swift` · แบ่งงานใน [Issue ป้าย `android`](https://github.com/teenkaiju/kin-taew-nee/issues?q=is%3Aopen+label%3Aandroid) | API เดิม · ไม่มีปุ่ม Apple · ข้อความข้อตกลงใหม่ยังเป็นร่าง ใช้ของเดิมไปก่อน |
| จุดเล็กจากการตรวจ 25 ธ.ค. | ทั้งสอง | เว็บและ iOS แก้แล้ว: `initialOf` / `String.initial` · `PhoneCart.swift` · `AccountPages.swift` | ลูกค้า: ปุ่มตะกร้าขึ้น "ใส่เบอร์โทร" เมื่อปักหมุดแล้วแต่ขาดเบอร์ · ปี พ.ศ. ในประวัติ (`AcctCommon.kt` ขึ้น 2026) · ข้อความใต้หน้าที่อยู่ (ร้านเห็นเบอร์ของออเดอร์ที่ให้ส่ง) · "รอร้านรับ" ในประวัติการจ่าย · ร้านค้า: เวลาในแชทชิดขวา (`ChatViews.kt` ราวบรรทัด 229) · ชื่อร้านบนแท็บเล็ตถูกตัด · ทั้งสอง: ตัวอักษรแรกในวงกลมข้ามสระหน้า ("เจ" = จ) |
| ลบบัญชีในแอปร้านค้า (Google Play บังคับ) | ร้านค้า | `SafetyViews.swift` DeleteAccountPage · `DeletePage.tsx` | `GET /account/delete-check?with_shop=1` → `ok` `block` `shop{role,name,tokens,staff,payback}` · `DELETE /account?with_shop=1` แล้วล้าง token ในเครื่อง |
| แจ้งและบล็อกลูกค้า + หน้าลูกค้าที่บล็อก | ร้านค้า | `SafetyViews.swift` CustomerFlag BlockedPage | `POST /shop/orders/:id/report-customer {reason}` · `POST /shop/orders/:id/block-customer` (เจ้าของ) · `GET /shop/blocked` · `DELETE /shop/blocked/:id` |
| แจ้งรีวิว | ทั้งสอง | `ShopExtras.swift` ReviewReport · `SafetyViews.swift` ReviewFlag | `POST /reviews/:id/report {reason, part: review หรือ reply}` · `id` อยู่ใน `GET /shops/:id/reviews` แล้ว (ร้านใช้ `order_id`) |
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
| เมนู 0 บาทและออเดอร์ฟรี | ทั้งสอง | `Models.swift` (free) `ItemForm.swift` | ฟอร์มเมนูรับราคา 0 · `total` เป็น 0: `POST /orders` ได้ออเดอร์สถานะ `slip_review` เลย ไม่มีหน้าจ่าย ปุ่มตะกร้าเป็น "สั่งเลย" · ร้านเห็น "ฟรี ไม่ต้องเก็บเงิน" ซ่อนปุ่มดูสลิปและ "เงินไม่เข้า" · `slip_check.free` เป็นจริง |
| ยืนยันซ้ำก่อนเปลี่ยนบัญชีรับเงิน + ประวัติ | ร้านค้า | `SettingsViews.swift` (payChanged) | กล่องยืนยันโชว์เลขเดิมและเลขใหม่ก่อน `PATCH /shop` · ประวัติจาก `GET /shop/payout-history` · หลังบ้านเก็บประวัติและแจ้งเตือนให้แล้วแม้แอปยังไม่มีกล่องยืนยัน · แอปลูกค้า: ข้อ 2 หน้าจ่ายเงินเป็น "ชื่อในแอปธนาคารต้องเป็น … ไม่ตรงอย่าโอน" |
| ขอ QR ใหม่ + ยอดเงินบนแจ้งเตือนสดตอนรอจ่าย | ลูกค้า | `OrderView.swift` (NewQRButton) `OrderLive.swift` (LiveWords) | `POST /orders/:id/new-qr` → `{ok, qr_expires_at}` · โชว์ปุ่ม "ยังไม่ได้โอน ขอ QR ใหม่" เมื่อ QR หมดอายุและ `live.renew` เป็นจริง แล้วโหลด `qr.svg` ใหม่ · แจ้งเตือนสด: "โอน 100฿ แล้วกลับมาแนบสลิป" จาก `live.total` (สตางค์) |
| เลิกบอกเวลาคาดการณ์ ใช้จำนวนคิว | ลูกค้า | `Models.swift` (Queue.text, aheadText) · `src/lib/queue-text.ts` | ก่อนสั่ง "รอ N คิว" · ระหว่างรอ "ก่อนหน้าคุณอีก N คิว" / "คิวถัดไปคือคุณ" · ไปส่ง "ออกจากร้าน HH:mm" จาก `ready_at` · ไม่ใช้ `wait_min` แล้ว · เรียงร้าน "คิวน้อยสุด" |
| คนส่งเรียกลูกค้ามารับ | ทั้งสอง | ร้าน: `PhoneJobs.swift` (JobCall) · ลูกค้า: `PhoneOrder.swift` | ร้าน: `POST /shop/deliveries/:id/here` · งานมี `arrived_at` · ลูกค้า: `order.arrived_at` = หัวข้อ "คนส่งมาถึงแล้ว" |
| แท็บแชทของคนส่ง + รูปตอนส่งถึง | ทั้งสอง | ร้าน: `JobChats.swift` `DeliverSheet.swift` `PhoneJobs.swift` (JobSaid) · ลูกค้า: `DeliveredPhoto.swift` | ร้าน: `jobs[]` มี `chat_unread` `chat_last` `photo` · กด "ส่งถึงแล้ว" เปิดแผ่นถ่ายรูป ส่ง `POST /shop/deliveries/:id/done` แบบ multipart ช่อง `file` (ไม่มีรูป = JSON เปล่าเหมือนเดิม) · ส่งตามหลัง `POST /shop/deliveries/:id/photo` · ซ่อนปุ่มปิดเสียงและเสนอเมนูแทนของคนส่ง · ลูกค้า: `order.delivered_photo` |
| เข้าด้วย Google ในแอปร้านค้า | ร้านค้า | โค้ดมีแล้ว | เจ้าของต้องสร้าง OAuth client ของ `com.kintaewnee.shop` + SHA-1 |
| วันหยุดร้านแบบปฏิทิน | ทั้งสอง | ร้าน: `HolidayViews.swift` · ลูกค้า: `ShopExtras.swift` PartClosureBox | ร้าน: `closures[]` เพิ่ม `at [นาทีเริ่ม,จบ]` `only [บริการ]` `ahead 3/7/14` · แอปใหม่ต้องส่ง `at` และ `only` เสมอ (ไม่มี = null) ถ้าไม่ส่งเซิร์ฟเวอร์เก็บค่าเดิมให้ · ลูกค้า: `shop.closure_part {from,to,note,at,only,now}` ใน `GET /shops/:id` |
| สวิตช์เปิด/ปิดรับงานของพนักงาน | ร้านค้า | `DutyViews.swift` · `DutySwitch.tsx` | `POST /shop/duty {on}` · `GET /shop` และ `GET /shop/deliveries` มี `on_duty` (true/false · เจ้าของ = null) · `GET /shop/staff` และ `/shop/staff/couriers` มี `on_duty` 0/1 · มอบงานให้คนที่ปิดอยู่ได้ 409 |
| หน้า Token 3 การ์ด และหน้าโปรโมทร้าน | ร้านค้า | `TokenStaffViews.swift` TokensPage AdsPage | API เดิม · กติกาอยู่หลังปุ่ม "คิดเงินยังไง" และ ⓘ · ห้ามมีปุ่มหรือข้อความเติม Token |
| แจ้งเตือนแยกหมวด | ร้านค้า | `InboxViews.swift` | `GET /shop/inbox?lang=` → `todo[] notes[]{category,thread,…} categories[] prefs days` (ยุบแถวที่ `thread` เดียวกัน) · `PUT /shop/inbox/prefs {หมวด: true/false}` · `POST /notifications/read {category:"order"}` ตอนเปิดหน้าออเดอร์ · `GET /notifications` เดิมยังใช้ได้ |
| ตรวจสลิปกับธนาคาร | ร้านค้า | `SettingsViews.swift` (SlipBankCard) · `Models.swift` (SlipCheck.bankLine) | `GET /shop/slip-bank` → `{available,on,used,cap}` · `POST` `{on}` · ออเดอร์มี `slip_check.bank{state,amount,amount_ok,payee,time,ref_ok}` ไม่บังคับ |
| จ่ายส่วนที่โอนขาด | ลูกค้า | `OrderExtras.swift` (PayRestCard) · `PayRest.tsx` | `slip_check.rest{paid,due,sent,done}` · `GET /orders/:id/rest-qr` → `{payload,amount,promptpay_name}` · `POST /orders/:id/rest-slip` (file, qr) |
| ตรวจสลิปอีกครั้ง และสลิปใบที่สอง | ร้านค้า | `OrderSheets.swift` (SlipRecheck) · `Models.swift` (canRecheck) | `POST /shop/orders/:id/recheck-slip` → `{found}` · `has_rest_slip` · `GET /orders/:id/rest-slip` · คืนเงินมี `bank_check` ("ok" หรือ "account") |
| ตั้งค่าร้านแยก 4 ส่วน | ร้านค้า | `SettingsViews.swift` (ShopSection) `PhoneMore.swift` (PhoneSetup) | API เดิม |
| กำลังพิมพ์ในห้องทีมงานและห้องถามร้านก่อนสั่ง | ทั้งสอง | `API/ChatSocket.swift` (`.liveRoom` peerTyping draft, `TypingBubble`) · `src/lib/chat-socket.ts` useLiveRoom | ต่อสายห้องพวกนี้ตาม [CHAT-REALTIME.md](CHAT-REALTIME.md) · ได้ `typing` = แสดง "กำลังพิมพ์…" 6 วินาที · พิมพ์อยู่ = ส่ง `{"t":"typing"}` ไม่เกินทุก 3 วินาที |
| ลบแชททีมงานหลังปิดเคส | ทั้งสอง | `ClosedChatRow` ใน `ios/…/CaseHelp.swift` และ `ios-shop/…/AdminRoom.swift` | เคสปิดแล้วและยังมีข้อความ = แถว "เคสนี้ปิดแล้ว · แชทลบเองใน N ชม." (`case.deletes_at`) กับปุ่มลบแชท `DELETE /team-chat/chat` หรือ `/shop/support/chat` · แก้ข้อความ "90 วัน" ในห้องนี้เป็น "48 ชม. หลังปิดเคส" |
| การ์ดขอสิทธิ์ช่วยตั้งค่าในแชท | ร้านค้า | `ChatViews.swift` (grantCard) `AdminRoom.swift` (grantResult) | `GET /shop/support` ข้อความ `kind: "grant"` มี `meta{grant,status,expires_at,at}` · รอตอบ = ปุ่ม "อนุญาต 1 ชั่วโมง" / "ไม่อนุญาต" ในการ์ด · ตอบแล้วการ์ดบอกผล · กล่องบนสุดเหลือไว้เฉพาะคำขอที่ไม่มีการ์ด |
| รูปในแชทเห็นเต็มรูป | ทั้งสอง | `ChatPhotoBubble` ใน `ios/…/ChatView.swift` · `ChatThumb` ใน `ios-shop/…/Components.swift` | ไม่เกิน 220×300 ตามสัดส่วนจริง ไม่ตัดเป็นสี่เหลี่ยม |
| **แชทครบทุกฝั่ง 28 ธ.ค.** | ทั้งสอง | [CHAT-UI.md](CHAT-UI.md) ข้อ 1 และตาราง API · iOS `ChatView.swift` (ProblemCardBubble quickReplies) · `ChatViews.swift` (problemPill counting teamName) `AdminRoom.swift` | ชื่อคนตอบ `by` · การ์ดแจ้งปัญหา · `extras[].ended` · คนส่งไม่มีปุ่มยืนยันเงิน · ข้อความด่วนตามวิธีรับ · ขั้นของคำขอช่วยตั้งค่าและจุดที่แก้ |
| **สายสดของร้าน และหน้าออเดอร์ของลูกค้า** | ทั้งสอง | `ShopStore.swift` (changed) `ChatSocket.swift` (onShopLive) · ลูกค้า `OrderView.swift` (.liveRoom) | `GET /shop/live/ws` · docs/CHAT-REALTIME.md หัวข้อสายสดของร้าน |

งานที่ทีมเดิมทำ Android ไว้ให้แล้วและกำลังทดสอบ **ไม่ต้องทำซ้ำ**: เพิ่มเมนูหน้าเดียว แผงเมนูแชทลูกค้า และตอบเมนูแทน (#128)
