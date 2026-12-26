-- เว็บกลาง (/web): ข่าวและบล็อกที่แอดมินเขียน (เจ้าของสั่ง 27 ธ.ค. 2569)
CREATE TABLE site_posts (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  excerpt TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'update',
  cover_key TEXT,
  cover_big TEXT NOT NULL DEFAULT '',
  cover_small TEXT NOT NULL DEFAULT '',
  blocks TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  publish_at INTEGER,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_site_posts_live ON site_posts(status, publish_at);

-- ร่าง 3 เรื่องให้เจ้าของอ่านและกดขึ้นเว็บเอง (ยังไม่มีใครเห็น)
INSERT INTO site_posts (id, slug, title, excerpt, category, cover_big, cover_small, blocks, created_at, updated_at) VALUES
('draft-chat-24h', 'chat-24h', 'ออเดอร์จบแล้ว ยังแชทกับร้านต่อได้อีก 24 ชั่วโมง', 'ลืมของ อยากถามเมนู หรือแค่ขอบคุณ ก็ยังทักร้านได้', 'update', '24 ชม.', 'แชทต่อได้หลังออเดอร์จบ',
 '[{"t":"p","text":"เดิมช่องแชทปิดทันทีที่ออเดอร์จบ หลายเรื่องเพิ่งนึกได้หลังจากนั้น ตอนนี้ทักร้านต่อได้แล้ว"},{"t":"h","text":"อะไรเปลี่ยนไปบ้าง"},{"t":"p","text":"ลูกค้าและร้านส่งข้อความหากันได้อีก 24 ชั่วโมงหลังออเดอร์จบ\nลบแชทออกจากรายการของตัวเองได้ อีกฝ่ายยังเห็นตามปกติ\nครบ 24 ชั่วโมงแล้ว ข้อความจะถูกลบออกจากระบบ"},{"t":"btn","text":"เปิดกินแถวนี้","url":"/"}]', unixepoch(), unixepoch()),
('draft-new-qr', 'new-qr', 'QR หมดเวลา ขอใหม่ได้ ไม่ต้องสั่งใหม่', 'จ่ายไม่ทัน 10 นาที กดขอ QR ใหม่ในออเดอร์เดิมได้เลย', 'update', '10:00', 'QR มีอายุ 10 นาที',
 '[{"t":"p","text":"QR พร้อมเพย์ของแต่ละออเดอร์มีอายุ 10 นาที ถ้าจ่ายไม่ทัน กดขอ QR ใหม่ในหน้าออเดอร์เดิมได้ เมนูและหมายเหตุที่เลือกไว้ยังอยู่ครบ"},{"t":"p","text":"ถ้าโอนไปแล้วแต่ยังไม่ได้แนบสลิป ไม่ต้องโอนซ้ำ ให้แนบสลิปเดิม แล้วร้านจะตรวจให้"}]', unixepoch(), unixepoch()),
('draft-why-queue', 'why-queue', 'ทำไมเราบอกจำนวนคิว แทนที่จะบอกเวลาเป็นนาที', 'เวลาทำอาหารเดายาก แต่จำนวนคิวนับได้จริง', 'story', '2 คิว', 'ก่อนหน้าคุณ',
 '[{"t":"p","text":"แต่ละเมนูใช้เวลาไม่เท่ากัน และช่วงเที่ยงร้านยุ่งกว่าปกติ ถ้าบอกเป็นนาที ตัวเลขจึงคลาดเคลื่อนได้ง่าย"},{"t":"h","text":"คิวเป็นเรื่องที่นับได้จริง"},{"t":"p","text":"แอปจึงบอกว่าก่อนหน้าคุณมีกี่ออเดอร์ ตัวเลขลดลงทุกครั้งที่ร้านทำเสร็จ"}]', unixepoch(), unixepoch());
