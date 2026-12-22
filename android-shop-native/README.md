# แอปร้านค้า Android (Kotlin + Jetpack Compose)

แอป "กินแถวนี้ ร้านค้า" สำหรับเจ้าของร้านและพนักงาน ใช้ API ตัวเดียวกับเว็บร้าน ผ่าน token ตาม [docs/APP-API.md](../docs/APP-API.md)
เขียนคู่กับ `ios-shop/` หน้าต่อหน้า · ฟีเจอร์ที่มี/ไม่มีดูใน [FEATURES-SHOP.md](../FEATURES-SHOP.md)

## เปิดและรัน

1. Android Studio เปิดโฟลเดอร์ `android-shop-native/` (JDK 17) แล้วกด Run
2. หรือ `./gradlew assembleDebug` · ไฟล์ APK อยู่ใน `app/build/outputs/apk/debug/`
3. ไม่อยากลงเครื่องมือ: โหลด APK จากหน้า Actions ของ PR (artifact `kin-taew-nee-shop-debug-apk`)

Android 8.0 ขึ้นไป · แพ็กเกจ `com.kintaewnee.shop`

## โครง

- `api/` เรียก API + ต่ออายุ token · `Models.kt` รูปแบบข้อมูล · `ChatSocket.kt` แชทเรียลไทม์
- `store/ShopStore.kt` ข้อมูลร้านและออเดอร์ที่ใช้ร่วมกัน · `Feedback.kt` เสียงกริ่ง สั่น ข้อความด้านบน
- `ui/Router.kt` แท็บและหน้าที่ซ้อน · `ui/Motion.kt` จังหวะเคลื่อนไหว · `ui/components/` ชิ้นส่วน · `ui/screens/` หน้าจอ
- `ui/screens/Phone*.kt` หน้ามือถือ (`ui/components/PhoneKit.kt` ชิ้นส่วนที่ใช้ร่วมกัน) · แอปใช้โหมดสว่างอย่างเดียว
- `ui/components/Wide.kt` จอกว้าง (แท็บเล็ต จอพับ): ดู**ขนาดหน้าต่าง** ไม่ดูรุ่นเครื่อง · กว้างตั้งแต่ 700dp และสูงตั้งแต่ 480dp = เมนูหลักแถวบน หน้าหลายช่อง · ตั้งแต่ 1000dp (`roomy`) เพิ่มช่องย่อย · แคบหรือเตี้ยกว่านั้น = หน้าแบบมือถือ
- `ui/screens/Wide*.kt` หน้าเฉพาะจอกว้าง: `WideBoard` บอร์ดออเดอร์ · `WideNewOrder` ออเดอร์ใหม่เต็มจอ · `WideSlip` ตรวจสลิป · `WideMenu` · `WideMore` · `WideStaff` · `WideJobs` พนักงานส่ง
- แผนที่ใช้ MapLibre + OpenFreeMap (ชุดเดียวกับเว็บ ไม่ต้องใช้กุญแจ)

## ทดสอบอัตโนมัติ

`.github/workflows/android-shop-native.yml` คอมไพล์ + lint แล้วเปิดทุกหน้าในเครื่องจำลอง ต่อกับหลังบ้านจริงที่รันในเครื่องของ GitHub
ภาพทุกหน้าอยู่ใน artifact `android-shop-screenshots` · ไม่ผ่านถ้าแอปแครชหรืออ่านข้อมูลไม่ได้

จากนั้นกดปุ่มจริง (ยืนยันเงิน → ทำเสร็จ · รับคำขอเพิ่มเมนู · แชท · ออกคิว · เมนูหมด) แล้ว `scripts/ci-shop-verify.sh` ถามหลังบ้านว่าบันทึกจริง

`ci-phone.sh` เปิดหน้ามือถือทั้งชุด (`ci-phone-flow.py`) รวมรับหลายออเดอร์พร้อมกัน แล้วเช็กกับฐานข้อมูลว่ารับเฉพาะใบที่สลิปผ่าน และเช็กว่าเสียงดังจริง

`ci-tablet.sh` เปิดทุกหน้าที่จอ 800×1280dp ทั้งแนวตั้งและแนวนอน + หน้าต่างแคบ + มือถือตะแคง ภาพอยู่ใน `shots/tablet` ของ artifact เดียวกัน

แอป debug รับ intent extra `ktn.api_base`, `ktn.open`, `ktn.demo_email`, `ktn.demo_password` (ใช้กับเซิร์ฟเวอร์ที่เปิด DEMO_LOGIN เท่านั้น)

## ห้ามใส่

- ห้ามมีปุ่ม ข้อความ หรือลิงก์พาไปเติม Token ที่อื่น (กฎเก็บเงินในแอป · เจ้าของเลือก 21 ธ.ค. 2026)

## ก่อนปล่อยจริง (เจ้าของทำเอง)

- สร้าง Google OAuth client แบบ Android: แพ็กเกจ `com.kintaewnee.shop` + SHA-1 ของกุญแจที่ใช้เซ็น (ยังไม่มี = เข้าด้วย Google ไม่ได้)
- Play Console 25 USD + ผู้ทดสอบ 12 คน 14 วัน · กุญแจเซ็นจริง (ตอนนี้ release เซ็นด้วยกุญแจ debug)
- โปรเจกต์ Firebase ถ้าจะทำแจ้งเตือนเด้งตอนปิดแอป
