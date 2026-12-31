-- ตอบกลับและยกเลิกข้อความ (#212 #229)
-- ถามก่อนสั่ง: ชนิดข้อความ (text | unsent) รายละเอียด (รหัสข้อความที่ตอบ เข้ารหัส) และคนในร้านที่พิมพ์
ALTER TABLE ask_messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text';
ALTER TABLE ask_messages ADD COLUMN meta TEXT;
ALTER TABLE ask_messages ADD COLUMN author_id TEXT;
-- ห้องทีมงานของลูกค้า: รหัสข้อความที่ตอบ (เข้ารหัส)
ALTER TABLE team_messages ADD COLUMN meta TEXT;
