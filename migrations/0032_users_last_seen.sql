-- ยอดการเข้าใช้งานของลูกค้า (การ์ดในหน้าภาพรวมแอดมิน)
-- usage_days = ใครเข้าใช้วันไหน (วันที่ตามเวลาไทย) วันละ 1 แถวต่อคน · นับอย่างเดียว ไม่เก็บ IP/อุปกรณ์
-- users.last_seen_at = เข้าใช้ล่าสุด (ใช้กันเขียนซ้ำ: เขียนครั้งแรกของวันเท่านั้น)
ALTER TABLE users ADD COLUMN last_seen_at INTEGER;
CREATE TABLE usage_days (
  day TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (day, user_id)
);
