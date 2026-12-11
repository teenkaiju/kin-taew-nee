-- ประกาศถึงผู้ใช้ (แอดมินส่งเข้ากล่องแจ้งเตือน + Push) · ดู worker/services/broadcast.ts
CREATE TABLE IF NOT EXISTS broadcasts (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  audience TEXT NOT NULL CHECK (audience IN ('shops', 'customers', 'selected')),
  shop_ids TEXT,                 -- JSON array เมื่อ audience = selected
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  push INTEGER NOT NULL DEFAULT 1,
  send_at INTEGER NOT NULL,      -- เวลาที่จะส่ง (ส่งทันที = เวลาที่สร้าง)
  sent_at INTEGER,               -- ลงกล่องแจ้งเตือนแล้วเมื่อไร
  recipients INTEGER,
  push_cursor TEXT,              -- user_id|endpoint ล่าสุดที่ส่ง Push แล้ว (ส่งทีละชุดผ่าน cron)
  push_done INTEGER NOT NULL DEFAULT 0,
  cancelled_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_broadcasts_pending ON broadcasts (sent_at, send_at);
