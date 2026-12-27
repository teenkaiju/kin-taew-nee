-- โค้ดตอนเปิดร้านตั้งของที่ได้เอง: ใช้ฟรีกี่เดือน และ/หรือได้กี่ Token พร้อมข้อความบนการ์ด (เจ้าของสั่ง 27 ธ.ค. 2569)
-- สร้างตารางใหม่เพราะ CHECK เดิมบังคับให้มีเดือนฟรีเสมอ
CREATE TABLE shop_codes_new (
  code TEXT PRIMARY KEY,
  months INTEGER NOT NULL DEFAULT 0 CHECK (months BETWEEN 0 AND 24),
  tokens INTEGER NOT NULL DEFAULT 0 CHECK (tokens BETWEEN 0 AND 10000),
  title TEXT NOT NULL DEFAULT '',
  max_shops INTEGER NOT NULL CHECK (max_shops > 0),
  expires_at INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  CHECK (months > 0 OR tokens > 0)
);
INSERT INTO shop_codes_new (code, months, max_shops, expires_at, active, created_by, created_at)
  SELECT code, months, max_shops, expires_at, active, created_by, created_at FROM shop_codes;
DROP TABLE shop_codes;
ALTER TABLE shop_codes_new RENAME TO shop_codes;
