-- สถิติลูกค้าหลุดตรงไหน: นับรายวันแบบไม่ระบุตัวตน (ไม่มี user id / IP) · 1 เครื่องนับ 1 ครั้งต่อขั้นต่อวัน (กันซ้ำที่เครื่อง)
CREATE TABLE funnel_daily (
  day TEXT NOT NULL,             -- YYYY-MM-DD เวลาไทย
  step TEXT NOT NULL CHECK (step IN ('view_shop', 'add_cart')),
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, step)
);
