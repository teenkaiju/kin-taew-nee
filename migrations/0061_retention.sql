-- ร้านและลูกค้าลบแชทกับทีมงานฝั่งตัวเองได้หลังปิดเคส (เจ้าของสั่ง 28 ธ.ค. 2569)
ALTER TABLE support_threads ADD COLUMN cleared_shop INTEGER NOT NULL DEFAULT 0;
ALTER TABLE team_threads ADD COLUMN cleared_customer INTEGER NOT NULL DEFAULT 0;

-- สถิติรายวันแบบตัวเลขล้วน เก็บตลอด: ข้อมูลรายคน (presence_hours, ad_people) ลบตามกำหนดเดิม
CREATE TABLE stats_daily (
  day TEXT NOT NULL,
  key TEXT NOT NULL,   -- online | online:web | online_hour:12 | ad:<ad>:seen | ad:<ad>:tapped | ad:<ad>:ordered
  n INTEGER NOT NULL,
  PRIMARY KEY (day, key)
);
