-- ตรวจสลิปครบวงจร (docs/PRODUCT-RULES.md)
-- สลิปส่วนที่โอนขาดของออเดอร์ และผลตรวจสลิปคืนเงิน
ALTER TABLE orders ADD COLUMN rest_slip_key TEXT;
ALTER TABLE orders ADD COLUMN rest_trans_ref TEXT;
ALTER TABLE orders ADD COLUMN rest_bank TEXT;
ALTER TABLE refunds ADD COLUMN slip_check TEXT;
ALTER TABLE platform_fees ADD COLUMN slip_trans_ref TEXT;
-- ร้านนี้เคยมีสลิปที่ธนาคารยืนยันว่าเข้าบัญชีถูกแล้ว (ชื่อบัญชีที่ตั้งไว้ใช้ได้จริง)
ALTER TABLE shops ADD COLUMN slip_bank_good INTEGER NOT NULL DEFAULT 0;

-- บัญชีผู้รับที่ธนาคารปิดเลข/ย่อชื่อจนเทียบไม่ได้ แต่ร้านยืนยันแล้วว่าเงินเข้า · mark = แฮช ไม่ใช่ชื่อหรือเลขบัญชี
CREATE TABLE slip_payees (
  owner TEXT NOT NULL, -- รหัสร้าน หรือ 'platform'
  mark TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 1,
  last_by TEXT NOT NULL, -- แฮชของคนที่จ่ายล่าสุด (นับคนละคน)
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (owner, mark)
);

-- สลิปผิดปกติที่ธนาคารยืนยันแล้ว ออเดอร์ละ 1 ครั้ง · เก็บ 180 วัน
CREATE TABLE slip_strikes (
  order_id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('edited', 'payee', 'old', 'swapped')),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_slip_strikes_customer ON slip_strikes (customer_id, created_at);

-- จำนวนผลตรวจต่อวัน ไม่มียอดเงินหรือชื่อร้าน
CREATE TABLE slip_stats (
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  result TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, result)
);
