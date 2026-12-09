-- กินแถวนี้: schema เริ่มต้น
-- เงินทุกช่องเก็บเป็น "สตางค์" (integer) เพื่อกันปัญหาทศนิยม

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  phone TEXT,
  phone_verified_at INTEGER,
  verify_mode INTEGER NOT NULL DEFAULT 0, -- 1 = ร้านต้องยืนยันสลิปเองทุกครั้ง (โดนตั้งธง)
  clean_orders_since_flag INTEGER NOT NULL DEFAULT 0,
  suspended_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE shops (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  promptpay_id TEXT NOT NULL,
  promptpay_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'changes_requested', 'rejected')),
  admin_note TEXT,
  is_open INTEGER NOT NULL DEFAULT 0,
  accept_pickup INTEGER NOT NULL DEFAULT 1,
  accept_delivery INTEGER NOT NULL DEFAULT 0,
  accept_dinein INTEGER NOT NULL DEFAULT 0,
  delivery_config TEXT NOT NULL DEFAULT '{"min_order":0,"fee_tiers":[],"rules":[]}',
  prep_minutes INTEGER NOT NULL DEFAULT 15,
  created_at INTEGER NOT NULL,
  approved_at INTEGER
);
CREATE INDEX idx_shops_owner ON shops(owner_id);
CREATE INDEX idx_shops_status ON shops(status);

CREATE TABLE menu_categories (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE menu_items (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  category_id TEXT REFERENCES menu_categories(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK (price >= 0),
  available INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  deleted_at INTEGER
);
CREATE INDEX idx_menu_shop ON menu_items(shop_id);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  customer_id TEXT NOT NULL REFERENCES users(id),
  method TEXT NOT NULL CHECK (method IN ('pickup', 'delivery', 'dinein')),
  status TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  phone TEXT,
  delivery_lat REAL,
  delivery_lng REAL,
  delivery_note TEXT,
  distance_m INTEGER,
  table_label TEXT,
  pickup_code TEXT,
  qr_payload TEXT NOT NULL,
  qr_expires_at INTEGER NOT NULL,
  slip_key TEXT,
  slip_trans_ref TEXT,
  slip_bank TEXT,
  slip_uploaded_at INTEGER,
  slip_check TEXT,
  paid_at INTEGER,
  reject_reason TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_orders_shop ON orders(shop_id, status);
CREATE INDEX idx_orders_customer ON orders(customer_id, created_at);

CREATE TABLE order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  menu_item_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0)
);
CREATE INDEX idx_order_items_order ON order_items(order_id);

-- กันสลิปเดียวใช้ซ้ำ: เลขอ้างอิงจาก QR บนสลิปต้องไม่ซ้ำทั้งระบบ
CREATE TABLE slip_refs (
  trans_ref TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  image_hash TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_slip_hash ON slip_refs(image_hash);

CREATE TABLE refunds (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'awaiting_info' CHECK (status IN ('awaiting_info', 'awaiting_transfer', 'sent', 'done', 'disputed')),
  channel TEXT,
  account_no TEXT,
  account_name TEXT,
  bank TEXT,
  slip_key TEXT,
  deadline_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE token_ledger (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  delta INTEGER NOT NULL,
  kind TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  ref TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_ledger_shop ON token_ledger(shop_id, created_at);
