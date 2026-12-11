# แอปลูกค้า iOS (SwiftUI)

แอป native ของฝั่งลูกค้า ใช้ API ตัวเดียวกับเว็บ (`https://kin-taew-nee.kintaewnee.workers.dev/api`) ผ่าน token ตาม [docs/APP-API.md](../docs/APP-API.md)

## เปิดและรันใน Xcode

1. ต้องมี Xcode 16 ขึ้นไป (iOS 17+)
2. เปิดไฟล์ `ios/KinTaewNee.xcodeproj`
3. ด้านบนเลือกเครื่องจำลอง เช่น iPhone 16
4. กด ⌘R

ไม่ต้องมีบัญชี Apple Developer สำหรับรันบนเครื่องจำลอง ถ้าจะลงเครื่องจริงให้เลือก Team ของตัวเองใน Signing & Capabilities

## ทำอะไรได้แล้ว

- หน้าแรก: ค้นหาร้าน/เมนู ตัวกรอง (รับที่ร้าน/ร้านส่ง/กินที่ร้าน, เปิดอยู่, รอไม่นาน, ใกล้ฉัน, ร้านโปรด) แบนเนอร์ รายชื่อร้าน
- หน้าร้าน: เมนูตามหมวด ตัวเลือกเมนู หมายเหตุ ตะกร้าแยกร้าน ร้านโปรด
- สั่งอาหาร: เลือกวิธีรับ หมุดส่งจากตำแหน่งปัจจุบัน โต๊ะ โค้ดส่วนลด จ่ายพร้อมเพย์หรือเป๋าตัง
- ออเดอร์: สถานะสด คิว QR พร้อมเพย์ + นับถอยหลัง แนบสลิป (อ่าน QR บนสลิปในเครื่อง) ยกเลิก แชทกับร้าน ได้รับอาหาร รีวิว
- วงล้อสุ่มร้าน/เมนู แจ้งเตือน บัญชี ข้อกำหนด โปรไฟล์

## ยังไม่ได้ตั้ง

- **เข้าสู่ระบบด้วย Google**: ต้องสร้าง OAuth client แบบ iOS ใน Google Cloud (Bundle ID `com.kintaewnee.customer`) แล้ว
  1. ใส่ Client ID ใน `KinTaewNee/App/Config.swift` (`googleIOSClientID`)
  2. ใส่ Client ID เดียวกันใน `GOOGLE_APP_CLIENT_IDS` ของ `wrangler.jsonc` (Worker `kin-taew-nee`) แล้ว deploy
  ก่อนตั้ง แอปยังดูร้านและหน้าเมนูได้ แต่สั่งอาหารไม่ได้
- **Apple / LINE**: ปุ่มมีไว้แต่ปิดอยู่ (Apple ต้องมีบัญชี Apple Developer แบบเสียเงิน)
- **แจ้งเตือนแบบ push**: ยังไม่มี ดูได้ในแท็บแจ้งเตือน
- ฟอนต์ใช้ฟอนต์ไทยของระบบ ยังไม่ได้ใส่ Noto Sans Thai

## โครงสร้าง

```
KinTaewNee/
  App/      ค่าตั้ง สี จุดเริ่มแอป
  API/      APIClient (token + ต่ออายุอัตโนมัติ), Keychain, Models
  Auth/     Session, Google sign-in (PKCE)
  Store/    ตะกร้า ร้านโปรด ตำแหน่ง
  Views/    หน้าจอทั้งหมด
```

โปรเจกต์ใช้โฟลเดอร์แบบซิงก์ของ Xcode 16 เพิ่มไฟล์ `.swift` ในโฟลเดอร์ `KinTaewNee/` ได้เลยโดยไม่ต้องแก้ `project.pbxproj`

GitHub Actions (`.github/workflows/ios.yml`) คอมไพล์แอปบน macOS ทุกครั้งที่แก้โฟลเดอร์ `ios/`
