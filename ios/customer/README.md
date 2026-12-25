# แอปลูกค้า iOS (SwiftUI)

แอป native ของฝั่งลูกค้า ใช้ API ตัวเดียวกับเว็บ (`https://kin-taew-nee.kintaewnee.workers.dev/api`) ผ่าน token ตาม [docs/APP-API.md](../docs/APP-API.md)

## เปิดและรันใน Xcode

1. ต้องมี Xcode 16 ขึ้นไป (iOS 17+)
2. เปิดไฟล์ `ios/customer/KinTaewNee.xcodeproj`
3. ด้านบนเลือกเครื่องจำลอง เช่น iPhone 16
4. กด ⌘R

ครั้งแรกหลัง `git pull` Xcode จะโหลด Swift package `libwebp` (SDWebImage/libwebp-Xcode) เอง รอแถบ "Resolving Packages" ด้านบนจบแล้วค่อยกด ⌘R

ไม่ต้องมีบัญชี Apple Developer สำหรับรันบนเครื่องจำลอง ถ้าจะลงเครื่องจริงให้เลือก Team ของตัวเองใน Signing & Capabilities

## ทำอะไรได้แล้ว

- หน้าแรก: ค้นหาร้าน/เมนู ตัวกรอง (รับที่ร้าน/ร้านส่ง/กินที่ร้าน, เปิดอยู่, รอไม่นาน, ใกล้ฉัน, ร้านโปรด) แบนเนอร์ รายชื่อร้าน
- หน้าร้าน: เมนูตามหมวด ตัวเลือกเมนู หมายเหตุ ตะกร้าแยกร้าน ร้านโปรด
- สั่งอาหาร: เลือกวิธีรับ หมุดส่งจากตำแหน่งปัจจุบัน โต๊ะ โค้ดส่วนลด จ่ายพร้อมเพย์หรือเป๋าตัง
- ออเดอร์: สถานะสด คิว QR พร้อมเพย์ + นับถอยหลัง แนบสลิป (อ่าน QR บนสลิปในเครื่อง) ยกเลิก แชทกับร้าน ได้รับอาหาร รีวิว
- จับฉลากปิ่นโต: เขย่าเครื่องหรือแตะ ได้ 1 ร้าน (กรองเปิดอยู่ งบ วิธีรับ ข้ามวันนี้)
- แชท: ส่งรูปจากคลังรูปหรือถ่ายรูป (ย่อเป็น WebP 1280px ในเครื่องด้วย libwebp) ดูรูปเต็มจอซูมได้ · สลิปย่อเป็น WebP ขาวดำ 1080px
- แจ้งเตือน ข้อกำหนด โปรไฟล์
- บัญชีดีไซน์ใหม่: สรุปการกิน ประวัติ ร้าน/เมนูโปรด ที่อยู่ โค้ด รีวิว ข้อมูลการกิน ชวนเพื่อน ตั้งค่า (แจ้งเตือนรายประเภท ธีม บัญชีที่เชื่อม) แจ้งปัญหาออเดอร์ · ใช้ API `/account/*` (ถ้าเซิร์ฟเวอร์ยังไม่มีจะซ่อนแถวนั้น)
- ข้อกำหนด App Store: ลบบัญชีในแอป · แจ้งข้อความแชทไม่เหมาะสม · บล็อกร้าน (จากแชทหรือหน้าร้าน, เลิกบล็อกที่บัญชี) · หน้าติดต่อและช่วยเหลือ · ลิงก์ข้อกำหนด/นโยบายในหน้าเข้าสู่ระบบ · `PrivacyInfo.xcprivacy` · ปุ่ม Sign in with Apple (ใช้ API ใน PR #45)

## ยังไม่ได้ตั้ง

- **เข้าสู่ระบบด้วย Google**: สร้าง Client แบบ iOS `กินแถวนี้ iOS` (Bundle ID `com.kintaewnee.customer`) ในโปรเจกต์ Google Cloud `kin-taew-nee` แล้ว ใส่ Client ID ใน `Config.swift` แล้ว ฝั่งเซิร์ฟเวอร์ต้องมี Client ID เดียวกันใน `GOOGLE_APP_CLIENT_IDS` ของ `wrangler.jsonc` (PR #46) จึงจะใช้ได้ · Google อาจใช้เวลา 5 นาทีถึงไม่กี่ชั่วโมงกว่า Client ใหม่จะใช้ได้
- **Sign in with Apple**: ปุ่มเปิดเองเมื่อเซิร์ฟเวอร์ตั้ง `APPLE_APP_CLIENT_IDS` แล้ว แต่ต้องมีบัญชี Apple Developer แบบเสียเงิน แล้วเพิ่ม Signing & Capabilities → **+ Capability → Sign in with Apple** (ทีมฟรีเพิ่มไม่ได้ จึงยังไม่ใส่ไฟล์ entitlements ไว้ในโปรเจกต์)
- **LINE**: ปุ่มมีไว้แต่ปิดอยู่
- **แจ้งเตือนแบบ push**: ยังไม่มี ดูได้ในแท็บแจ้งเตือน

## ก่อนส่ง App Store (เจ้าของต้องทำเองใน App Store Connect)

- สมัคร Apple Developer Program (99 USD/ปี) และสร้างแอปด้วย Bundle ID `com.kintaewnee.customer`
- Age rating: ตอบแบบสอบถาม (มีแชทกับร้าน = มีเนื้อหาจากผู้ใช้)
- App Privacy (privacy labels): ให้ตรงกับ `KinTaewNee/App/PrivacyInfo.xcprivacy` (ชื่อ อีเมล เบอร์ ตำแหน่ง รูปสลิป ประวัติการสั่ง แชท ใช้เพื่อให้แอปทำงาน ไม่ติดตามข้ามแอป)
- Privacy Policy URL และ Support URL (หน้า `/privacy` บนเว็บยังเป็นฉบับร่าง ต้องทำฉบับจริงก่อน)
- App Review notes + บัญชีให้ผู้ตรวจเข้าสู่ระบบได้ (เช่นเปิดบัญชีทดลองเฉพาะผู้ตรวจ)
- ภาพหน้าจอ คำอธิบาย ไอคอน 1024 px

## โครงสร้าง

```
KinTaewNee/
  App/      ค่าตั้ง สี จุดเริ่มแอป · Wide.swift จัดหน้าจอกว้าง
  API/      APIClient (token + ต่ออายุอัตโนมัติ), Keychain, Models
  Auth/     Session, Google sign-in (PKCE)
  Store/    ตะกร้า ร้านโปรด ตำแหน่ง
  Views/    หน้าจอทั้งหมด
```

โปรเจกต์ใช้โฟลเดอร์แบบซิงก์ของ Xcode 16 เพิ่มไฟล์ `.swift` ในโฟลเดอร์ `KinTaewNee/` ได้เลยโดยไม่ต้องแก้ `project.pbxproj`

GitHub Actions (`.github/workflows/ios.yml`) คอมไพล์แอปบน macOS ทุกครั้งที่แก้โฟลเดอร์ `ios/customer/`
แล้วเปิดหน้าหลักทุกหน้าในเครื่องจำลอง iPhone และ iPad (แนวตั้ง + แนวนอน + หน้าต่างแคบ) ต่อกับหลังบ้านในเครื่องที่มีข้อมูลจำลอง (`ios/customer/ci-tablet.sh`, `KinTaewNeeUITests/TabletTests.swift`) ภาพอยู่ใน artifact `ios-screenshots`

แอป Debug รับตัวเลือก `-ktn.origin <เว็บ>`, `-ktn.demoEmail`, `-ktn.demoPassword` (ใช้กับเซิร์ฟเวอร์ที่เปิด DEMO_LOGIN เท่านั้น) และ `-ktn.window <กว้าง>` ลองหน้าต่างแคบ

## iPad

ดูจาก**ความกว้างหน้าต่าง** ไม่ดูรุ่นเครื่อง (`App/Wide.swift`): ตั้งแต่ 700 ขึ้นไปเมนูหลักอยู่แถวบน หน้าร้านรวมหมวด เมนู และตะกร้าที่สั่งได้เลยไว้ในหน้าเดียว ออเดอร์เห็นรายการ สถานะ และแผนที่หรือแชทพร้อมกัน จ่ายเงินมีช่องลากสลิปมาวาง แชทกับบัญชีแบ่งสองช่อง (`Views/WideOrders.swift`, `Views/WidePay.swift` และส่วน "จอกว้าง" ท้าย `HomeView` `ShopView` `CheckoutView`) · ตั้งแต่ 1000 (`roomy`) เป็นสามช่อง · แคบกว่านั้น (iPhone หรือแบ่งครึ่งจอ) ใช้หน้าแบบมือถือเดิมทุกอย่าง

ไฟล์สำหรับ App Store และการส่ง TestFlight อัตโนมัติ: `.github/workflows/release-apps.yml` ดู [docs/RELEASE-APPS.md](../docs/RELEASE-APPS.md) · เลขเวอร์ชันมาจาก `versions.json` (แอป `customer`) ส่งสโตร์ด้วย tag `customer-v1.2.3` (ไม่ต้องแก้ MARKETING_VERSION เอง)
