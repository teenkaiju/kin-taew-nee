# เลขเวอร์ชัน ส่งแอปขึ้นสโตร์ และบังคับอัปเดต

## เลขเวอร์ชัน

**ที่เดียวที่เก็บเลข: `versions.json`** ที่รากโปรเจกต์ · แอปละ 1 เลข ใช้ร่วมกันทุกระบบของแอปนั้น

| แอป | ใช้ที่ | ที่ตั้งโปรเจกต์ (อยู่ใน versions.json ด้วย) |
|---|---|---|
| `customer` แอปลูกค้า | iOS · Android · เว็บลูกค้า | `ios/customer/` · `android/customer/` · worker `kin-taew-nee` |
| `shop` แอปร้านค้า | iOS · Android · เว็บร้านค้า | `ios/shop/` · `android/shop/` · worker `kin-taew-nee-shop` |
| `admin` เว็บแอดมิน | เว็บอย่างเดียว | worker `kin-taew-nee-admin` |

- **เลขที่คนเห็น** `MAJOR.MINOR.PATCH` เช่น `1.4.2` · PATCH = แก้บั๊ก · MINOR = เพิ่มฟีเจอร์ · MAJOR = เปลี่ยนใหญ่ หรือแอปเก่าคุยกับ API ไม่ได้แล้ว
  ตอนนี้ทุกตัวเป็น `0.1.0` (ยังไม่ขึ้นสโตร์) · รุ่นแรกที่ส่งสโตร์แนะนำให้เป็น `1.0.0`
- **เลขบิลด์** (iOS build number · Android versionCode) สโตร์บังคับให้เพิ่มทุกครั้ง: GitHub Actions ตั้งให้ = เลขรอบ × 10 + รอบที่รันซ้ำ · ไม่ต้องจำเอง ไม่เก็บใน repo
- **เว็บ** deploy ทุกครั้งที่ merge จึงไม่มีเลขบิลด์ · แสดงเป็นเลขของแอป + commit 7 ตัว เช่น `1.4.2 (a1b2c3d)` ท้ายหน้าบัญชี (ลูกค้า) · หน้าเพิ่มเติม (ร้านค้า) · เมนูซ้าย (แอดมิน)
- **แอปมือถือ** แสดง `เวอร์ชัน 1.4.2` ในหน้าบัญชี/ตั้งค่า · Xcode ในเครื่องยังใช้เลขในโปรเจกต์ (`0.1`) ไฟล์ที่สร้างบน GitHub ใช้เลขจาก versions.json เสมอ
  (ยังไม่แก้เลขในไฟล์โปรเจกต์ Xcode เพราะเครื่อง Mac ของเจ้าของแก้ไฟล์นั้นค้างไว้ · Android อ่านจาก versions.json ทั้งในเครื่องและบน GitHub)

### ขั้นตอนปล่อยรุ่นใหม่

1. `npm run version:bump -- customer minor` (หรือ `shop`, `admin` · `major` / `minor` / `patch`) แล้วเปิด PR → merge
2. ติด tag `customer-v1.5.0` บน `main` (GitHub → Releases → Draft a new release → สร้าง tag ใหม่ · หรือ `git tag customer-v1.5.0 && git push origin customer-v1.5.0`)
   tag ต้องตรงกับเลขใน versions.json ไม่งั้นรอบนั้นหยุดและบอกว่าไม่ตรง
3. GitHub สร้างไฟล์ iOS + Android ของแอปนั้น เก็บไว้ใน **Release แบบร่าง** ชื่อเดียวกับ tag แล้วรอกดอนุมัติส่งเข้าช่องทดสอบของสโตร์
4. ทดสอบในช่องทดสอบ → ส่งตรวจในสโตร์ → ปล่อยแบบทยอย (phased / staged rollout)
5. ถ้าต้องบังคับเครื่องเก่าอัปเดต: ตั้งขั้นต่ำหลังเวอร์ชันใหม่ผ่านตรวจแล้ว (หัวข้อถัดไป)

