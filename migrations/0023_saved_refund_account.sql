-- บัญชีรับเงินคืนที่ลูกค้ากด "บันทึกไว้ใช้ครั้งหน้า" (ไม่บังคับ · 1 บัญชีต่อคน)
-- เลขบัญชี/พร้อมเพย์ ชื่อบัญชี และธนาคาร เก็บแบบเข้ารหัส (seal() ใน worker/lib/vault.ts) เหมือนตาราง refunds
-- ไม่มี API ไหนส่งค่าเต็มออกไป: ลูกค้าเห็นแบบปิดบางส่วน · ร้านเห็นเฉพาะสำเนาในเรื่องคืนเงินของออเดอร์นั้น · แอดมินไม่เห็น
-- ลบเมื่อลูกค้ากดลบในหน้าบัญชี หรือเมื่อลบผู้ใช้ (ON DELETE CASCADE)
CREATE TABLE IF NOT EXISTS saved_refund_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('promptpay', 'bank')),
  account_no TEXT NOT NULL,
  account_name TEXT NOT NULL,
  bank TEXT,
  updated_at INTEGER NOT NULL
);
