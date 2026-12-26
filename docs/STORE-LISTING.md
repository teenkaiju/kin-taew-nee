# ข้อความและคำตอบสำหรับหน้าสโตร์ (รุ่น 1.0.0)

> ร่าง 26 ธ.ค. 2569 · คัดลอกไปวางใน App Store Connect / Play Console ได้เลย · วิธีส่งแอปอยู่ที่ [RELEASE-APPS.md](RELEASE-APPS.md)

## แอปลูกค้า (`com.kintaewnee.customer`)

| ช่อง | ข้อความ |
|---|---|
| ชื่อ (30) | กินแถวนี้ |
| คำโปรย (30) | สั่งข้าวร้านหลัง มจพ |
| หมวด | Food & Drink |
| คำค้น (100 ไบต์ · อักษรไทย 1 ตัว = 3 ไบต์) | สั่งอาหาร,มจพ,ข้าว,หลังมอ,คิว |
| นโยบายความเป็นส่วนตัว | https://kin-taew-nee.kintaewnee.workers.dev/privacy |

**คำอธิบาย**

สั่งอาหารจากร้านแถวหลัง มจพ แล้วดูคิวได้จากมือถือ

- เลือกได้ 3 แบบ: รับที่ร้าน ร้านส่ง หรือสั่งจากโต๊ะ
- เห็นจำนวนคิวก่อนสั่ง
- จ่ายด้วย QR พร้อมเพย์ เงินเข้าร้านโดยตรง
- ถามร้านก่อนสั่งได้ และแชทเรื่องออเดอร์ได้
- บันทึกอาหารที่แพ้ แล้วเลือกส่งให้ร้านตอนสั่ง
- ดูสถานะออเดอร์บนหน้าจอล็อกและวิดเจ็ต

**มีอะไรใหม่:** รุ่นแรกของกินแถวนี้

## แอปร้านค้า (`com.kintaewnee.shop`)

| ช่อง | ข้อความ |
|---|---|
| ชื่อ (30) | กินแถวนี้ ร้านค้า |
| คำโปรย (30) | รับออเดอร์และจัดการร้าน |
| หมวด | Business |
| คำค้น (100 ไบต์ · อักษรไทย 1 ตัว = 3 ไบต์) | ร้านอาหาร,ออเดอร์,เมนู,มจพ |
| นโยบายความเป็นส่วนตัว | https://kin-taew-nee.kintaewnee.workers.dev/privacy |

**คำอธิบาย**

รับออเดอร์ ตรวจสลิป และจัดการร้านจาก iPhone หรือ iPad

- ออเดอร์ใหม่ขึ้นเต็มจอพร้อมเสียง
- เทียบสลิปกับยอดและ QR ให้ แล้วเตือนให้เช็กเงินเข้าก่อนรับ
- แก้เมนู ราคา ตัวเลือก และของหมด
- ปิดรับออเดอร์ชั่วคราว ตั้งวันหยุดและเวลาเปิดร้าน
- เพิ่มพนักงานหน้าร้านและพนักงานส่ง
- แชทกับลูกค้าและแอดมิน

**มีอะไรใหม่:** รุ่นแรกของแอปร้านค้า

## คำตอบเรื่องข้อมูลส่วนตัว (App Privacy)

ต้องตรงกับไฟล์ `PrivacyInfo.xcprivacy` ของแต่ละแอป · ทุกข้อใช้เพื่อให้แอปทำงาน ผูกกับบัญชี และไม่ใช้ติดตาม

| ข้อมูล | ลูกค้า | ร้านค้า |
|---|---|---|
| ชื่อ อีเมล เบอร์โทร รหัสผู้ใช้ | ✅ | ✅ |
| ข้อมูลการจ่ายเงิน (สลิป พร้อมเพย์) และประวัติการซื้อ | ✅ | ✅ |
| ตำแหน่งแม่นยำ (จุดส่ง / ที่ตั้งร้าน) | ✅ | ✅ |
| รูปภาพ ข้อความแชท และเรื่องที่แจ้งผู้ดูแล | ✅ | ✅ |
| สุขภาพ (อาหารที่แพ้) | ✅ | — |

การเข้ารหัส: ใช้แค่ HTTPS และระบบของ Apple จึงตั้ง `ITSAppUsesNonExemptEncryption = NO` ไว้แล้ว

## ข้อความถึงผู้ตรวจ (ภาษาอังกฤษ)

**Customer app**

> Kin Taew Nee lets people order food from restaurants near KMUTNB in Bangkok. Payments are for food prepared and consumed outside the app: the customer pays the restaurant directly with a Thai PromptPay QR code, then attaches the transfer slip. No digital goods are sold in this app. Browsing works without an account. Account deletion: Account > Delete account. Chat has report and block.

**Shop app**

> For restaurant owners and their staff to receive and manage food orders. A shop must be approved by our admin before it appears to customers. No digital goods are sold in this app, and it does not link to any outside purchase. The optional code on the sign-up form is an invite or promotion code for our monthly service bill; it does not unlock any app feature. Account deletion is available in the app.

ใส่บัญชีทดลองในช่อง Sign-in required ของ App Store Connect เท่านั้น **ห้ามเขียนลงไฟล์นี้** (repo สาธารณะ)

## เจ้าของต้องทำก่อนส่ง

1. สมัคร Apple Developer (99 USD/ปี) · Play Console (25 USD ครั้งเดียว) สำหรับ Android
2. ใส่กุญแจ 4 ตัวของ iOS ใน GitHub Secrets ตาม RELEASE-APPS.md
3. สร้างแอป 2 ตัวใน App Store Connect ด้วย Bundle ID ข้างบน
4. เปิด Sign in with Apple, App Groups และ Push ให้ทั้งสองแอป
5. สร้างบัญชีทดลองให้ผู้ตรวจ (ลูกค้า 1 · ร้าน 1 ที่อนุมัติแล้วและมีเมนู)
6. ให้ผู้รู้กฎหมายตรวจนโยบายและข้อตกลง
7. ตัดสินใจเรื่องร้านตัวอย่างและโหมดทดลองบนเว็บจริง: ผู้ตรวจอาจไม่ผ่านแอปที่มีแต่ร้านตัวอย่าง

ครบแล้วติด tag `customer-v1.0.0` และ `shop-v1.0.0` ระบบจะสร้างไฟล์และส่งเข้า TestFlight ให้
