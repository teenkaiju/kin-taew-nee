-- เรื่องร้องเรียน: ร้านแจ้งไม่ได้รับเงิน / ลูกค้าแจ้งยังไม่ได้เงินคืน
CREATE TABLE disputes (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('payment_not_received', 'refund_not_received')),
  order_id TEXT NOT NULL REFERENCES orders(id),
  shop_id TEXT NOT NULL REFERENCES shops(id),
  customer_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved_ok', 'resolved_fake', 'closed_unclear')),
  note TEXT,
  admin_note TEXT,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX idx_disputes_status ON disputes(status, created_at);
CREATE UNIQUE INDEX idx_disputes_open_once ON disputes(order_id, kind);

-- นับว่าร้านกดแจ้งผิดกี่ครั้ง (ใช้ตัดสินว่าต้องให้แอดมินตรวจก่อนตั้งธงไหม)
ALTER TABLE shops ADD COLUMN false_reports INTEGER NOT NULL DEFAULT 0;
