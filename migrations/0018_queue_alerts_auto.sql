-- เวลาที่ออเดอร์/คิวหน้าร้านพร้อม (ใช้คำนวณนาทีต่อออเดอร์อัตโนมัติ)
ALTER TABLE orders ADD COLUMN ready_at INTEGER;
ALTER TABLE walkin_tickets ADD COLUMN ready_at INTEGER;
-- แจ้งลูกค้าแล้วว่าใกล้ถึงคิว (แจ้งครั้งเดียว)
ALTER TABLE orders ADD COLUMN queue_alerted INTEGER NOT NULL DEFAULT 0;
-- เตือนร้านครั้งล่าสุดว่าสลิปค้างตรวจ
ALTER TABLE orders ADD COLUMN slip_reminded_at INTEGER;

-- นาทีต่อออเดอร์อัตโนมัติ: เปิดเป็นค่าเริ่มต้น ใช้เมื่อมีข้อมูลพอ (ไม่พอ = ใช้ค่าที่ร้านตั้ง)
ALTER TABLE shops ADD COLUMN queue_auto INTEGER NOT NULL DEFAULT 1;
ALTER TABLE shops ADD COLUMN queue_minutes_auto INTEGER;
ALTER TABLE shops ADD COLUMN queue_auto_at INTEGER;

-- ร้านทดลอง: เปิดนัดเวลารับไว้ให้คนลองเห็นฟีเจอร์
UPDATE shops SET slot_capacity = 3 WHERE id = 'demo-try-shop' AND slot_capacity = 0;
