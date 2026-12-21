# แอปลูกค้า กินแถวนี้ — Android (Kotlin + Jetpack Compose)

ทำตามแอป iOS ใน `ios/` ทุกหน้า ใช้ API ตัวเดียวกับเว็บ (ล็อกอินแบบ token · ดู `docs/APP-API.md`)
package `com.kintaewnee.customer` · Android 8.0 ขึ้นไป (minSdk 26)

> แยกจาก `android/` (แอปแบบ TWA ที่เปิดเว็บใน PR #59) · โฟลเดอร์นี้เป็นแอปเขียนเองทั้งหมด

## เปิดและรันบน Mac
1. ติดตั้ง Android Studio (ฟรี) จาก developer.android.com/studio
2. ใน Terminal: `cd ~/Desktop/kin-taew-nee && git pull`
3. Android Studio → **Open** → เลือกโฟลเดอร์ `~/Desktop/kin-taew-nee/android-native` (ไม่ใช่โฟลเดอร์ `android`)
4. รอ Gradle sync จบ (ครั้งแรกโหลดนานหน่อย) · ถ้าถามให้ติดตั้ง SDK 35 ให้กดติดตั้ง
5. เลือกเครื่อง: ต่อมือถือ Android ที่เปิด USB debugging หรือสร้างเครื่องจำลองใน Device Manager
6. กด **Run ▶**

ยังเข้าดูร้านและเมนูได้โดยไม่ล็อกอิน · สั่งอาหารต้องล็อกอิน Google (ดูข้อถัดไป)

## ล็อกอิน Google (เจ้าของต้องทำ 1 ครั้ง)
Google ยอมให้ ID token กับแอปที่ลงทะเบียน package + SHA-1 ไว้เท่านั้น · **SHA-1 มาจากกุญแจที่เซ็นแอป** ต่างกุญแจ = ล็อกอินไม่ผ่าน
(ขึ้นว่า "No credentials available" หรือ "Developer console is not set up correctly")

ที่มาของ APK แต่ละแบบใช้กุญแจไม่เหมือนกัน — ต้องลงทะเบียน SHA-1 ของทุกกุญแจที่ใช้:

| APK จาก | กุญแจ | SHA-1 หาจาก |
|---|---|---|
| Android Studio ในเครื่องตัวเอง (Run) | debug ของเครื่องนั้น | `./gradlew signingReport` → `Variant: debug` |
| GitHub Actions "Android native build" | กุญแจอัปโหลดจาก Secrets (ไม่ตั้ง = กุญแจสุ่มใหม่ทุกครั้ง **ล็อกอินไม่ได้**) | หน้าสรุปของ run นั้น "ลายนิ้วมือกุญแจที่เซ็น APK นี้" |
| Play Store | กุญแจ Play App Signing | Play Console → App integrity → App signing key |

ตั้งกุญแจอัปโหลดครั้งเดียว (ใช้ส่ง Play ด้วย): บนคอมตัวเอง `keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`
→ GitHub repo → Settings → Secrets and variables → Actions: `ANDROID_KEYSTORE_BASE64` (= `base64 -w0 upload.jks`, Mac: `base64 -i upload.jks`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`upload`), `ANDROID_KEY_PASSWORD`
· เก็บ `upload.jks` และรหัสไว้ 2 ที่ ห้าม commit ห้ามส่งให้ใคร

1. หา SHA-1 ตามตารางข้างบน
2. Google Cloud Console (โปรเจกต์เดียวกับล็อกอินเว็บ) → APIs & Services → Credentials → **Create credentials → OAuth client ID** → Application type **Android**
   - Package name: `com.kintaewnee.customer`
   - SHA-1: ค่าจากข้อ 1 → Create (สร้าง 1 client ต่อ 1 SHA-1 · แพ็กเกจเดียวกันสร้างได้หลายตัว)
3. ไม่ต้องใส่อะไรในแอปหรือ `wrangler.jsonc` เพิ่ม · แอปใช้ Client ID แบบ Web ที่ได้จาก `GET /api/auth/config` (`app.google_web_client_id`)
   - ใส่ค่านี้ไว้แล้วใน `android-native/gradle.properties` (`ktn.googleWebClientId`, ไม่ใช่ความลับ) ใช้ค่านี้ก่อน ถ้าว่างแอปจะถามเซิร์ฟเวอร์
4. ตอนลง Play Store ต้องเพิ่ม OAuth client แบบ Android อีกตัวด้วย SHA-1 ของกุญแจ release (Play Console → App integrity)

## แจ้งเตือน (FCM) — ต่อสายไว้แล้วแต่ปิด
1. Firebase Console → Add project (ฟรี) → Add app → Android → package `com.kintaewnee.customer`
2. โหลด `google-services.json` วางที่ `android-native/app/` (ไฟล์นี้ไม่ commit) → Sync → Run · มีไฟล์ = แอปขออนุญาตแจ้งเตือนและส่ง token ให้เซิร์ฟเวอร์
3. ฝั่งเซิร์ฟเวอร์: Firebase → Project settings → Service accounts → Generate new private key → ใส่ทั้งไฟล์เป็น secret `FCM_SERVICE_ACCOUNT` ของ Worker `kin-taew-nee` (ดู `docs/RUNBOOK.md` · **ห้ามใส่ใน repo หรือแชท**)

## โครงโค้ด
- `api/` เรียก API + ชนิดข้อมูล (snake_case จากเซิร์ฟเวอร์ → camelCase)
- `auth/` ล็อกอิน token (เก็บแบบเข้ารหัสในเครื่อง ต่ออายุเอง) + Google Credential Manager
- `store/` ตะกร้า ร้านโปรด ตำแหน่ง บล็อก/แจ้ง แจ้งเตือน บีบรูป (WebP)
- `ui/` ธีม (ขาว-ดำ ส้ม #C2410C เป็นจุดเน้น ฟอนต์ Noto Sans Thai) คอมโพเนนต์ และหน้าจอ
- CI: `.github/workflows/android-native.yml` คอมไพล์ + ถ่ายภาพหน้าจอในเครื่องจำลอง (โหลด APK debug ได้จากหน้า Actions)

## ยังไม่ทำ
- ลง Play Store (บัญชี Google Play $25 ครั้งเดียว · ต้องมีกุญแจ release + หน้านโยบายความเป็นส่วนตัว)
- ล็อกอิน LINE ในแอป
