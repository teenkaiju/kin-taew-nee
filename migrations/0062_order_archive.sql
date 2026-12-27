-- คลังออเดอร์เก่า (เจ้าของสั่ง 28 ธ.ค. 2569): รายละเอียดของออเดอร์ที่จบเกิน 90 วัน 1 ออเดอร์ต่อ 1 แถว
-- ตัวออเดอร์ (เลข ร้าน ลูกค้า วันที่ ยอด สถานะ โค้ด) อยู่ใน orders ต่อ เพราะยังใช้นับสิทธิ์โค้ดและรายงานยอดขาย
CREATE TABLE order_archive (
  order_id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  month TEXT NOT NULL,      -- YYYY-MM เวลาไทย ของวันที่สั่ง
  item_count INTEGER NOT NULL,
  amount INTEGER NOT NULL,  -- ผลรวม qty × price (สตางค์) ใช้เทียบก่อนลบ
  detail TEXT NOT NULL,     -- JSON { items, extras }
  archived_at INTEGER NOT NULL
);
CREATE INDEX idx_order_archive_shop ON order_archive(shop_id, month);

-- ย้ายแล้วเมื่อไร และสรุปรายการอาหารไว้โชว์กับค้นในหน้าประวัติโดยไม่ต้องเปิดคลัง
ALTER TABLE orders ADD COLUMN archived_at INTEGER;
ALTER TABLE orders ADD COLUMN items_text TEXT;
ALTER TABLE orders ADD COLUMN items_count INTEGER;
