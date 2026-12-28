-- ตรงกับ migrations/0070: ใครในร้านเป็นคนพิมพ์ข้อความ
ALTER TABLE order_messages ADD COLUMN author_id TEXT;
