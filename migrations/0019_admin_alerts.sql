-- การแจ้งเตือนถึงแอดมิน: ตั้งแยกต่อแอดมินแต่ละคน
-- kinds = JSON {shop_new, dispute, topup, banner, support: true/false} · ไม่มีแถว = ใช้ค่าเริ่มต้น (เปิดทุกอย่างยกเว้นแบนเนอร์)
-- quiet = 1: 00:00–07:00 เก็บในกล่องแจ้งเตือนอย่างเดียว ไม่ส่ง Push (ยกเว้นเรื่องร้องเรียน)
-- เลข 0019 เพราะ 0018 จองไว้ใน PR #19 (รวมก่อนหรือหลังก็ได้ ไม่ทับกัน)
CREATE TABLE admin_alert_prefs (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  kinds TEXT NOT NULL DEFAULT '{}',
  quiet INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);
