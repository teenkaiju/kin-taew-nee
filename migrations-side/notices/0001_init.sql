-- สร้างจาก scripts/side-schema.mjs · ตารางเดียวกับฐานหลัก
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  body_en TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  delivered_at INTEGER
, read_at INTEGER);

CREATE INDEX idx_notifications_user ON notifications(user_id, created_at);
