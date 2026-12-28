-- แชทออเดอร์: ใครในร้านเป็นคนพิมพ์ และคนส่งอ่านถึงไหน (แยกจากหน้าร้าน)
ALTER TABLE order_messages ADD COLUMN author_id TEXT;
ALTER TABLE orders ADD COLUMN chat_seen_courier INTEGER;
-- งานที่ส่งอยู่ตอนอัปเดต: ข้อความเก่าที่ร้านอ่านแล้วไม่ขึ้นเป็นข้อความใหม่ของคนส่ง
UPDATE orders SET chat_seen_courier = COALESCE(chat_seen_shop, 0) WHERE courier_id IS NOT NULL AND status IN ('preparing', 'delivering');
