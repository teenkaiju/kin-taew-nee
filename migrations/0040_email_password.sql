-- สมัคร/เข้าสู่ระบบด้วยอีเมล + รหัสผ่าน (ลูกค้าและร้านค้า · แอดมินยังเข้าด้วย Google เท่านั้น)
-- รหัสผ่านเก็บเป็น PBKDF2-SHA256 ไม่เก็บตัวจริง · บัญชีเดิมจาก Google ตั้งรหัสผ่านเพิ่มได้หลังยืนยันอีเมล
ALTER TABLE users ADD COLUMN password_hash TEXT;
ALTER TABLE users ADD COLUMN password_set_at INTEGER;

-- รหัสยืนยัน 6 หลักที่ส่งทางอีเมล: สมัคร (signup) / ลืมรหัสผ่าน (reset) · 1 แถวต่ออีเมลต่อจุดประสงค์ ส่งใหม่ = ทับ
CREATE TABLE email_codes (
  email TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('signup', 'reset')),
  code_hash TEXT NOT NULL,
  -- สมัคร: รหัสผ่านและชื่อที่กรอกไว้ (แฮชแล้ว) รอยืนยันอีเมลก่อนสร้างบัญชี
  password_hash TEXT,
  name TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (email, purpose)
);
CREATE INDEX idx_email_codes_expires ON email_codes(expires_at);
