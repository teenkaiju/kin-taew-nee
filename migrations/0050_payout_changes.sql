-- ประวัติการเปลี่ยนบัญชีรับเงินของร้าน (เจ้าของสั่ง 26 ธ.ค. 2569) · กันคนแฮ็กบัญชีร้านแล้วเปลี่ยนพร้อมเพย์เงียบๆ
-- เลขเก็บแบบเข้ารหัส (seal) เหมือน shops.promptpay_id · kind: promptpay · payshop_qr (รูป QR ถุงเงิน ไม่มีเลข)
CREATE TABLE payout_changes (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  old_id TEXT,
  new_id TEXT,
  old_name TEXT,
  new_name TEXT,
  device TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_payout_changes_shop ON payout_changes(shop_id, created_at);
