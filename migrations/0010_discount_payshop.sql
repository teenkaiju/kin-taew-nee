-- โค้ดส่วนลดของร้าน (ร้านสร้างเอง ส่วนลดออกจากเงินของร้าน) · จ่ายตรงกับร้านผ่านเป๋าตัง

CREATE TABLE discount_codes (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  code TEXT NOT NULL,                      -- ตัวพิมพ์ใหญ่ A-Z 0-9 (ลูกค้าพิมพ์เล็กก็ได้)
  kind TEXT NOT NULL CHECK (kind IN ('baht', 'percent')),
  value INTEGER NOT NULL CHECK (value > 0), -- baht = สตางค์, percent = 1..100
  min_order INTEGER NOT NULL DEFAULT 0,     -- สตางค์ (ค่าอาหาร ไม่รวมค่าส่ง)
  max_discount INTEGER,                     -- สตางค์ (เฉพาะ percent) NULL = ไม่จำกัด
  total_limit INTEGER,                      -- จำนวนสิทธิ์ทั้งหมด NULL = ไม่จำกัด
  per_user_limit INTEGER,                   -- 1 คนใช้ได้กี่ครั้ง NULL = ไม่จำกัด
  audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'new')),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER,                          -- NULL = ไม่มีวันหมด
  show_public INTEGER NOT NULL DEFAULT 1,   -- แสดงในหน้าโปรของร้าน
  active INTEGER NOT NULL DEFAULT 1,
  admin_suspended_at INTEGER,               -- แอดมินระงับ (ใช้ผิดปกติ) ร้านเปิดเองไม่ได้จนกว่าแอดมินยกเลิก
  admin_suspend_reason TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (shop_id, code)
);
CREATE INDEX idx_discount_codes_shop ON discount_codes(shop_id, active);

-- ส่วนลดที่ใช้ในออเดอร์ (สำเนาโค้ดไว้ ร้านแก้/ปิดโค้ดทีหลังออเดอร์เดิมไม่เปลี่ยน)
ALTER TABLE orders ADD COLUMN discount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN discount_code_id TEXT;
ALTER TABLE orders ADD COLUMN discount_code TEXT;
CREATE INDEX idx_orders_discount_code ON orders(discount_code_id);

-- จ่ายตรงกับร้าน (เป๋าตัง/สิทธิรัฐ): ลูกค้าสแกน QR ถุงเงินของร้าน ร้านเช็กยอดในแอปถุงเงินแล้วกดยืนยัน
-- เปิดได้เฉพาะรับที่ร้าน/กินที่ร้าน (ร้านส่งปิดไว้ก่อน ขึ้นกับกติกาแต่ละรอบของโครงการ)
ALTER TABLE orders ADD COLUMN pay_method TEXT NOT NULL DEFAULT 'promptpay';
ALTER TABLE orders ADD COLUMN paid_claimed_at INTEGER;
ALTER TABLE shops ADD COLUMN payshop_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN payshop_pickup INTEGER NOT NULL DEFAULT 1;
ALTER TABLE shops ADD COLUMN payshop_dinein INTEGER NOT NULL DEFAULT 1;
ALTER TABLE shops ADD COLUMN payshop_qr_key TEXT;
