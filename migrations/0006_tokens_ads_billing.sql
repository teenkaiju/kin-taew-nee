-- Token (1 token = 1 บาท), โฆษณา, ค่าแพลตฟอร์มรายเดือน

-- ตั้งค่าระดับแพลตฟอร์ม (แอดมินแก้ได้ในแอป)
CREATE TABLE platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO platform_settings (key, value) VALUES
  ('topup_promptpay_id', ''),      -- พร้อมเพย์ที่รับเงินเติม token (ว่าง = ยังเติมไม่ได้)
  ('topup_promptpay_name', ''),
  ('cpc_price', '2'),              -- token ต่อคลิกโฆษณาค้นหา
  ('banner_price', '300'),         -- token ต่อแบนเนอร์ 7 วัน
  ('banner_slots', '5'),
  ('fee_grace_days', '7');

-- ยอดคงเหลือเก็บไว้ที่ร้าน (อัปเดตพร้อมสมุดบัญชีใน transaction เดียวกันเสมอ)
ALTER TABLE shops ADD COLUMN token_balance INTEGER NOT NULL DEFAULT 0;
-- ค่าแพลตฟอร์มค้างเกินกำหนด → ซ่อนจากหน้าแรก/ค้นหา (เข้าลิงก์ร้านตรงยังได้)
ALTER TABLE shops ADD COLUMN fee_overdue INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_ledger_ref ON token_ledger(kind, ref);

-- คำขอเติม token
CREATE TABLE token_topups (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  amount INTEGER NOT NULL,
  qr_payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'awaiting_slip' CHECK (status IN ('awaiting_slip', 'pending', 'approved', 'rejected', 'cancelled')),
  slip_key TEXT,
  slip_trans_ref TEXT,
  check_result TEXT,
  admin_note TEXT,
  created_at INTEGER NOT NULL,
  slip_uploaded_at INTEGER,
  decided_at INTEGER
);
CREATE INDEX idx_topups_status ON token_topups(status, created_at);
CREATE INDEX idx_topups_shop ON token_topups(shop_id, created_at);

-- โฆษณาดันอันดับค้นหา (คิดตามคลิก)
CREATE TABLE ad_search (
  shop_id TEXT PRIMARY KEY REFERENCES shops(id),
  active INTEGER NOT NULL DEFAULT 0,
  daily_budget INTEGER NOT NULL DEFAULT 20,
  updated_at INTEGER NOT NULL
);
-- 1 คลิกนับเงิน 1 ครั้งต่อผู้ชม ต่อร้าน ต่อวัน
CREATE TABLE ad_clicks (
  shop_id TEXT NOT NULL REFERENCES shops(id),
  viewer TEXT NOT NULL,
  day TEXT NOT NULL,
  cost INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (shop_id, viewer, day)
);
CREATE INDEX idx_ad_clicks_day ON ad_clicks(shop_id, day);

-- แบนเนอร์หน้าแรก (เหมา 7 วัน)
CREATE TABLE ad_banners (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  image_key TEXT NOT NULL,
  price INTEGER NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_banners_time ON ad_banners(status, ends_at);

-- ค่าแพลตฟอร์มรายเดือน (เดือนตามเวลาไทย)
CREATE TABLE platform_fees (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  month TEXT NOT NULL,             -- 'YYYY-MM'
  completed_orders INTEGER NOT NULL,
  tier INTEGER NOT NULL,           -- 0 = เดือนแรกของร้านใหม่
  fee INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid', 'overdue', 'waived')),
  due_at INTEGER NOT NULL,
  paid_at INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (shop_id, month)
);
CREATE INDEX idx_fees_status ON platform_fees(status);
