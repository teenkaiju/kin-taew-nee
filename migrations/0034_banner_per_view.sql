-- แบนเนอร์คิดต่อครั้งที่แสดง (ผู้ใช้เลือก 15 ธ.ค. 2026): 10 Token ต่อการแสดง 150 ครั้ง งบขั้นต่ำวันละ 40 Token
-- แบนเนอร์เหมา 7 วันที่จองไว้แล้วยังแสดงต่อจนครบ (billing = 'flat')
ALTER TABLE ad_banners ADD COLUMN billing TEXT NOT NULL DEFAULT 'flat' CHECK (billing IN ('flat', 'per_view'));
ALTER TABLE ad_banners ADD COLUMN daily_budget INTEGER NOT NULL DEFAULT 0;

-- ยอดแสดงที่คิดเงิน และ Token ที่หักไปแล้วต่อวัน
ALTER TABLE ad_banner_stats ADD COLUMN billed_views INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ad_banner_stats ADD COLUMN cost INTEGER NOT NULL DEFAULT 0;

-- กันปั่นยอด: ผู้ชม (บัญชีหรือ IP แฮช) นับได้ 1 ครั้งต่อแบนเนอร์ต่อช่วง 30 นาที (slot = เวลา / 1800) · ลบทิ้งหลัง 2 วัน
CREATE TABLE IF NOT EXISTS ad_banner_viewers (
  banner_id TEXT NOT NULL,
  viewer TEXT NOT NULL,
  slot INTEGER NOT NULL,
  PRIMARY KEY (banner_id, viewer, slot)
);
CREATE INDEX IF NOT EXISTS idx_banner_viewers_slot ON ad_banner_viewers(slot);

INSERT OR IGNORE INTO platform_settings (key, value) VALUES
  ('banner_view_tokens', '10'),
  ('banner_view_count', '150'),
  ('banner_min_daily_budget', '40');
