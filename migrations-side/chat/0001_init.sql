-- สร้างจาก scripts/side-schema.mjs · ตารางเดียวกับฐานหลัก
CREATE TABLE support_threads (
  shop_id TEXT PRIMARY KEY,
  last_at INTEGER NOT NULL,
  seen_shop INTEGER NOT NULL DEFAULT 0,
  seen_team INTEGER NOT NULL DEFAULT 0
, cleared_team INTEGER NOT NULL DEFAULT 0, cleared_shop INTEGER NOT NULL DEFAULT 0);

CREATE INDEX idx_support_threads_last ON support_threads(last_at);

CREATE TABLE support_messages (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK (sender IN ('shop', 'team', 'system')),
  author_id TEXT,                 -- ผู้เขียน (เจ้าของร้าน/แอดมิน) · system = NULL
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
, kind TEXT NOT NULL DEFAULT 'text', meta TEXT);

CREATE INDEX idx_support_messages_shop ON support_messages(shop_id, created_at);

CREATE TABLE support_cases (
  no INTEGER PRIMARY KEY AUTOINCREMENT,   -- เลขเคสที่ทุกฝ่ายเห็น
  side TEXT NOT NULL CHECK (side IN ('shop', 'customer')),
  ref_id TEXT NOT NULL,                   -- shops.id หรือ users.id ตาม side
  topic TEXT NOT NULL DEFAULT 'other',    -- หัวข้อจากเมนูช่วยเหลือ (shared/help-topics.ts)
  opened_at INTEGER NOT NULL,
  last_user_at INTEGER NOT NULL DEFAULT 0,
  last_team_at INTEGER NOT NULL DEFAULT 0,
  closed_at INTEGER,
  closed_by TEXT,                         -- แอดมินที่กดปิด · 'auto' = ปิดเองเพราะเงียบ
  stars INTEGER CHECK (stars BETWEEN 1 AND 5),
  note TEXT,                              -- ความเห็น (เข้ารหัสเหมือนข้อความแชท)
  rated_at INTEGER
);

CREATE UNIQUE INDEX idx_support_cases_open ON support_cases(side, ref_id) WHERE closed_at IS NULL;

CREATE INDEX idx_support_cases_ref ON support_cases(side, ref_id, no);

CREATE TABLE team_threads (
  user_id TEXT PRIMARY KEY,
  last_at INTEGER NOT NULL,
  last_customer_at INTEGER NOT NULL DEFAULT 0,
  last_team_at INTEGER NOT NULL DEFAULT 0,
  seen_customer INTEGER NOT NULL DEFAULT 0,
  seen_team INTEGER NOT NULL DEFAULT 0
, cleared_team INTEGER NOT NULL DEFAULT 0, cleared_customer INTEGER NOT NULL DEFAULT 0);

CREATE INDEX idx_team_threads_last ON team_threads(last_at);

CREATE TABLE team_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK (sender IN ('customer', 'team')),
  author_id TEXT,                 -- ลูกค้าหรือแอดมินที่พิมพ์
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
, kind TEXT NOT NULL DEFAULT 'text');

CREATE INDEX idx_team_messages_user ON team_messages(user_id, created_at);

CREATE TABLE chat_notes (
  id TEXT PRIMARY KEY,
  side TEXT NOT NULL CHECK (side IN ('shop', 'customer', 'case')),
  ref_id TEXT NOT NULL,
  admin_id TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
, pinned INTEGER NOT NULL DEFAULT 0);

CREATE INDEX idx_chat_notes ON chat_notes(side, ref_id, created_at);

CREATE TABLE ask_chats (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  seen_customer INTEGER NOT NULL DEFAULT 0,
  seen_shop INTEGER NOT NULL DEFAULT 0,
  auto_at INTEGER NOT NULL DEFAULT 0, cleared_customer INTEGER NOT NULL DEFAULT 0, cleared_shop INTEGER NOT NULL DEFAULT 0,
  UNIQUE (shop_id, customer_id)
);

CREATE INDEX idx_ask_chats_customer ON ask_chats(customer_id, last_at);

CREATE INDEX idx_ask_chats_last ON ask_chats(last_at);

CREATE INDEX idx_ask_chats_shop ON ask_chats(shop_id, last_at);

CREATE TABLE ask_messages (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK (sender IN ('customer', 'shop')),
  body TEXT NOT NULL,
  auto INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_ask_messages_chat ON ask_messages(chat_id, created_at);

CREATE TABLE order_messages (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK (sender IN ('customer', 'shop')),
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
, kind TEXT NOT NULL DEFAULT 'text', meta TEXT);

CREATE INDEX idx_messages_order ON order_messages(order_id, created_at);
