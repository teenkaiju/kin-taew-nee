-- รูปตอนส่งถึง: รหัสข้อความรูปในแชทออเดอร์ (order_messages.id) · ไฟล์และข้อความลบพร้อมแชท 24 ชม. หลังออเดอร์จบ
ALTER TABLE orders ADD COLUMN delivered_photo TEXT;
