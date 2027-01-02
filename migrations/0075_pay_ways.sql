-- ร้านเลือกวิธีรับเงินเอง (เจ้าของสั่ง 2 ม.ค. 2570 · #313)
-- pay_ways = qr / number / bank คั่นด้วยจุลภาค · ร้านเดิมเป็น QR เหมือนเดิม · เลขบัญชีเข้ารหัสก่อนจัดเก็บ
ALTER TABLE shops ADD COLUMN pay_ways TEXT NOT NULL DEFAULT 'qr';
ALTER TABLE shops ADD COLUMN bank_code TEXT;
ALTER TABLE shops ADD COLUMN bank_account TEXT;
ALTER TABLE shops ADD COLUMN bank_holder TEXT;

-- ชื่อและโลโก้ธนาคารที่แอดมินแก้ (รายชื่อตั้งต้นอยู่ใน shared/banks.ts) · โลโก้อยู่บนเซิร์ฟเวอร์ ไม่อยู่ใน repo
CREATE TABLE bank_edits (
  code TEXT PRIMARY KEY,
  name TEXT,
  logo_key TEXT,
  updated_at INTEGER NOT NULL
);
