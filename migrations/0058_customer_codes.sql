-- โค้ดที่แอดมินแจกลูกค้าทุกคน (platform_codes kind 'admin' ไม่มีเจ้าของ): ใช้ได้กี่คน และเปิดปิดได้
-- โค้ดรางวัลชวนเพื่อนเดิมไม่เปลี่ยน (max_uses NULL = ใช้ได้ครั้งเดียว)
ALTER TABLE platform_codes ADD COLUMN max_uses INTEGER;
ALTER TABLE platform_codes ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS idx_orders_platform_code ON orders (platform_code_id) WHERE platform_code_id IS NOT NULL;
-- โค้ดที่ใช้ได้เฉพาะบางร้าน (ไม่มีแถว = ใช้ได้ทุกร้าน)
CREATE TABLE IF NOT EXISTS platform_code_shops (
  code_id TEXT NOT NULL REFERENCES platform_codes(id),
  shop_id TEXT NOT NULL REFERENCES shops(id),
  PRIMARY KEY (code_id, shop_id)
);
