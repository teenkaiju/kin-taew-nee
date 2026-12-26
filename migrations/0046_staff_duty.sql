-- พนักงานเปิด/ปิดรับงานเอง · เก็บแค่สถานะตอนนี้ ไม่เก็บเวลาหรือประวัติเข้าออก
-- 0 = พัก · 1 = ออนไลน์ · 2 = ออนไลน์และร้านเปิดแล้ว (ปิดให้เองหลังร้านปิด)
ALTER TABLE shop_staff ADD COLUMN on_duty INTEGER NOT NULL DEFAULT 1;
-- เคยกดสวิตช์เองหรือยัง · แอปที่ยังไม่มีสวิตช์ (Android) จะไม่ถูกปิดให้เอง
ALTER TABLE shop_staff ADD COLUMN duty_used INTEGER NOT NULL DEFAULT 0;
