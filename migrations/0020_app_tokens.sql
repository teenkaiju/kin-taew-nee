-- ล็อกอินของแอปมือถือ (แอปสโตร): 1 แถว = 1 เครื่องที่เข้าสู่ระบบ
-- refresh token เก็บแค่แฮช · หมุนทุกครั้งที่ต่ออายุ · ใช้ token เก่าซ้ำ = ถูกขโมย → ยกเลิกเครื่องนั้น
-- token ใช้งาน (access token) เป็นแถวใน sessions ที่มี grant_id อายุสั้น ไม่ต่ออายุเอง
CREATE TABLE app_grants (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  via TEXT NOT NULL,
  refresh_hash TEXT NOT NULL UNIQUE,
  prev_refresh_hash TEXT,
  rotated_at INTEGER,
  device_name TEXT,
  platform TEXT,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_app_grants_user ON app_grants(user_id);
CREATE INDEX idx_app_grants_prev ON app_grants(prev_refresh_hash);

ALTER TABLE sessions ADD COLUMN grant_id TEXT;
CREATE INDEX idx_sessions_grant ON sessions(grant_id);
