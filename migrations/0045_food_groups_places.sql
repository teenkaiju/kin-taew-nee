-- หมวดในหน้าแรก (เมนูกลาง) ที่ร้านเลือกเอง: JSON รายชื่อหมวด · NULL = จัดให้จากชื่อเมนูจริง
ALTER TABLE shops ADD COLUMN food_groups TEXT;

-- สถานที่รอบ มจพ. ที่แอดมินใส่เอง (หอพัก ตึก ซอย) ค้นจากตารางนี้ก่อนแผนที่กลาง · aliases = ชื่อเรียกอื่น คั่นด้วยบรรทัดใหม่
CREATE TABLE places (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  created_at INTEGER NOT NULL
);
