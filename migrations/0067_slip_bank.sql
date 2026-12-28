-- ร้านเปิดตรวจสลิปลูกค้ากับธนาคาร (services/slip-bank.ts) และจำนวนที่ตรวจในเดือนนี้
ALTER TABLE shops ADD COLUMN slip_bank INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN slip_bank_month TEXT;
ALTER TABLE shops ADD COLUMN slip_bank_used INTEGER NOT NULL DEFAULT 0;
