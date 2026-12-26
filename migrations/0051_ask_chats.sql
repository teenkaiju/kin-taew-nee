-- ลูกค้าทักร้านก่อนสั่ง (เจ้าของสั่ง 23 ธ.ค. 2569): ลูกค้า 1 คน × ร้าน 1 ร้าน = 1 ห้อง ไม่ผูกกับออเดอร์
-- ข้อความเข้ารหัสก่อนเก็บเหมือนแชทอื่น · เงียบ 3 วัน = ลบทั้งห้อง
CREATE TABLE ask_chats (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  customer_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  seen_customer INTEGER NOT NULL DEFAULT 0,
  seen_shop INTEGER NOT NULL DEFAULT 0,
  auto_at INTEGER NOT NULL DEFAULT 0,
  UNIQUE (shop_id, customer_id)
);
CREATE INDEX idx_ask_chats_shop ON ask_chats(shop_id, last_at);
CREATE INDEX idx_ask_chats_customer ON ask_chats(customer_id, last_at);
CREATE INDEX idx_ask_chats_last ON ask_chats(last_at);

CREATE TABLE ask_messages (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL REFERENCES ask_chats(id),
  sender TEXT NOT NULL CHECK (sender IN ('customer', 'shop')),
  body TEXT NOT NULL,
  auto INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_ask_messages_chat ON ask_messages(chat_id, created_at);
