-- วิดเจ็ตหน้าจอโฮม: กุญแจอ่านอย่างเดียว ใช้ได้เฉพาะ GET /api/widget (เก็บเฉพาะแฮช)
-- ผูกกับการเข้าสู่ระบบของเครื่องนั้น (app_grants) · ออกจากระบบหรือถูกถอดเครื่อง = ใช้ไม่ได้ทันที
CREATE TABLE IF NOT EXISTS widget_tokens (
  id TEXT PRIMARY KEY,
  grant_id TEXT NOT NULL,
  site TEXT NOT NULL CHECK (site IN ('customer', 'shop')),
  created_at INTEGER NOT NULL,
  UNIQUE (grant_id, site)
);
