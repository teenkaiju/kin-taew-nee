# สำหรับ AI ที่ทำงานใน repo นี้

อ่าน `docs/HANDOFF.md` ก่อนเสมอ แล้วตาม `docs/ARCHITECTURE.md` และ `docs/PRODUCT-RULES.md`

- ตอบผู้ใช้เป็นภาษาไทย กระชับ · ข้อความใน UI เป็นภาษาไทย ชื่อตัวแปรภาษาอังกฤษ
- ทำงานใน branch แล้วเปิด PR · ห้าม push เข้า `main` ตรง (main = เว็บจริง)
- รัน `npm run check` ก่อน push · เงินเป็นสตางค์ (ออเดอร์) / token เป็นจำนวนเต็ม
- เปลี่ยน DB ผ่าน migration ใหม่เท่านั้น · ห้ามเปลี่ยนกฎใน PRODUCT-RULES โดยไม่ถาม
- ห้ามใส่ความลับใน repo (repo สาธารณะ) · ห้ามพิมพ์รหัส/รหัสผ่านลงเว็บแทนผู้ใช้
- จบงานที่เปลี่ยนสถานะสำคัญ: อัปเดตส่วน "สถานะตอนนี้" ใน `docs/HANDOFF.md` และ `docs/BACKLOG.md`
- ฟีเจอร์ฝั่งลูกค้ามี 3 ตัว (เว็บ `src/`, iOS `ios/customer/`, Android `android/customer/`): เพิ่มหรือเปลี่ยนฟีเจอร์ให้แก้ `FEATURES.md` ในงานเดียวกัน และทำให้ครบทั้ง 3 ตัว · ทำไม่ครบให้ใส่ ❌/⚠️ พร้อมเหตุผลในช่องหมายเหตุ (`npm run features:check` เช็กให้)
- ฝั่งร้านค้าก็มี 3 ตัว (เว็บ `src/features/shop/`, iOS `ios/shop/`, Android `android/shop/`): ใช้กติกาเดียวกันกับ `FEATURES-SHOP.md` · ในแอปห้ามมีปุ่ม ข้อความ หรือลิงก์พาไปเติม Token
