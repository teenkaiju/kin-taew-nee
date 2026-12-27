-- โน้ตทีมงานปักหมุดได้: อยู่จนกว่าจะเอาออก (เจ้าของสั่ง 27 ธ.ค. 2569) · ไม่ปักหมุดยังลบเองใน 90 วัน
ALTER TABLE chat_notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;

-- ลบแชทฝั่งทีมงาน (เจ้าของสั่ง 27 ธ.ค. 2569): หายจากแอดมินทุกคน อีกฝั่งยังเห็น · ทักมาใหม่ห้องกลับมาเฉพาะข้อความใหม่
ALTER TABLE support_threads ADD COLUMN cleared_team INTEGER NOT NULL DEFAULT 0;
ALTER TABLE team_threads ADD COLUMN cleared_team INTEGER NOT NULL DEFAULT 0;
