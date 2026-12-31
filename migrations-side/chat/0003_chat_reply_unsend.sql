-- ตรงกับ migrations/0071: ตอบกลับและยกเลิกข้อความ
ALTER TABLE ask_messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text';
ALTER TABLE ask_messages ADD COLUMN meta TEXT;
ALTER TABLE ask_messages ADD COLUMN author_id TEXT;
ALTER TABLE team_messages ADD COLUMN meta TEXT;
