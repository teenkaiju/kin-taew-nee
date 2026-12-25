# แอปลูกค้า กินแถวนี้ — Android (Kotlin + Jetpack Compose)

ทำตามแอป iOS ใน `ios/customer/` ทุกหน้า ใช้ API ตัวเดียวกับเว็บ (ล็อกอินแบบ token · ดู `docs/APP-API.md`)
package `com.kintaewnee.customer` · Android 8.0 ขึ้นไป (minSdk 26)

> แยกจาก `android/` (แอปแบบ TWA ที่เปิดเว็บใน PR #59) · โฟลเดอร์นี้เป็นแอปเขียนเองทั้งหมด

## เปิดและรันบน Mac
1. ติดตั้ง Android Studio (ฟรี) จาก developer.android.com/studio
2. ใน Terminal: `cd ~/Desktop/kin-taew-nee && git pull`
3. Android Studio → **Open** → เลือกโฟลเดอร์ `~/Desktop/kin-taew-nee/android/customer` (ไม่ใช่โฟลเดอร์ `android`)
4. รอ Gradle sync จบ (ครั้งแรกโหลดนานหน่อย) · ถ้าถามให้ติดตั้ง SDK 36 ให้กดติดตั้ง
5. เลือกเครื่อง: ต่อมือถือ Android ที่เปิด USB debugging หรือสร้างเครื่องจำลองใน Device Manager
6. กด **Run ▶**

ยังเข้าดูร้านและเมนูได้โดยไม่ล็อกอิน · สั่งอาหารต้องล็อกอิน Google (ดูข้อถัดไป)

## ล็อกอิน Google (เจ้าของต้องทำ 1 ครั้ง)
Google ยอมให้ ID token กับแอปที่ลงทะเบียน package + SHA-1 ไว้เท่านั้น
1. หา SHA-1: ใน Android Studio เปิดแท็บ **Terminal** (ล่างจอ) ที่โฟลเดอร์ `android/customer` แล้วพิมพ์ `./gradlew signingReport` → ดูบรรทัด `SHA1:` ของ `Variant: debug`
2. Google Cloud Console (โปรเจกต์เดียวกับล็อกอินเว็บ) → APIs & Services → Credentials → **Create credentials → OAuth client ID** → Application type **Android**
   - Package name: `com.kintaewnee.customer`
   - SHA-1: ค่าจากข้อ 1 → Create
3. ไม่ต้องใส่อะไรในแอปหรือ `wrangler.jsonc` เพิ่ม · แอปใช้ Client ID แบบ Web ที่ได้จาก `GET /api/auth/config` (`app.google_web_client_id`)
   - ใส่ค่านี้ไว้แล้วใน `android/customer/gradle.properties` (`ktn.googleWebClientId`, ไม่ใช่ความลับ) ใช้ค่านี้ก่อน ถ้าว่างแอปจะถามเซิร์ฟเวอร์
4. ตอนลง Play Store ต้องเพิ่ม OAuth client แบบ Android อีกตัวด้วย SHA-1 ของกุญแจ release (Play Console → App integrity)

## แจ้งเตือน (FCM) — ต่อสายไว้แล้วแต่ปิด
1. Firebase Console → Add project (ฟรี) → Add app → Android → package `com.kintaewnee.customer`
2. โหลด `google-services.json` วางที่ `android/customer/app/` (ไฟล์นี้ไม่ commit) → Sync → Run · มีไฟล์ = แอปขออนุญาตแจ้งเตือนและส่ง token ให้เซิร์ฟเวอร์
3. ฝั่งเซิร์ฟเวอร์: Firebase → Project settings → Service accounts → Generate new private key → ใส่ทั้งไฟล์เป็น secret `FCM_SERVICE_ACCOUNT` ของ Worker `kin-taew-nee` (ดู `docs/RUNBOOK.md` · **ห้ามใส่ใน repo หรือแชท**)

## โครงโค้ด
- `api/` เรียก API + ชนิดข้อมูล (snake_case จากเซิร์ฟเวอร์ → camelCase)
- `auth/` ล็อกอิน token (เก็บแบบเข้ารหัสในเครื่อง ต่ออายุเอง) + Google Credential Manager
- `store/` ตะกร้า ร้านโปรด ตำแหน่ง บล็อก/แจ้ง แจ้งเตือน บีบรูป (WebP)
- `ui/` ธีม (ขาว-ดำ ส้ม #C2410C เป็นจุดเน้น ฟอนต์ Noto Sans Thai) คอมโพเนนต์ และหน้าจอ
- CI: `.github/workflows/android-native.yml` คอมไพล์ + ถ่ายภาพหน้าจอในเครื่องจำลอง (โหลด APK debug ได้จากหน้า Actions)
- ไฟล์ .aab สำหรับ Play Store + ส่ง Internal testing อัตโนมัติ: `.github/workflows/release-apps.yml` ดู [docs/RELEASE-APPS.md](../docs/RELEASE-APPS.md) · กุญแจเซ็นอ่านจาก secrets (ไม่มี = กุญแจ debug)

## ตัวที่ลงสโตร์
ตั้งเป้า Android 16 (API 36) ตามเกณฑ์แอปใหม่ของ Google Play ตั้งแต่ 31 ส.ค. 2026 · ใช้ Android Studio Meerkat ขึ้นไป (AGP 8.9)
ทุก PR ที่แก้แอป `.github/workflows/android-release-check.yml` สร้าง AAB จริงของทั้งสองแอป ตรวจ API เป้าหมายและไลบรารี 16 KB แล้วเปิดกดบน Android 16 ด้วยบิลด์ `smoke` (เหมือนตัวจริงแต่ต่อหลังบ้านจำลองได้ ห้ามแจก)

## ยังไม่ทำ
- ลง Play Store (บัญชี Google Play $25 ครั้งเดียว · ต้องมีกุญแจ release + หน้านโยบายความเป็นส่วนตัว)
- ล็อกอิน LINE ในแอป

## แท็บเล็ตและจอพับ

ดูจาก**ขนาดหน้าต่าง** ไม่ดูรุ่นเครื่อง (`ui/components/Wide.kt`): กว้างตั้งแต่ 700dp และสูงตั้งแต่ 480dp เมนูหลักอยู่แถวบน หน้าร้านรวมหมวด เมนู และตะกร้าที่สั่งได้เลยไว้ในหน้าเดียว ออเดอร์เห็นรายการ สถานะ และแผนที่หรือแชทพร้อมกัน จ่ายเงินมีช่องลากสลิปมาวาง แชทกับบัญชีแบ่งสองช่อง (`ui/screens/Wide*.kt`) · ตั้งแต่ 1000dp (`roomy`) เป็นสามช่อง · แคบกว่านั้นใช้หน้าแบบมือถือเดิม · มือถือยังล็อกแนวตั้ง (`MainActivity.lockPhonePortrait`)

`ci-tablet.sh` เปิดหน้าหลักทุกหน้าที่จอ 800×1280dp ทั้งสองแนว + หน้าต่างแคบ + มือถือ ต่อกับหลังบ้านในเครื่องที่มีข้อมูลจำลอง ภาพอยู่ใน artifact `android-screenshots` โฟลเดอร์ `tablet`

แอป Debug รับตัวเลือก `ktn.origin`, `ktn.demo_email`, `ktn.demo_password`, `ktn.tab` (ใช้กับเซิร์ฟเวอร์ที่เปิด DEMO_LOGIN เท่านั้น)
