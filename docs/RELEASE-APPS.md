# ส่งแอปขึ้นสโตร์และบังคับอัปเดต

## อะไรต้องผ่านสโตร์ อะไรไม่ต้อง

- **ไม่ต้องผ่านสโตร์:** ร้าน เมนู ราคา โค้ดส่วนลด แบนเนอร์ กติกา ทุกอย่างที่แอปดึงจาก API · merge เข้า `main` แล้วขึ้นเลย
- **ต้องผ่านสโตร์:** หน้าจอใหม่ ปุ่มใหม่ โค้ดในตัวแอป (`ios/`, `android-native/`) · ต้องสร้างเวอร์ชันใหม่ ส่งเข้าช่องทดสอบ แล้วส่งตรวจ

## บังคับอัปเดต (เวอร์ชันขั้นต่ำ)

แอดมิน → **สถานะระบบ → เวอร์ชันแอปขั้นต่ำ** ตั้งได้แยก iOS / Android ไม่ต้อง deploy (มีผลภายใน 1 นาที)

- แอปเช็ก `GET /api/app/version` ตอนเปิดและทุกครั้งที่กลับเข้าแอป · เวอร์ชันในเครื่องต่ำกว่าขั้นต่ำ = ขึ้นหน้า "มีกินแถวนี้เวอร์ชันใหม่" แทนทั้งแอป มีปุ่มไปสโตร์และปุ่มลองอีกครั้ง
- ขั้นต่ำว่าง = ไม่บังคับ · ลิงก์สโตร์ว่าง = หน้าอัปเดตไม่มีปุ่มไปสโตร์ (ยังไม่ได้ลงสโตร์ แอปไม่แครช) · เน็ตหลุด = ไม่บล็อก
- ลิงก์ต้องเป็น `https://apps.apple.com/...` (iOS) และ `https://play.google.com/...` (Android)
- ใช้เมื่อ API เปลี่ยนจนแอปเก่าพัง หรือแอปเก่ามีบั๊กร้ายแรง · ปล่อยเวอร์ชันใหม่ในสโตร์ให้ผ่านตรวจก่อน แล้วค่อยขึ้นขั้นต่ำ
- โค้ด: `shared/app-version.ts`, `worker/services/app-version.ts`, iOS `ios/KinTaewNee/App/AppUpdate.swift`, Android `store/AppUpdate.kt` + `ui/screens/UpdateScreen.kt`

## สร้างไฟล์แอปอัตโนมัติ (`.github/workflows/release-apps.yml`)

| เมื่อไร | ได้อะไร |
|---|---|
| merge เข้า `main` ที่แก้ `ios/` หรือ `android-native/` | ไฟล์ release ไว้ดาวน์โหลดในหน้า Actions (ไม่ส่งสโตร์) |
| push tag `app-v1.2.3` หรือ Actions → Release apps → **Run workflow** ใส่เวอร์ชัน | ไฟล์เวอร์ชัน 1.2.3 แล้วส่งเข้า TestFlight (iOS) และ Internal testing (Android) |

- เลขบิลด์ (iOS build number / Android versionCode) เพิ่มเองทุกครั้งจากเลขรอบของ GitHub Actions
- ยังไม่มี secrets = ข้ามขั้นที่ต้องใช้ ไม่ fail และหน้าสรุปของรอบนั้นบอกว่าขาดอะไร
- จากช่องทดสอบไปถึงผู้ใช้จริง: กดส่งตรวจใน App Store Connect / Play Console เอง (Apple ปกติ 1–2 วัน · Google ไม่กี่ชั่วโมงถึง 2 วัน)

### ให้ต้องกดอนุมัติก่อนส่งสโตร์

GitHub → Settings → Environments → `app-stores` (รอบแรกที่ส่งจะสร้างให้เอง หรือสร้างเองก่อนก็ได้) → ติ๊ก **Required reviewers** ใส่ชื่อตัวเอง
จากนั้นทุกครั้งที่จะส่งสโตร์ GitHub จะรอให้กด **Approve** ในหน้า Actions ก่อน

### สิ่งที่เจ้าของต้องเตรียม (ใส่ใน GitHub → Settings → Secrets and variables → Actions)

**iOS** (ต้องมี Apple Developer Program 99 USD/ปี ก่อน)

| Secret | ได้จากไหน |
|---|---|
| `APPLE_TEAM_ID` | developer.apple.com → Membership → Team ID |
| `ASC_KEY_ID` | App Store Connect → Users and Access → Integrations → App Store Connect API → สร้างคีย์ บทบาท **Admin** (ให้เซ็นแอปและสร้าง profile เองได้) |
| `ASC_ISSUER_ID` | หน้าเดียวกัน (Issuer ID ด้านบน) |
| `ASC_KEY_P8` | ไฟล์ `AuthKey_XXXX.p8` ที่ดาวน์โหลดได้ครั้งเดียว · วางทั้งไฟล์ (รวมบรรทัด BEGIN/END) |

และสร้างแอปใน App Store Connect ด้วย Bundle ID `com.kintaewnee.customer` ก่อนส่งครั้งแรก

**Android** (ต้องมีบัญชี Play Console 25 USD ครั้งเดียว ก่อน)

| Secret | ได้จากไหน |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | สร้างกุญแจอัปโหลดในเครื่องตัวเอง: `keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000` แล้ว `base64 -i upload.jks` · เก็บไฟล์ไว้ที่ปลอดภัย ห้ามใส่ใน repo |
| `ANDROID_KEYSTORE_PASSWORD` | รหัสผ่าน keystore ที่ตั้งตอนสร้าง |
| `ANDROID_KEY_ALIAS` | `upload` (หรือชื่อที่ตั้ง) |
| `ANDROID_KEY_PASSWORD` | รหัสผ่านกุญแจ |
| `PLAY_SERVICE_ACCOUNT_JSON` | Google Cloud → สร้าง Service account + คีย์ JSON → Play Console → Users and permissions → เชิญอีเมล service account ให้สิทธิ์ปล่อยแอป · วางทั้งไฟล์ JSON |

- Play Console บังคับให้อัปโหลด `.aab` **ครั้งแรกด้วยมือ** (ดาวน์โหลดจาก artifact `android-release`) หลังจากนั้นส่งอัตโนมัติได้
- ระหว่างแอปยังไม่เคยเผยแพร่ ระบบส่งเป็น draft · พร้อมแล้วตั้ง Variable `PLAY_RELEASE_STATUS` = `completed`
- ล็อกอิน Google ในแอปตัวจริง: เพิ่ม SHA-1 ของกุญแจ **App signing** (Play Console → App integrity) ใน OAuth client แบบ Android
