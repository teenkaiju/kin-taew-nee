-- ใช้งานล่าสุด (สถิติลูกค้าหน้าแอดมิน): อัปเดตจาก /api/me ไม่เกินชั่วโมงละครั้งต่อคน · นับเฉพาะหลังขึ้นระบบนี้
ALTER TABLE users ADD COLUMN last_seen_at INTEGER;
CREATE INDEX idx_users_last_seen ON users(last_seen_at);
