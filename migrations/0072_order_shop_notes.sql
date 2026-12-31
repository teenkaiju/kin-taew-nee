-- หมายเหตุที่ร้านใส่ในออเดอร์จากแชท (#213) · แยกจาก order_items.note ที่ลูกค้าเขียนตอนสั่ง · item_id ว่าง = ทั้งออเดอร์
-- body เข้ารหัสก่อนจัดเก็บ (ข้อความมาจากแชท)
CREATE TABLE order_shop_notes (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  item_id TEXT,
  body TEXT NOT NULL,
  author_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_order_shop_notes ON order_shop_notes(order_id);
