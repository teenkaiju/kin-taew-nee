-- คนส่งกด "เรียกลูกค้ามารับ" เมื่อถึงจุดส่ง · สถานะออเดอร์ยังเป็นกำลังไปส่งจนกว่าจะกดส่งถึงแล้ว
ALTER TABLE orders ADD COLUMN arrived_at INTEGER;
