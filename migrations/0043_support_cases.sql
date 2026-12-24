-- เคสของแชทแอดมิน (ร้าน ↔ แอดมิน และ ลูกค้า ↔ ทีมงาน): เลขเคส ปิดเคส ให้ดาว · การ์ดและรูปในห้องแอดมินของร้าน
-- เพิ่มตาราง/คอลัมน์อย่างเดียว ไม่แก้ข้อความเดิม

CREATE TABLE support_cases (
  no INTEGER PRIMARY KEY AUTOINCREMENT,   -- เลขเคสที่ทุกฝ่ายเห็น
  side TEXT NOT NULL CHECK (side IN ('shop', 'customer')),
  ref_id TEXT NOT NULL,                   -- shops.id หรือ users.id ตาม side
  topic TEXT NOT NULL DEFAULT 'other',    -- หัวข้อจากเมนูช่วยเหลือ (shared/help-topics.ts)
  opened_at INTEGER NOT NULL,
  last_user_at INTEGER NOT NULL DEFAULT 0,
  last_team_at INTEGER NOT NULL DEFAULT 0,
  closed_at INTEGER,
  closed_by TEXT,                         -- แอดมินที่กดปิด · 'auto' = ปิดเองเพราะเงียบ
  stars INTEGER CHECK (stars BETWEEN 1 AND 5),
  note TEXT,                              -- ความเห็น (เข้ารหัสเหมือนข้อความแชท)
  rated_at INTEGER
);
-- เปิดได้ทีละเคสต่อร้าน/ลูกค้า (กันกดส่งซ้อนแล้วได้ 2 เคส)
CREATE UNIQUE INDEX idx_support_cases_open ON support_cases(side, ref_id) WHERE closed_at IS NULL;
CREATE INDEX idx_support_cases_ref ON support_cases(side, ref_id, no);

ALTER TABLE support_messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text';  -- text | image | order | problem | setup | callback
ALTER TABLE support_messages ADD COLUMN meta TEXT;
ALTER TABLE team_messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text';     -- text | system

-- ห้องที่คุยกันอยู่แล้ว = เปิดเคสให้ (ที่ทีมงานตอบแล้วเงียบเกิน 3 วัน งานรายวันจะปิดให้เอง)
INSERT INTO support_cases (side, ref_id, opened_at, last_user_at, last_team_at)
  SELECT 'shop', shop_id, MIN(created_at), COALESCE(MAX(CASE WHEN sender = 'shop' THEN created_at END), 0), COALESCE(MAX(CASE WHEN sender = 'team' THEN created_at END), 0)
  FROM support_messages GROUP BY shop_id;
INSERT INTO support_cases (side, ref_id, opened_at, last_user_at, last_team_at)
  SELECT 'customer', user_id, MIN(created_at), COALESCE(MAX(CASE WHEN sender = 'customer' THEN created_at END), 0), COALESCE(MAX(CASE WHEN sender = 'team' THEN created_at END), 0)
  FROM team_messages GROUP BY user_id;
