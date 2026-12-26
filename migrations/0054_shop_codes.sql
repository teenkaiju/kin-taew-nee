-- โค้ดใช้ฟรีสำหรับร้านใหม่ (เจ้าของสั่ง 27 ธ.ค. 2569) · ร้านใส่ตอนสมัคร มีผลตอนแอดมินอนุมัติ
CREATE TABLE shop_codes (
  code TEXT PRIMARY KEY,
  months INTEGER NOT NULL CHECK (months BETWEEN 1 AND 24),
  max_shops INTEGER NOT NULL CHECK (max_shops > 0),
  expires_at INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);
ALTER TABLE shops ADD COLUMN signup_code TEXT;
CREATE INDEX idx_shops_signup_code ON shops(signup_code) WHERE signup_code IS NOT NULL;
