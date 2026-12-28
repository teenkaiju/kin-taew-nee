-- ประเภทของที่ที่ระบบเพิ่มเอง: home = หอ ตึก หมู่บ้าน (ขึ้นก่อนในผลค้นหา) · spot = ร้านและจุดอื่น
-- ข้อมูลชุดใหญ่อยู่ในฐานสถานที่ (migrations-side/places/0002_all_places.sql)
ALTER TABLE place_candidates ADD COLUMN kind TEXT NOT NULL DEFAULT 'home';
