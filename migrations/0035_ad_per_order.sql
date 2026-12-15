-- โฆษณาในรายการร้าน: เปลี่ยนจากคิดต่อคลิก เป็นคิดต่อออเดอร์ที่สั่งจากการ์ดโฆษณาแล้วสำเร็จ (ผู้ใช้เลือก 15 ธ.ค. 2026: 2 Token ต่อออเดอร์)
-- orders.from_ad = 1 เมื่อลูกค้ากดการ์ดโฆษณาแล้วสั่ง (ร้านอยู่ในโฆษณาตอนสั่ง)
ALTER TABLE orders ADD COLUMN from_ad INTEGER NOT NULL DEFAULT 0;

-- ออเดอร์จากโฆษณาที่คิดเงินแล้ว: 1 ออเดอร์คิดครั้งเดียว · ใช้รวมยอดต่อวันเทียบงบ
CREATE TABLE IF NOT EXISTS ad_orders (
  order_id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  day TEXT NOT NULL,
  cost INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ad_orders_day ON ad_orders(shop_id, day);

INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('ad_order_price', '2');
