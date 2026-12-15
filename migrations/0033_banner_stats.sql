-- ยอดแสดง/ยอดกดแบนเนอร์หน้าแรก ต่อแบนเนอร์ต่อวัน (เวลาไทย) ให้ร้านดูในหน้า Token และโฆษณา
-- ยอดแสดง: เครื่องเดียวกันนับแบนเนอร์เดิมไม่เกิน 1 ครั้งต่อ 30 นาที (กันซ้ำที่หน้าเว็บ) · ไม่ใช้คิดเงิน
CREATE TABLE IF NOT EXISTS ad_banner_stats (
  banner_id TEXT NOT NULL,
  day TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  taps INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (banner_id, day)
);
