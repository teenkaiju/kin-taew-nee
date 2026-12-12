-- สำรองข้อมูลทุกคืน: สถานะการสำรองแต่ละวัน (ไฟล์อยู่ใน R2 kin-taew-nee-backups) · ทำต่อทีละรอบ cron 5 นาที
CREATE TABLE backup_runs (
  day TEXT PRIMARY KEY,                -- YYYY-MM-DD เวลาไทย
  status TEXT NOT NULL CHECK (status IN ('running', 'done', 'failed')),
  tables TEXT NOT NULL,                -- JSON รายชื่อตารางที่จะสำรอง
  table_idx INTEGER NOT NULL DEFAULT 0,
  row_offset INTEGER NOT NULL DEFAULT 0,
  counts TEXT NOT NULL DEFAULT '{}',   -- JSON { ตาราง: จำนวนแถว }
  rows INTEGER NOT NULL DEFAULT 0,
  bytes INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  lock_until INTEGER,                  -- กันรอบ cron ซ้อนกัน
  error TEXT
);
