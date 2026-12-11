-- ระบบเข้าสู่ระบบใหม่: ชื่อเล่น ที่ส่งประจำ การยอมรับข้อกำหนด (ลูกค้า/ร้าน) รับข่าวโปร
-- บัญชีทดลองและร้านทดลอง (แยกจากร้านและออเดอร์จริง) · ช่องทางที่ใช้เข้าสู่ระบบของแต่ละ session
-- เพิ่มคอลัมน์อย่างเดียว ไม่ลบและไม่แก้ข้อมูลผู้ใช้เดิม
ALTER TABLE users ADD COLUMN nickname TEXT;
ALTER TABLE users ADD COLUMN home_note TEXT;
ALTER TABLE users ADD COLUMN terms_version TEXT;
ALTER TABLE users ADD COLUMN terms_at INTEGER;
ALTER TABLE users ADD COLUMN shop_terms_version TEXT;
ALTER TABLE users ADD COLUMN shop_terms_at INTEGER;
ALTER TABLE users ADD COLUMN promo_opt_in INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN suspend_note TEXT;
-- google | line | dev | demo | suspended (session สั้น ๆ ให้หน้า "บัญชีถูกระงับ" อ่านเหตุผล) · session เก่าเป็น NULL
ALTER TABLE sessions ADD COLUMN via TEXT;
-- 1 = ร้านทดลอง: ไม่ขึ้นในรายการร้าน รับออเดอร์จากบัญชีทดลองเท่านั้น
ALTER TABLE shops ADD COLUMN demo_only INTEGER NOT NULL DEFAULT 0;
-- ใครเอาพนักงานออกจากร้าน: owner = เจ้าของร้านเอาออก (หน้าร้านแจ้งพนักงานคนนั้น) · self = ออกเอง
ALTER TABLE shop_staff ADD COLUMN removed_by TEXT;
