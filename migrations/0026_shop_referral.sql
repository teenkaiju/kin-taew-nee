-- ชวนร้านเพื่อนมาเปิด: รหัสชวนของแต่ละร้าน, ร้านที่ชวนมา, เวลาที่จ่าย Token ให้ผู้ชวนแล้ว
ALTER TABLE shops ADD COLUMN ref_code TEXT;
ALTER TABLE shops ADD COLUMN referred_by TEXT;
ALTER TABLE shops ADD COLUMN referral_paid_at INTEGER;
CREATE UNIQUE INDEX idx_shops_ref_code ON shops(ref_code) WHERE ref_code IS NOT NULL;
CREATE INDEX idx_shops_referred ON shops(referred_by) WHERE referred_by IS NOT NULL;
-- Token ที่ผู้ชวนได้ (0 = ปิด) และจำนวนออเดอร์สำเร็จของร้านใหม่ก่อนจ่าย
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('referral_tokens', '100'), ('referral_orders', '20');
