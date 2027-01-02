-- หน้าต่างตอนเปิดแอป ชุดการ์ดที่แอดมินสร้าง และรูปที่ไม่มีใครใช้ (เจ้าของสั่ง 2 ม.ค. 2570 · #313)
-- สวิตช์และข้อความแถบปักหมุดเก็บใน platform_settings (home_popups_on, pin_customer, pin_shop)
CREATE TABLE home_popups (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'ours',          -- ours | ad | news
  layout TEXT NOT NULL DEFAULT 'card',        -- card | poster
  image_key TEXT,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  cta TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL DEFAULT '',            -- shared/home-extras.ts
  shop_id TEXT,                               -- เฉพาะโฆษณาร้าน
  audience TEXT NOT NULL DEFAULT 'all',       -- all | new | ordered
  often TEXT NOT NULL DEFAULT 'once',         -- once | daily
  starts_at INTEGER NOT NULL,
  ends_at INTEGER,
  status TEXT NOT NULL DEFAULT 'draft',       -- draft | on | stopped
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE home_groups (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'shops',         -- shops | tiles
  title TEXT NOT NULL DEFAULT '',
  sub TEXT NOT NULL DEFAULT '',
  cover TEXT NOT NULL DEFAULT 'text',         -- text | left | wide
  image_key TEXT,
  color TEXT NOT NULL DEFAULT '#FFE4D6',
  rule TEXT,                                  -- free | code | new | rating · NULL = แอดมินเลือกร้านเอง
  shop_ids TEXT NOT NULL DEFAULT '[]',
  tiles TEXT NOT NULL DEFAULT '[]',
  page TEXT NOT NULL DEFAULT 'home',          -- home | search | received
  spot TEXT NOT NULL DEFAULT 'banner',
  sort INTEGER NOT NULL DEFAULT 0,
  paid INTEGER NOT NULL DEFAULT 0,            -- ร้านจ่ายเพื่ออยู่ในชุด = ขึ้นป้าย "โฆษณา"
  starts_at INTEGER NOT NULL,
  ends_at INTEGER,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
-- คนเห็นและคนกด: 1 แถวต่อคนต่ออัน · ลบหลัง 90 วันหรือเมื่อลบบัญชี
CREATE TABLE home_seen (
  item TEXT NOT NULL,
  viewer TEXT NOT NULL,
  tapped INTEGER NOT NULL DEFAULT 0,
  seen_at INTEGER NOT NULL,
  PRIMARY KEY (item, viewer)
) WITHOUT ROWID;
CREATE INDEX idx_home_seen_at ON home_seen (seen_at);
CREATE INDEX idx_home_seen_viewer ON home_seen (viewer);
-- รูปที่ไม่มีใครใช้: ตั้งแต่เมื่อไร · ครบ 7 วันติดกันจึงลบ
CREATE TABLE stale_images (key TEXT PRIMARY KEY, since INTEGER NOT NULL) WITHOUT ROWID;
