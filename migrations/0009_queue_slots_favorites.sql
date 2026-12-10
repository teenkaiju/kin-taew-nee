-- คิวรวม: เลขคิวรายวันต่อร้าน ลูกค้าออนไลน์และลูกค้าหน้าร้านใช้ลำดับเดียวกัน
-- ออเดอร์ออนไลน์ได้เลขคิวตอนแนบสลิป (เข้าคิวจริง) ไม่ใช่ตอนกดสั่ง
ALTER TABLE orders ADD COLUMN queue_no INTEGER;
-- นัดเวลารับ (เฉพาะรับที่ร้าน): เวลาเริ่มช่วง 15 นาที (unix) · NULL = รับเร็วที่สุด
ALTER TABLE orders ADD COLUMN pickup_at INTEGER;
CREATE INDEX idx_orders_active ON orders(status, shop_id);
CREATE INDEX idx_orders_pickup_slot ON orders(shop_id, pickup_at);

-- ตัวนับเลขคิวต่อร้านต่อวัน (เวลาไทย)
CREATE TABLE queue_counters (
  shop_id TEXT NOT NULL REFERENCES shops(id),
  day TEXT NOT NULL,
  last INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (shop_id, day)
);

-- คิวลูกค้าหน้าร้าน (ร้านกดออกคิวเอง จ่ายที่ร้านตามปกติ ระบบไม่เกี่ยวกับเงิน)
CREATE TABLE walkin_tickets (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  queue_no INTEGER NOT NULL,
  dine_in INTEGER NOT NULL DEFAULT 0,
  items TEXT NOT NULL DEFAULT '[]',
  total INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'ready', 'done', 'cancelled')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_walkin_active ON walkin_tickets(status, shop_id);
CREATE INDEX idx_walkin_shop ON walkin_tickets(shop_id, updated_at);

-- นาทีต่อออเดอร์ (ใช้ประมาณเวลารอ) และจำนวนออเดอร์นัดรับต่อช่วง 15 นาที (0 = ไม่เปิดให้นัด)
ALTER TABLE shops ADD COLUMN queue_minutes INTEGER NOT NULL DEFAULT 3;
ALTER TABLE shops ADD COLUMN slot_capacity INTEGER NOT NULL DEFAULT 0;

-- ร้านโปรดของลูกค้า
CREATE TABLE favorites (
  user_id TEXT NOT NULL REFERENCES users(id),
  shop_id TEXT NOT NULL REFERENCES shops(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, shop_id)
);
