-- แจ้งเตือนสดบน iPhone (Live Activity): token ของแต่ละการ์ด · ลบเมื่อออเดอร์จบหรือเกิน 12 ชั่วโมง
CREATE TABLE IF NOT EXISTS live_activities (
  token TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  shop_id TEXT NOT NULL REFERENCES shops(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  environment TEXT NOT NULL DEFAULT 'production' CHECK (environment IN ('sandbox', 'production')),
  -- สถานะล่าสุดที่เครื่องนี้เห็น (JSON) · เหมือนเดิม = ไม่ส่งซ้ำ
  state TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_live_activities_shop ON live_activities (shop_id);
CREATE INDEX IF NOT EXISTS idx_live_activities_user ON live_activities (user_id);
