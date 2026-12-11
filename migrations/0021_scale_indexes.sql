-- รองรับคนเยอะ: หน้าออเดอร์ร้าน (เช็กซ้ำทุกไม่กี่วินาที) อ่านเฉพาะออเดอร์ช่วงล่าสุด ไม่ไล่ทั้งประวัติร้าน
-- เพิ่ม index อย่างเดียว ไม่แก้ข้อมูล
CREATE INDEX IF NOT EXISTS idx_orders_shop_created ON orders(shop_id, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_shop_updated ON orders(shop_id, updated_at);