เว็บไม่ต้องติด tag · ขยับเลขแล้ว merge = เว็บขึ้นเลขใหม่เลย

### ไฟล์แอปที่เก็บไว้

ชื่อไฟล์ = ระบบ-แอป-เวอร์ชัน-บิลด์ เช่น `ios-customer-1.5.0-b431.ipa` · `android-shop-1.5.0-b431.aab` (+ `.apk` และ `-mapping.txt` สำหรับอ่าน crash)

- รุ่นที่ติด tag: อยู่ใน GitHub Release แบบร่างของ tag นั้นถาวร (แบบร่างเห็นได้เฉพาะคนที่แก้ repo ได้) + หน้า Actions 90 วัน
- merge ธรรมดา: หน้า Actions 14 วัน
- ห้ามลบ Release ของรุ่นที่ขึ้นสโตร์แล้ว · กุญแจเซ็น Android ไม่เก็บใน GitHub (ดูด้านล่าง)

## อะไรต้องผ่านสโตร์ อะไรไม่ต้อง

- **ไม่ต้องผ่านสโตร์:** ร้าน เมนู ราคา โค้ดส่วนลด แบนเนอร์ กติกา ทุกอย่างที่แอปดึงจาก API · merge เข้า `main` แล้วขึ้นเลย
- **ต้องผ่านสโตร์:** หน้าจอใหม่ ปุ่มใหม่ โค้ดในตัวแอป (`ios/customer/`, `android/customer/`, `ios/shop/`, `android/shop/`) · ต้องสร้างเวอร์ชันใหม่ ส่งเข้าช่องทดสอบ แล้วส่งตรวจ

## บังคับอัปเดต (เวอร์ชันขั้นต่ำ)

แอดมิน → **สถานะระบบ → เวอร์ชันขั้นต่ำ** การ์ดละแอป (แอปลูกค้า · แอปร้านค้า) ตั้งได้แยก iOS / Android ไม่ต้อง deploy (มีผลภายใน 1 นาที)

- เทียบกับ **เลขที่คนเห็น** ของแอปนั้น (เลขเดียวกับใน versions.json ไม่ใช่เลขบิลด์)
- แอปลูกค้าเช็ก `GET /api/app/version` · แอปร้านค้า `GET /api/app/version/shop` (หลังบ้านพร้อมแล้ว หน้าอัปเดตในแอปร้านค้าจะเพิ่มหลังรวมหน้าจอใหม่ฝั่งลูกค้า เพราะแก้ไฟล์เดียวกัน)
- แอปเช็กตอนเปิดและทุกครั้งที่กลับเข้าแอป · เวอร์ชันในเครื่องต่ำกว่าขั้นต่ำ = ขึ้นหน้า "มีกินแถวนี้เวอร์ชันใหม่" แทนทั้งแอป มีปุ่มไปสโตร์และปุ่มลองอีกครั้ง
- ขั้นต่ำว่าง = ไม่บังคับ · ลิงก์สโตร์ว่าง = หน้าอัปเดตไม่มีปุ่มไปสโตร์ (ยังไม่ได้ลงสโตร์ แอปไม่แครช) · เน็ตหลุด = ไม่บล็อก
- ลิงก์ต้องเป็น `https://apps.apple.com/...` (iOS) และ `https://play.google.com/...` (Android)
- ใช้เมื่อ API เปลี่ยนจนแอปเก่าพัง หรือแอปเก่ามีบั๊กร้ายแรง · ปล่อยเวอร์ชันใหม่ในสโตร์ให้ผ่านตรวจก่อน แล้วค่อยขึ้นขั้นต่ำ
- โค้ด: `shared/app-version.ts`, `worker/services/app-version.ts`, iOS `ios/customer/KinTaewNee/App/AppUpdate.swift`, Android `store/AppUpdate.kt` + `ui/screens/UpdateScreen.kt`

