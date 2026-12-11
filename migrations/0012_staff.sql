-- พนักงานร้าน (หน้าร้าน/ครัว, พนักงานส่ง) + รหัสเชิญ + ออเดอร์ที่มอบให้พนักงานส่ง
-- เพิ่มอย่างเดียว ไม่แก้/ลบข้อมูลเดิม

CREATE TABLE IF NOT EXISTS shop_staff (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('front', 'delivery')),
  invite_code TEXT,
  created_at INTEGER NOT NULL,
  removed_at INTEGER
);
-- ผู้ใช้หนึ่งคนเป็นพนักงานได้ครั้งละ 1 ร้าน
CREATE UNIQUE INDEX IF NOT EXISTS idx_shop_staff_user_active ON shop_staff (user_id) WHERE removed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_shop_staff_shop ON shop_staff (shop_id, removed_at);

CREATE TABLE IF NOT EXISTS staff_invites (
  code TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  role TEXT NOT NULL CHECK (role IN ('front', 'delivery')),
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_by TEXT,
  used_at INTEGER,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_staff_invites_shop ON staff_invites (shop_id, created_at);

ALTER TABLE orders ADD COLUMN courier_id TEXT;
CREATE INDEX IF NOT EXISTS idx_orders_courier ON orders (courier_id, status);
