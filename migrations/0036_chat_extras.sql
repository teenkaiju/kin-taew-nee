-- แชทตามแคนวาส (ผู้ใช้เลือกทำทั้ง 12 ข้อ 15 ธ.ค. 2026)
-- กำลังพิมพ์: เวลาล่าสุดที่แต่ละฝั่งพิมพ์ (อีกฝั่งเห็น "กำลังพิมพ์…" ถ้าไม่เกิน 6 วินาที)
ALTER TABLE orders ADD COLUMN typing_customer_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN typing_shop_at INTEGER NOT NULL DEFAULT 0;
-- ปิดเสียงแจ้งเตือนแชทนี้ (ยังเห็นในกล่องแจ้งเตือน แต่ไม่ส่ง Push)
ALTER TABLE orders ADD COLUMN chat_mute_customer INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN chat_mute_shop INTEGER NOT NULL DEFAULT 0;
-- ตอบอัตโนมัติเมื่อร้านปิด: เวลาที่ตอบล่าสุดในออเดอร์นี้ (ตอบไม่เกินชั่วโมงละครั้ง)
ALTER TABLE orders ADD COLUMN chat_auto_at INTEGER NOT NULL DEFAULT 0;
-- ข้อความด่วนที่ร้านตั้งเอง (JSON array สูงสุด 8 · NULL = ใช้ชุดเริ่มต้น)
ALTER TABLE shops ADD COLUMN chat_quick_replies TEXT;
-- ข้อความตอบอัตโนมัติเมื่อร้านปิด (NULL = ปิด)
ALTER TABLE shops ADD COLUMN chat_auto_reply TEXT;
