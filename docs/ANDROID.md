# แอป Android ของลูกค้า (Play Store)

แอปอยู่ในโฟลเดอร์ `android/` เป็น **Trusted Web Activity (TWA)** คือแอปที่เปิดเว็บลูกค้า
`https://kin-taew-nee.kintaewnee.workers.dev` เต็มจอผ่าน Chrome ในเครื่อง ไม่มีโค้ดหน้าจอของตัวเอง

- อัปเดตเว็บ (merge เข้า `main`) = แอปอัปเดตตามทันที ไม่ต้องส่ง Play ใหม่
- ส่งแอปใหม่เฉพาะตอนเปลี่ยนไอคอน ชื่อ สี หรือ targetSdk ประจำปี
- ล็อกอิน Google, แจ้งเตือน, คุกกี้ ใช้ของ Chrome ตามเว็บ · แจ้งเตือนขึ้นเป็นชื่อแอป "กินแถวนี้"
- ลิงก์เว็บลูกค้า (QR โต๊ะ ลิงก์ออเดอร์) เปิดในแอปเมื่อติดตั้งแล้ว

| ค่า | ใช้ |
|---|---|
| ชื่อแพ็กเกจ | `app.kintaewnee.customer` (เปลี่ยนไม่ได้หลังลง Play) |
| targetSdk / compileSdk | 36 (Play บังคับแอปใหม่ตั้งแต่ 31 ส.ค. 2026) · minSdk 23 |
| ไลบรารี | `com.google.androidbrowserhelper:androidbrowserhelper` |
| ไฟล์ยืนยันโดเมน | `/.well-known/assetlinks.json` บนเว็บลูกค้า (`shared/android.ts`) อ่านจาก `ANDROID_CERT_SHA256` ใน `wrangler.jsonc` |

## สร้างแอป

- ทุก PR ที่แก้ `android/` → GitHub Actions "Android build" สร้าง **APK ทดลอง** แนบไว้ในหน้า Actions (โหลดไปลงเครื่อง Android ได้เลย)
- ไฟล์สำหรับ Play: Actions → Android build → **Run workflow** ใส่ `version_code` (เพิ่มทีละ 1 ทุกครั้ง) และ `version_name` → ได้ไฟล์ `.aab` ที่เซ็นแล้ว

## ขั้นตอนที่เจ้าของต้องทำเอง (ครั้งแรก)

AI ทำแทนไม่ได้ เพราะเป็นบัญชี เงิน และกุญแจลับ — **ห้ามส่งไฟล์กุญแจหรือรหัสผ่านให้ใคร รวมถึงในแชท**

1. **สมัคร Google Play Console** ที่ play.google.com/console (ค่าสมัครครั้งเดียว 25 ดอลลาร์ ยืนยันตัวตน)
   - บัญชีส่วนตัวที่สมัครหลัง 13 พ.ย. 2023 ต้อง **ทดสอบแบบปิด (Closed testing) กับผู้ทดสอบอย่างน้อย 12 คน ต่อเนื่อง 14 วัน** ก่อนขอเปิดให้ทุกคนโหลด · บัญชีองค์กร (ต้องมี D-U-N-S) ไม่ต้อง
2. **สร้างกุญแจอัปโหลด** บนคอมของตัวเอง (ต้องมี Java):
   ```
   keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
   ตั้งรหัสผ่านที่จำได้ · **เก็บไฟล์ `upload.jks` และรหัสไว้ 2 ที่** · ห้ามใส่ใน repo (repo สาธารณะ)
3. **ใส่กุญแจใน GitHub Secrets** (repo → Settings → Secrets and variables → Actions → New repository secret):
   - `ANDROID_KEYSTORE_BASE64` = ผลของ `base64 -i upload.jks` (Mac) หรือ `base64 -w0 upload.jks` (Linux)
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (= `upload`), `ANDROID_KEY_PASSWORD`
4. **Run workflow** (ข้างบน) แล้วโหลดไฟล์ `.aab`
5. **Play Console → สร้างแอป** ชื่อ "กินแถวนี้" ภาษาไทย ประเภทแอป ฟรี → เปิด **Play App Signing** (ค่าเริ่มต้น) → อัปโหลด `.aab` ใน **Internal testing** ก่อน
6. **เอาลายนิ้วมือกุญแจ**: Play Console → Test and release → App integrity → App signing → คัดลอก **SHA-256** ทั้งของ "App signing key" และ "Upload key"
   → ใส่ใน `wrangler.jsonc` → `"ANDROID_CERT_SHA256": "AA:BB:...,CC:DD:..."` (ไม่ใช่ความลับ) → PR → merge
   → เช็กที่ `https://kin-taew-nee.kintaewnee.workers.dev/.well-known/assetlinks.json` ต้องเห็นชื่อแพ็กเกจ
   ถ้ายังไม่ตั้ง แอปจะเปิดได้แต่มีแถบที่อยู่แบบ Chrome ด้านบน
7. **กรอกข้อมูลร้านค้าใน Play**: ไอคอน 512×512 (`public/icons/icon-512.png`), ภาพหน้าจอมือถืออย่างน้อย 2 รูป, รูปหัว 1024×500, คำอธิบายสั้น/ยาว
   - นโยบายความเป็นส่วนตัว: `https://kin-taew-nee.kintaewnee.workers.dev/privacy`
   - ลิงก์ลบบัญชี: `https://kin-taew-nee.kintaewnee.workers.dev/account/delete`
   - Data safety: เก็บ ชื่อ อีเมล เบอร์โทร ตำแหน่งโดยประมาณ (ร้านส่ง) รูปสลิป ข้อความแชท · เข้ารหัสระหว่างส่ง · ผู้ใช้ขอลบได้
   - เรตเนื้อหา (แบบสอบถาม IARC) · กลุ่มเป้าหมาย 18+ หรือ 13+ (ไม่ใช่แอปสำหรับเด็ก)
   - การชำระเงิน: ค่าอาหาร (สินค้าจริง) โอนพร้อมเพย์ให้ร้าน ไม่ต้องใช้ระบบเก็บเงินของ Google Play
8. **Closed testing 14 วัน** (ถ้าเป็นบัญชีส่วนตัว) → ขอ Production access → ส่งตรวจ

## ย้ายโดเมนภายหลัง

แก้ `webHost` ใน `android/app/build.gradle` → ส่งแอปเวอร์ชันใหม่ · โดเมนใหม่ต้องตอบ `/.well-known/assetlinks.json` ด้วย (worker เดียวกันตอบให้อยู่แล้ว)
ระหว่างรอ แอปเก่ายังเปิด workers.dev ได้ เพราะที่อยู่เดิมส่งต่อไปโดเมนใหม่

## แอปร้านค้า

ยังไม่ทำ · ถ้าทำ ใช้วิธีเดียวกัน แพ็กเกจ `app.kintaewnee.shop` เปิด `kin-taew-nee-shop.kintaewnee.workers.dev/shop`
ต้องตอบ assetlinks บนเว็บร้านค้าด้วย · การเติม Token เป็นการซื้อบริการดิจิทัล อาจต้องใช้ระบบเก็บเงินของ Play — ตรวจนโยบายก่อน
