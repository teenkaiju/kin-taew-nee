-- แชทชั่วคราว, แจ้งเตือน Push, รีวิว, เวลาเปิด-ปิด, จำกัดอัตราคำขอ

-- แชทร้าน–ลูกค้า ต่อออเดอร์ (ลบทิ้งเองหลังออเดอร์ปิด 24 ชม. โดย cron)
CREATE TABLE order_messages (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  sender TEXT NOT NULL CHECK (sender IN ('customer', 'shop')),
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_messages_order ON order_messages(order_id, created_at);
-- อ่านถึงเวลาไหนแล้ว (ใช้นับข้อความที่ยังไม่อ่าน)
ALTER TABLE orders ADD COLUMN chat_seen_customer INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN chat_seen_shop INTEGER NOT NULL DEFAULT 0;

-- ตัวเลือกที่ลูกค้าเลือก (คีย์) เก็บไว้ใช้ "สั่งซ้ำ"
ALTER TABLE order_items ADD COLUMN choices TEXT;

-- Web Push: 1 ผู้ใช้มีได้หลายเครื่อง
CREATE TABLE push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_push_user ON push_subscriptions(user_id);

-- กล่องแจ้งเตือน: push ไม่แนบข้อความ (ปลอดภัยกว่า) service worker มาดึงข้อความจากที่นี่
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  body_en TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  delivered_at INTEGER
);
CREATE INDEX idx_notifications_user ON notifications(user_id, created_at);

-- รีวิว: 1 ออเดอร์สำเร็จ = 1 รีวิว
CREATE TABLE reviews (
  order_id TEXT PRIMARY KEY REFERENCES orders(id),
  shop_id TEXT NOT NULL REFERENCES shops(id),
  customer_id TEXT NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL DEFAULT '',
  reply TEXT,
  replied_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_reviews_shop ON reviews(shop_id, created_at);
ALTER TABLE shops ADD COLUMN rating_sum INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN rating_count INTEGER NOT NULL DEFAULT 0;

-- เวลาเปิด-ปิดอัตโนมัติ: {"auto":true,"days":[[[600,1200]], ...7 วัน อาทิตย์ก่อน]} นาทีนับจากเที่ยงคืน เวลาไทย
ALTER TABLE shops ADD COLUMN hours TEXT;
-- โหมดอัตโนมัติแต่กด "ปิดชั่วคราว": ปิดถึงเวลานี้
ALTER TABLE shops ADD COLUMN closed_until INTEGER NOT NULL DEFAULT 0;

-- จำกัดอัตราคำขอแบบหน้าต่างเวลา
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

-- ข้อพิพาทเรื่องเงิน: แอดมินดูสลิปได้เฉพาะเมื่อเจ้าของสลิปกดยินยอม (ลูกค้า = สลิปจ่าย, ร้าน = สลิปคืนเงิน)
ALTER TABLE disputes ADD COLUMN slip_shared_at INTEGER;

-- บันทึกการกระทำของแอดมิน (ตรวจย้อนหลังได้ว่าใครทำอะไร)
CREATE TABLE admin_audit (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_admin_audit_time ON admin_audit(created_at);
