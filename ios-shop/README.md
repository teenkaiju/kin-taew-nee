# แอปร้านค้า iOS (SwiftUI)

แอป "กินแถวนี้ ร้านค้า" สำหรับเจ้าของร้านและพนักงาน ใช้ API ตัวเดียวกับเว็บร้าน ผ่าน token ตาม [docs/APP-API.md](../docs/APP-API.md)
แอป Android ที่หน้าตาและกติกาเดียวกันอยู่ใน `android-shop-native/` · ฟีเจอร์ที่มี/ไม่มีดูใน [FEATURES-SHOP.md](../FEATURES-SHOP.md)

## เปิดและรัน

1. Xcode 16 ขึ้นไป (iOS 17+) เปิด `ios-shop/KinTaewNeeShop.xcodeproj`
2. เลือกเครื่องจำลองแล้วกด ⌘R (ไม่มี package ภายนอก)
3. ลงเครื่องจริง: เลือก Team ของตัวเองใน Signing & Capabilities · Bundle ID `com.kintaewnee.shop`

## โครง

- `../ios-shared/` ไฟล์ที่ใช้ร่วมกับแอปลูกค้า (เข้าสู่ระบบ คิวส่งแชท Keychain) · ค่าที่ต่างกันอยู่ใน `App/AppKind.swift`
- `App/` ค่าตั้ง สี ฟอนต์ เวลาไทย จังหวะเคลื่อนไหว (`Motion.swift`) และการเปิดหน้า (`Router.swift`)
- `API/` เรียก API + ต่ออายุ token · `Models.swift` รูปแบบข้อมูล · `ChatSocket.swift` แชทเรียลไทม์
- `Store/ShopStore.swift` ข้อมูลร้านและออเดอร์ที่ใช้ร่วมกัน (หน้าออเดอร์ดึงทุก 5 วินาที แชท 8 วินาที หน้าอื่นถามแค่ตัวเลขทุก 15 วินาที)
- `Views/` หน้าจอ · `Phone*.swift` = หน้ามือถือ (`PhoneKit.swift` ชิ้นส่วนที่ใช้ร่วมกัน) · `Wide*.swift` = จอกว้าง
- `Store/Feedback.swift` เสียงเตือนและแรงสั่น · แอปใช้โหมดสว่างอย่างเดียว
- `App/Wide.swift` จอกว้าง (iPad): ดู**ความกว้างหน้าต่าง** ไม่ดูรุ่นเครื่อง · ตั้งแต่ 700 = เมนูหลักแถวบน หน้าหลายช่อง · ตั้งแต่ 1000 (`roomy`) เพิ่มช่องย่อย · แคบกว่านั้น (iPhone หรือแบ่งครึ่งจอ) = หน้าแบบมือถือ
- `Views/Wide*.swift` หน้าเฉพาะจอกว้าง: `WideBoard` บอร์ดออเดอร์ · `WideNewOrder` ออเดอร์ใหม่เต็มจอ · `WideSlip` ตรวจสลิป · `WideMenu` · `WideMore` · `WideStaff` · `WideJobs` พนักงานส่ง

## ทดสอบอัตโนมัติ

`.github/workflows/ios-shop.yml` คอมไพล์แล้วเปิดทุกหน้าในเครื่องจำลอง ต่อกับหลังบ้านจริงที่รันในเครื่องของ GitHub (`scripts/ci-shop-backend.sh` ข้อมูลจำลอง `scripts/db/seed-ci-shop.sql`)
ภาพทุกหน้าอยู่ใน artifact `ios-shop-screenshots` · ไม่ผ่านถ้าแอปแครชหรืออ่านข้อมูลไม่ได้

จากนั้นกดปุ่มจริง (ยืนยันเงิน → ทำเสร็จ · รับคำขอเพิ่มเมนู · แชท · ออกคิว · เมนูหมด) แล้ว `scripts/ci-shop-verify.sh` ถามหลังบ้านว่าบันทึกจริง

`ios-shop/ci-phone.sh` เปิดหน้ามือถือทั้งชุด (`KinTaewNeeShopUITests/PhoneTests.swift`) รวมรับหลายออเดอร์พร้อมกัน แล้วเช็กกับฐานข้อมูลว่ารับเฉพาะใบที่สลิปผ่าน และเช็กว่าเสียงดังจริง

`ios-shop/ci-tablet.sh` เปิดทุกหน้าบน iPad 11 นิ้วในเครื่องจำลอง ทั้งแนวตั้งและแนวนอน + หน้าต่างแคบ (`KinTaewNeeShopUITests/TabletTests.swift`) ภาพอยู่ใน `shots/tablet` ของ artifact เดียวกัน

แอป Debug รับตัวเลือก `-ktn.apiBase`, `-ktn.open <หน้า>`, `-ktn.demoEmail`, `-ktn.demoPassword` (ใช้กับเซิร์ฟเวอร์ที่เปิด DEMO_LOGIN เท่านั้น)

## ห้ามใส่

- ห้ามมีปุ่ม ข้อความ หรือลิงก์พาไปเติม Token ที่อื่น (กฎเก็บเงินในแอป · เจ้าของเลือก 21 ธ.ค. 2026)

## ก่อนปล่อยจริง (เจ้าของทำเอง)

- สร้าง Google OAuth client แบบ iOS ของ `com.kintaewnee.shop` ใส่ใน `App/Config.swift` + URL scheme และเพิ่มใน `GOOGLE_APP_CLIENT_IDS` (ตอนนี้ใช้ client ของแอปลูกค้าไปก่อน)
- Apple Developer Program (99 USD/ปี) สำหรับ TestFlight, App Store และ push
