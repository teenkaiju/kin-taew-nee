-- หน้าบัญชีใหม่ + ชวนเพื่อน + โอนคืนร้าน + แจ้งปัญหาออเดอร์ (ผู้ใช้ตัดสินใจ 15–16 ธ.ค. 2026)

-- ลูกค้า: รหัสชวนเพื่อน · ข้อมูลการกิน (JSON) · ตั้งค่าแจ้งเตือน (JSON: หมวดที่ปิด)
ALTER TABLE users ADD COLUMN invite_code TEXT;
ALTER TABLE users ADD COLUMN diet_json TEXT;
ALTER TABLE users ADD COLUMN notify_prefs TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_invite_code ON users (invite_code) WHERE invite_code IS NOT NULL;

-- ออเดอร์: ส่วนลดที่แพลตฟอร์มออกให้ (ต้องโอนคืนร้าน) · ข้อมูลการกินที่ลูกค้าเลือกส่งให้ร้าน
ALTER TABLE orders ADD COLUMN platform_discount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN platform_code_id TEXT;
ALTER TABLE orders ADD COLUMN invited_by TEXT;
ALTER TABLE orders ADD COLUMN diet_note TEXT;
ALTER TABLE orders ADD COLUMN payback_id TEXT;
CREATE INDEX IF NOT EXISTS idx_orders_platform_due ON orders (shop_id, created_at) WHERE platform_discount > 0 AND payback_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_orders_invited_by ON orders (invited_by) WHERE invited_by IS NOT NULL;

-- โค้ดของแพลตฟอร์ม (ใช้ได้ทุกร้าน ครั้งเดียว): รางวัลชวนเพื่อน / โค้ดที่แอดมินแจก
CREATE TABLE IF NOT EXISTS platform_codes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,              -- invite_reward | admin
  owner_user_id TEXT REFERENCES users(id),
  amount INTEGER NOT NULL,         -- สตางค์
  min_order INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  source_order_id TEXT,            -- ออเดอร์ของเพื่อนที่ทำให้ได้รางวัล (กันออกซ้ำ)
  used_order_id TEXT,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_platform_codes_owner ON platform_codes (owner_user_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_platform_codes_source ON platform_codes (source_order_id) WHERE source_order_id IS NOT NULL;

-- รอบโอนคืนร้าน (แอดมินบันทึกทีละร้าน พร้อมเลขอ้างอิงสลิป)
CREATE TABLE IF NOT EXISTS paybacks (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  amount INTEGER NOT NULL,
  order_count INTEGER NOT NULL,
  cutoff_at INTEGER NOT NULL,      -- ออเดอร์ก่อนเวลานี้ (เที่ยงคืนไทย)
  slip_ref TEXT NOT NULL,
  paid_by TEXT NOT NULL REFERENCES users(id),
  paid_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_paybacks_shop ON paybacks (shop_id, paid_at);

-- แจ้งปัญหาออเดอร์: ส่งถึงร้านก่อน · ร้านเงียบเกิน 24 ชม. → ทีมงาน
CREATE TABLE IF NOT EXISTS order_problems (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  customer_id TEXT NOT NULL REFERENCES users(id),
  shop_id TEXT NOT NULL REFERENCES shops(id),
  category TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open', -- open | escalated | following | closed
  created_at INTEGER NOT NULL,
  shop_replied_at INTEGER,
  reminded INTEGER NOT NULL DEFAULT 0, -- 0 ยังไม่เตือน · 1 เตือน 1 ชม. · 2 เตือน 12 ชม.
  shop_flagged INTEGER NOT NULL DEFAULT 0, -- ทีมงานใส่ธงร้านจากเรื่องนี้
  escalated_at INTEGER,
  closed_at INTEGER,
  closed_by TEXT,
  admin_note TEXT
);
CREATE INDEX IF NOT EXISTS idx_order_problems_status ON order_problems (status, created_at);
CREATE INDEX IF NOT EXISTS idx_order_problems_order ON order_problems (order_id);
CREATE INDEX IF NOT EXISTS idx_order_problems_shop ON order_problems (shop_id, created_at);

-- ที่อยู่ที่บันทึกไว้ (สูงสุด 10)
CREATE TABLE IF NOT EXISTS saved_addresses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  label TEXT NOT NULL,
  note TEXT,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_saved_addresses_user ON saved_addresses (user_id, created_at);

-- เมนูโปรด
CREATE TABLE IF NOT EXISTS favorite_menus (
  user_id TEXT NOT NULL REFERENCES users(id),
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, menu_item_id)
);

-- โค้ดร้านที่ลูกค้าเก็บไว้ในหน้า "โค้ดส่วนลดของฉัน"
CREATE TABLE IF NOT EXISTS saved_codes (
  user_id TEXT NOT NULL REFERENCES users(id),
  code_id TEXT NOT NULL REFERENCES discount_codes(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, code_id)
);

-- รีวิว: แก้ไขได้ 7 วัน
ALTER TABLE reviews ADD COLUMN edited_at INTEGER;

-- ชวนเพื่อน: ปิดไว้ก่อน ยอดยังไม่ตั้ง (แอดมินตั้งเอง)
INSERT OR IGNORE INTO platform_settings (key, value) VALUES
  ('invite_enabled', '0'),
  ('invite_friend_amount', '0'),
  ('invite_reward_amount', '0'),
  ('invite_min_order', '0'),
  ('invite_reward_days', '30'),
  ('invite_max_per_month', '10'),
  ('invite_monthly_budget', '0');
