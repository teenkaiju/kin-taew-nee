-- ข้อกำหนด App Store ของแอปลูกค้า (iOS): ลบบัญชีในแอป · แจ้งแชทไม่เหมาะสม + บล็อกร้าน · Sign in with Apple
-- เพิ่มอย่างเดียว ไม่แก้/ลบข้อมูลเดิม

-- ลบบัญชี (DELETE /api/account): แถวผู้ใช้ยังอยู่ (ออเดอร์/รีวิวของร้านอ้างถึง) แต่ล้างข้อมูลส่วนตัว + ตั้งเวลานี้
ALTER TABLE users ADD COLUMN deleted_at INTEGER;

-- Sign in with Apple: ผูกบัญชีด้วย sub ของ Apple (อีเมลอาจเป็นอีเมลส่งต่อของ Apple หรือไม่ส่งมาหลังครั้งแรก)
ALTER TABLE users ADD COLUMN apple_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_apple_sub ON users (apple_sub) WHERE apple_sub IS NOT NULL;

-- ลูกค้าบล็อกร้าน: ร้านส่งแชทหาลูกค้าคนนี้ไม่ได้ · ลูกค้าไม่เห็นข้อความของร้าน · ร้านหายจากรายการร้าน/ค้นหาของลูกค้าคนนี้
CREATE TABLE IF NOT EXISTS shop_blocks (
  user_id TEXT NOT NULL REFERENCES users(id),
  shop_id TEXT NOT NULL REFERENCES shops(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, shop_id)
);
CREATE INDEX IF NOT EXISTS idx_shop_blocks_shop ON shop_blocks (shop_id);

-- แจ้งแชทไม่เหมาะสม (ลูกค้าแจ้งจากแชทออเดอร์) → แอดมินดูในหน้า "เรื่องร้องเรียนและธง" แท็บแชท
-- excerpt = สำเนาข้อความที่ถูกแจ้ง (JSON [{sender, body, created_at}]) เพราะแชทจริงถูกลบ 24 ชม. หลังออเดอร์จบ
CREATE TABLE IF NOT EXISTS chat_reports (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  shop_id TEXT NOT NULL REFERENCES shops(id),
  reporter_id TEXT NOT NULL REFERENCES users(id),
  message_id TEXT,
  reason TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  admin_note TEXT,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_chat_reports_status ON chat_reports (status, created_at);
CREATE INDEX IF NOT EXISTS idx_chat_reports_order ON chat_reports (order_id);
