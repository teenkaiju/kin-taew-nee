-- ซัพพอร์ต (ร้าน ↔ ทีมงาน) · สิทธิ์ช่วยตั้งค่าร้าน 1 ชม. · บันทึกการแก้โดยแอดมิน · ประเภทในบันทึกการกระทำ
-- เพิ่มตาราง/คอลัมน์ใหม่เท่านั้น ไม่แก้ข้อมูลเดิม

CREATE TABLE support_messages (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  sender TEXT NOT NULL CHECK (sender IN ('shop', 'team', 'system')),
  author_id TEXT,                 -- ผู้เขียน (เจ้าของร้าน/แอดมิน) · system = NULL
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_support_messages_shop ON support_messages(shop_id, created_at);

-- ใครอ่านถึงไหนแล้ว (หนึ่งแถวต่อร้าน)
CREATE TABLE support_threads (
  shop_id TEXT PRIMARY KEY REFERENCES shops(id),
  last_at INTEGER NOT NULL,
  seen_shop INTEGER NOT NULL DEFAULT 0,
  seen_team INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_support_threads_last ON support_threads(last_at);

-- คำขอ/สิทธิ์ช่วยตั้งค่าร้าน (ร้านกดอนุญาตเอง ครั้งละ 1 ชม. ยกเลิกได้ทุกเมื่อ)
CREATE TABLE help_grants (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  requested_by TEXT NOT NULL,     -- แอดมินที่ขอ
  status TEXT NOT NULL CHECK (status IN ('requested', 'granted', 'declined', 'revoked', 'cancelled')),
  requested_at INTEGER NOT NULL,
  decided_at INTEGER,
  expires_at INTEGER,             -- เฉพาะ granted
  ended_at INTEGER                -- ร้านยกเลิก/แอดมินออกก่อนเวลา
);
CREATE INDEX idx_help_grants_shop ON help_grants(shop_id, status);

-- ทุกการแก้ร้านในโหมดช่วยแก้ (ร้านเห็นทุกบรรทัดของร้านตัวเอง) · ไม่มี API แก้/ลบ
CREATE TABLE help_edits (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  admin_id TEXT NOT NULL,
  grant_id TEXT NOT NULL,
  area TEXT NOT NULL,             -- menu | options | photo | hours | delivery | ingredients | info
  summary TEXT NOT NULL,          -- ก่อน → หลัง (ข้อความสั้น)
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_help_edits_shop ON help_edits(shop_id, created_at);

-- บันทึกการกระทำของแอดมิน: เพิ่มประเภท เป้าหมาย และรายละเอียดสั้น (ไม่มีข้อมูลเงิน)
ALTER TABLE admin_audit ADD COLUMN kind TEXT;
ALTER TABLE admin_audit ADD COLUMN target_type TEXT;   -- shop | order | user | other
ALTER TABLE admin_audit ADD COLUMN target_id TEXT;
ALTER TABLE admin_audit ADD COLUMN detail TEXT;
CREATE INDEX idx_admin_audit_admin ON admin_audit(admin_id, created_at);
