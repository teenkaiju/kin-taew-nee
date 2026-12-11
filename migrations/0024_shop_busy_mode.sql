-- โหมดยุ่งของร้าน: บวกเวลาทำชั่วคราว + พักการส่งชั่วคราว (หมดเวลาแล้วกลับปกติเอง ดู shared/busy.ts)
ALTER TABLE shops ADD COLUMN busy_extra_min INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN busy_until INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN delivery_pause_until INTEGER NOT NULL DEFAULT 0;
