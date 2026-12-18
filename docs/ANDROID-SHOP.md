# แอปร้านค้า Android (Play Store)

แอปอยู่ในโฟลเดอร์ `android-shop/` เป็น **Trusted Web Activity (TWA)** เปิดเว็บร้านค้า
`https://kin-taew-nee-shop.kintaewnee.workers.dev/shop` เต็มจอผ่าน Chrome ในเครื่อง ไม่มีโค้ดหน้าจอของตัวเอง
(แอปลูกค้าเป็นแอป Kotlin เต็มตัวใน `android-native/` คนละแอปกัน)

- แก้เว็บร้านค้า (merge เข้า `main`) = แอปอัปเดตตามทันที ไม่ต้องส่ง Play ใหม่
- ส่งแอปใหม่เฉพาะตอนเปลี่ยนไอคอน ชื่อ สี ที่อยู่เว็บ หรือ targetSdk ประจำปี
- ล็อกอิน Google คุกกี้ และแจ้งเตือนใช้ของ Chrome เหมือนเว็บร้าน · แจ้งเตือนขึ้นเป็นชื่อแอป "กินแถวนี้ ร้านค้า"
- ลิงก์ `/shop/...` ของเว็บร้านค้าเปิดในแอปเมื่อติดตั้งแล้ว · หมุนจอแนวนอนได้ (แท็บเล็ตหน้าร้าน)

| ค่า | ใช้ |
|---|---|
| ชื่อแพ็กเกจ | `com.kintaewnee.shop` (เปลี่ยนไม่ได้หลังลง Play) |
| ชื่อแอป / สี | กินแถวนี้ ร้านค้า · `#7C2D12` · ไอคอนจาก `public/icons/shop/` |
| targetSdk / compileSdk | 36 · minSdk 23 |
| ไลบรารี | `com.google.androidbrowserhelper:androidbrowserhelper` |
| ไฟล์ยืนยันโดเมน | `/.well-known/assetlinks.json` บนเว็บร้านค้า (`worker/edge.ts` + `shared/android.ts`) อ่าน `ANDROID_CERT_SHA256` ใน `wrangler.shop.jsonc` |

## สร้างไฟล์แอป

- ทุก PR ที่แก้ `android-shop/` → GitHub Actions "Android shop app" สร้าง **APK ทดลอง** แนบไว้ (โหลดไปลงมือถือ Android ได้เลย)
- ไฟล์สำหรับ Play: Actions → Android shop app → **Run workflow** ใส่ `version_code` (เพิ่มทีละ 1) และ `version_name` → อนุมัติ environment `app-stores` → ได้ `.aab` ที่เซ็นแล้ว
- ใช้กุญแจอัปโหลดชุดเดียวกับแอปลูกค้า (secrets `ANDROID_KEYSTORE_*` ดู `docs/RELEASE-APPS.md`) ไม่ต้องสร้างใหม่

## ขั้นตอนที่เจ้าของต้องทำ (ครั้งแรก)

**ห้ามส่งไฟล์กุญแจหรือรหัสผ่านให้ใคร รวมถึงในแชท**

1. Play Console → **สร้างแอปใหม่** "กินแถวนี้ ร้านค้า" (คนละแอปกับแอปลูกค้า บัญชีเดียวกัน) → อัปโหลด `.aab` ใน Internal testing
2. Play Console → Test and release → App integrity → App signing → คัดลอก **SHA-256** ของ "App signing key" และ "Upload key"
   → ใส่ใน `wrangler.shop.jsonc` → `"ANDROID_CERT_SHA256": "AA:BB:...,CC:DD:..."` (ไม่ใช่ความลับ) → PR → merge
   → เช็กที่ `https://kin-taew-nee-shop.kintaewnee.workers.dev/.well-known/assetlinks.json` ต้องเห็น `com.kintaewnee.shop`
   ถ้ายังไม่ตั้ง แอปเปิดได้แต่มีแถบที่อยู่แบบ Chrome ด้านบน
3. ข้อมูลร้านค้าใน Play: ไอคอน 512×512 (`public/icons/shop/icon-512.png`), ภาพหน้าจออย่างน้อย 2 รูป, รูปหัว 1024×500
   - นโยบายความเป็นส่วนตัว: `https://kin-taew-nee.kintaewnee.workers.dev/privacy`
   - ลบบัญชี: `https://kin-taew-nee.kintaewnee.workers.dev/account/delete`
   - Data safety: ชื่อ อีเมล เบอร์โทรร้าน ตำแหน่งร้าน เลขพร้อมเพย์ รูปเมนู/สลิป ข้อความแชท · เข้ารหัสระหว่างส่ง · ขอลบได้
   - กลุ่มเป้าหมาย 18+ (เจ้าของร้าน/พนักงาน)
4. บัญชีนักพัฒนาส่วนตัว: ทดสอบแบบปิดกับผู้ทดสอบ 12 คนขึ้นไปต่อเนื่อง 14 วัน ก่อนขอเปิดให้ทุกคนโหลด (นับแยกต่อแอป)

## เรื่องที่ต้องตัดสินใจก่อนส่ง Play

- **เติม Token ในแอป:** Token ใช้จ่ายค่าแพลตฟอร์มและโฆษณาในแอป Google อาจถือเป็นบริการดิจิทัลที่ต้องจ่ายผ่าน Google Play Billing (หัก 15–30%)
  ทางเลือก: (ก) ซ่อนปุ่มเติม Token เมื่อเปิดในแอป ให้เติมผ่านเว็บแทน (ข) ใช้ Play Billing · ยังไม่ได้ทำ ต้องถามเจ้าของ (กฎใน PRODUCT-RULES)
- **ย้ายโดเมน:** เมื่อ `shared/site-config.ts` มี `customDomain` แก้ `webHost` ใน `android-shop/app/build.gradle` แล้วส่งแอปเวอร์ชันใหม่ · โดเมนใหม่ตอบ assetlinks ได้เองจาก worker เดียวกัน
