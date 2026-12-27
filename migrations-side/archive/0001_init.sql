-- สร้างจาก scripts/side-schema.mjs · ตารางเดียวกับฐานหลัก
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
