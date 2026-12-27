-- ตารางเดียวกับฐานหลัก (migrations/0045 และ 0063) · ข้อมูลตั้งต้นย้ายมาจากฐานหลักเอง
CREATE TABLE places (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  created_at INTEGER NOT NULL
);

-- ที่ที่ระบบเพิ่มเอง ลูกค้าค้นเจอได้เลย · source overture = ข้อมูลเปิด, customers = รวมจากการส่งจริง
CREATE TABLE place_candidates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  source TEXT NOT NULL,
  people INTEGER NOT NULL DEFAULT 0,  -- กี่คนที่ปักตรงกัน · 0 = หมุดโดยประมาณ
  state TEXT NOT NULL DEFAULT 'new',  -- new ใช้อยู่ · skipped แอดมินเอาออก (จำไว้ไม่ให้เพิ่มซ้ำ)
  created_at INTEGER NOT NULL
);

-- หมุดจากการส่งจริง: ชื่อสถานที่กับพิกัดเท่านั้น ไม่มีบัญชี เบอร์ เลขห้อง หรือเลขออเดอร์
-- person = รหัสทางเดียวต่อสถานที่ ใช้นับจำนวนคนไม่ให้ซ้ำ (โยงข้ามสถานที่ไม่ได้) · ลบเมื่อครบ 180 วัน
CREATE TABLE place_pins (
  name_key TEXT NOT NULL,
  person TEXT NOT NULL,
  name TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (name_key, person)
);
