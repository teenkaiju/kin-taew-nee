-- แบนเนอร์ต้องให้แอดมินตรวจก่อนขึ้นหน้าแรก (ร้านจองแล้วรอ ไม่ผ่าน = คืน Token เต็ม)
-- เพิ่มคอลัมน์อย่างเดียว แบนเนอร์เดิมถือว่าผ่านการตรวจแล้ว
ALTER TABLE ad_banners ADD COLUMN review TEXT NOT NULL DEFAULT 'approved' CHECK (review IN ('pending', 'approved', 'rejected'));
ALTER TABLE ad_banners ADD COLUMN review_note TEXT;
ALTER TABLE ad_banners ADD COLUMN reviewed_at INTEGER;
CREATE INDEX IF NOT EXISTS idx_banners_review ON ad_banners(review, status);
