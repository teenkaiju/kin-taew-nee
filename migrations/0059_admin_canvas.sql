-- เว็บแอดมินชุดเต็มตามแคนวาส (27 ธ.ค. 2569): ส่วนลดเติม Token · คนออนไลน์ · สถิติโฆษณาเป็นคน · รีวิวทุกร้าน · โน้ตทีมงานในแชท

-- ส่วนลดเติม Token: pct = ลดราคา % · add = แถม Token · หลายโปรพร้อมกันใช้โปรเดียวที่ร้านคุ้มสุด
CREATE TABLE token_promos (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('pct', 'add')),
  value INTEGER NOT NULL,
  min_amount INTEGER NOT NULL DEFAULT 0,
  -- all = ทุกร้าน · first = ร้านที่ยังไม่เคยเติม · some = ร้านใน token_promo_shops
  audience TEXT NOT NULL CHECK (audience IN ('all', 'first', 'some')),
  per_shop INTEGER NOT NULL DEFAULT 1,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE TABLE token_promo_shops (
  promo_id TEXT NOT NULL REFERENCES token_promos(id),
  shop_id TEXT NOT NULL REFERENCES shops(id),
  PRIMARY KEY (promo_id, shop_id)
);
-- amount = Token ก่อนแถม (เดิม) · pay = บาทที่ต้องโอน (ว่าง = เท่ากับ amount) · bonus = Token ที่แถม
ALTER TABLE token_topups ADD COLUMN pay INTEGER;
ALTER TABLE token_topups ADD COLUMN bonus INTEGER NOT NULL DEFAULT 0;
ALTER TABLE token_topups ADD COLUMN promo_id TEXT;
CREATE INDEX idx_topups_promo ON token_topups(promo_id, shop_id);

-- คนออนไลน์: เวลาที่เห็นล่าสุดของคนที่ล็อกอิน · presence_hours = ใครเข้าใช้ชั่วโมงไหน ผ่านอะไร (เก็บ 35 วัน)
CREATE TABLE presence (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  seen_at INTEGER NOT NULL
);
CREATE INDEX idx_presence_seen ON presence(seen_at);
CREATE TABLE presence_hours (
  day TEXT NOT NULL,
  hour INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  via TEXT NOT NULL,
  PRIMARY KEY (day, hour, user_id)
);

-- คนที่เห็นโฆษณา: 1 แถวต่อคนต่อโฆษณาต่อวัน · ad = 'b:<แบนเนอร์>' หรือ 's:<ร้าน>' (การ์ดในรายการร้าน) · เก็บ 90 วัน
CREATE TABLE ad_people (
  ad TEXT NOT NULL,
  day TEXT NOT NULL,
  viewer TEXT NOT NULL,
  hour INTEGER NOT NULL,
  via TEXT NOT NULL,
  tapped INTEGER NOT NULL DEFAULT 0,
  ordered INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ad, day, viewer)
);
CREATE INDEX idx_ad_people_day ON ad_people(day);

-- รีวิว: คำตอบของทีมงานแยกช่องจากคำตอบร้าน (แอปรุ่นเก่าเขียนว่า "ร้านตอบ" จึงห้ามปนกัน) · ลบ = ล้างข้อความและไม่แสดงอีก เก็บแถวไว้กันรีวิวซ้ำ
ALTER TABLE reviews ADD COLUMN team_reply TEXT;
ALTER TABLE reviews ADD COLUMN hidden_note TEXT;
ALTER TABLE reviews ADD COLUMN deleted_at INTEGER;
CREATE INDEX idx_reviews_time ON reviews(created_at);

-- โน้ตทีมงานในแชทและเรื่องร้องเรียน (case): ร้านและลูกค้าไม่เห็น · แยกตารางเพื่อไม่ให้หลุดไปกับข้อความ
CREATE TABLE chat_notes (
  id TEXT PRIMARY KEY,
  side TEXT NOT NULL CHECK (side IN ('shop', 'customer', 'case')),
  ref_id TEXT NOT NULL,
  admin_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_chat_notes ON chat_notes(side, ref_id, created_at);
