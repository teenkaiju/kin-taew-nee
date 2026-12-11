-- โปรโมชันของร้าน: ชุดคอมโบ ลดราคาเมนู ซื้อครบลด ซื้อ 1 แถม 1 (เพิ่มอย่างเดียว ไม่แก้ข้อมูลเดิม)
CREATE TABLE promotions (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('combo', 'item', 'spend', 'bogo')),
  config TEXT NOT NULL,
  schedule TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX idx_promotions_shop ON promotions(shop_id, deleted_at, active);

-- ส่วนลดจากโปร (ไม่รวมโค้ดส่วนลด) และชื่อโปรที่ใช้ เก็บไว้แสดงในออเดอร์
ALTER TABLE orders ADD COLUMN promo_discount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN promo_text TEXT;
