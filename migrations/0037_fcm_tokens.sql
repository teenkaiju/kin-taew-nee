-- แอป Android: เก็บ FCM token ของแต่ละเครื่อง (ส่งแจ้งเตือนจริงเมื่อตั้ง secret FCM_SERVICE_ACCOUNT · ไม่ตั้ง = เก็บไว้เฉย ๆ)
CREATE TABLE IF NOT EXISTS fcm_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_user ON fcm_tokens (user_id);
