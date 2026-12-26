-- ลบแชทเฉพาะฝั่งตัวเอง (เจ้าของสั่ง 26 ธ.ค. 2569): เห็นเฉพาะข้อความหลังเวลานี้ · 0 = ยังไม่เคยลบ
-- ข้อความจริงยังอยู่ อีกฝั่งยังเห็น และลบเองตามรอบเดิม
ALTER TABLE orders ADD COLUMN chat_cleared_customer INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN chat_cleared_shop INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ask_chats ADD COLUMN cleared_customer INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ask_chats ADD COLUMN cleared_shop INTEGER NOT NULL DEFAULT 0;
