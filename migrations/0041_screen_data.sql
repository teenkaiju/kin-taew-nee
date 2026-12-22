-- ข้อมูลที่หน้าจอใหม่ต้องใช้: ป้ายรีวิว + แชทลูกค้ากับทีมงาน
-- เพิ่มคอลัมน์/ตารางใหม่เท่านั้น ไม่แก้ข้อมูลเดิม แอปรุ่นเก่าใช้ต่อได้

-- ป้ายที่ลูกค้าแตะตอนรีวิว: JSON เช่น ["tasty","fast"] · NULL = ไม่ได้เลือก (ดู shared/review-tags.ts)
ALTER TABLE reviews ADD COLUMN tags TEXT;

-- แชทลูกค้ากับทีมงาน (คนละชุดกับซัพพอร์ตร้านใน 0011) · ข้อความเก็บ 90 วัน
CREATE TABLE team_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('customer', 'team')),
  author_id TEXT,                 -- ลูกค้าหรือแอดมินที่พิมพ์
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_team_messages_user ON team_messages(user_id, created_at);

-- หนึ่งแถวต่อลูกค้า: ใครพูดล่าสุดเมื่อไร และแต่ละฝั่งอ่านถึงไหน (ดูตัวเลขยังไม่อ่านได้โดยอ่านแถวเดียว)
CREATE TABLE team_threads (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_at INTEGER NOT NULL,
  last_customer_at INTEGER NOT NULL DEFAULT 0,
  last_team_at INTEGER NOT NULL DEFAULT 0,
  seen_customer INTEGER NOT NULL DEFAULT 0,
  seen_team INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_team_threads_last ON team_threads(last_at);
