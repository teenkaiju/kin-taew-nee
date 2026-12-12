-- แชทออเดอร์แบบการ์ด (แอป iOS ตามแคนวาส): ส่งออเดอร์ · ถึงร้านแล้ว · จุดรับของ · ขอเพิ่มเมนู
-- เพิ่มอย่างเดียว ไม่แก้/ลบข้อมูลเดิม · ข้อความเดิมเป็น kind = 'text'
-- body ยังเก็บข้อความอ่านได้เสมอ (หน้าเว็บเก่า/ตัวอย่างในรายการแชทใช้ body) · meta = JSON ของการ์ด
ALTER TABLE order_messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text';
ALTER TABLE order_messages ADD COLUMN meta TEXT;

-- ขอเพิ่มเมนูในออเดอร์เดิม: ลูกค้าขอ → ร้านรับ/ไม่รับ → ลูกค้าสแกน QR พร้อมเพย์ของร้าน (ยอดส่วนเพิ่มเท่านั้น) + แนบสลิป → ร้านยืนยันรับเงิน
-- เงินเข้าบัญชีพร้อมเพย์ของร้านโดยตรง แอปแค่สร้าง QR · ไม่แก้ยอด orders.total เดิม (ยอดใหม่ = total + ส่วนเพิ่มที่ร้านรับ)
CREATE TABLE IF NOT EXISTS order_extras (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  items TEXT NOT NULL, -- JSON [{item_id, name, qty, price}] ราคาเป็นสตางค์
  note TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'paid_review', 'paid', 'cancelled')),
  slip_key TEXT,
  slip_uploaded_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_extras_order ON order_extras (order_id);

-- แอป iOS: เก็บ device token ของ Apple Push (APNs) ไว้ก่อน · การส่งจริงต้องมีบัญชี Apple Developer แบบเสียเงิน + คีย์ APNs (ยังไม่มี)
CREATE TABLE IF NOT EXISTS apns_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  environment TEXT NOT NULL DEFAULT 'production' CHECK (environment IN ('sandbox', 'production')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_apns_tokens_user ON apns_tokens (user_id);