## สร้างไฟล์แอปอัตโนมัติ (`.github/workflows/release-apps.yml`)

| เมื่อไร | ได้อะไร |
|---|---|
| merge เข้า `main` ที่แก้โฟลเดอร์ของแอปไหน | ไฟล์ release ของแอปและระบบนั้นในหน้า Actions 14 วัน (ไม่ส่งสโตร์) |
| push tag `customer-v1.2.3` / `shop-v1.2.3` | ไฟล์ของแอปนั้นทั้ง iOS + Android เก็บใน Release แบบร่าง แล้วส่งเข้า TestFlight (iOS) และ Internal testing (Android) |
| Actions → Release apps → **Run workflow** เลือกแอป | ไฟล์ของแอปนั้น · ติ๊ก upload = ส่งช่องทดสอบด้วย |
| PR ที่แก้ไฟล์นี้หรือ versions.json | ลองสร้างไฟล์ทุกแอป (ไม่ส่ง ไม่เก็บ) |

- ที่ตั้งโปรเจกต์ (โฟลเดอร์ Android, โปรเจกต์ Xcode, scheme, package) อ่านจาก versions.json · ย้ายโฟลเดอร์แอปแก้แค่ไฟล์นั้น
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

และสร้างแอปใน App Store Connect 2 แอปก่อนส่งครั้งแรก: Bundle ID `com.kintaewnee.customer` (ลูกค้า) และ `com.kintaewnee.shop` (ร้านค้า) · คีย์ชุดเดียวใช้ได้ทั้งสองแอป

**Android** (ต้องมีบัญชี Play Console 25 USD ครั้งเดียว ก่อน)

| Secret | ได้จากไหน |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | สร้างกุญแจอัปโหลดในเครื่องตัวเอง: `keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000` แล้ว `base64 -i upload.jks` · เก็บไฟล์ไว้ที่ปลอดภัย ห้ามใส่ใน repo |
| `ANDROID_KEYSTORE_PASSWORD` | รหัสผ่าน keystore ที่ตั้งตอนสร้าง |
| `ANDROID_KEY_ALIAS` | `upload` (หรือชื่อที่ตั้ง) |
| `ANDROID_KEY_PASSWORD` | รหัสผ่านกุญแจ |
| `PLAY_SERVICE_ACCOUNT_JSON` | Google Cloud → สร้าง Service account + คีย์ JSON → Play Console → Users and permissions → เชิญอีเมล service account ให้สิทธิ์ปล่อยแอป · วางทั้งไฟล์ JSON |

- สร้างแอปใน Play Console 2 แอป: `com.kintaewnee.customer` และ `com.kintaewnee.shop` · กุญแจอัปโหลดชุดเดียวใช้ได้ทั้งสองแอป (Google เก็บกุญแจเซ็นจริงของแต่ละแอปให้ผ่าน Play App Signing)
- Play Console บังคับให้อัปโหลด `.aab` **ครั้งแรกด้วยมือ** (ดาวน์โหลดจาก artifact `android-<แอป>-<เวอร์ชัน>-b<บิลด์>`) หลังจากนั้นส่งอัตโนมัติได้
- ระหว่างแอปยังไม่เคยเผยแพร่ ระบบส่งเป็น draft · พร้อมแล้วตั้ง Variable `PLAY_RELEASE_STATUS` = `completed`
- ล็อกอิน Google ในแอปตัวจริง: เพิ่ม SHA-1 ของกุญแจ **App signing** (Play Console → App integrity) ใน OAuth client แบบ Android ของแต่ละแอป
- **สำรองไฟล์ `upload.jks` และรหัสผ่าน** ไว้ 2 ที่ที่ปลอดภัย (เช่น ตัวจัดการรหัสผ่าน + ไดรฟ์ส่วนตัว) · หายแล้วต้องขอ Google เปลี่ยนกุญแจอัปโหลด ซึ่งใช้เวลาหลายวัน
