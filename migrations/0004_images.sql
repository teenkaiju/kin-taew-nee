-- รูปหน้าร้านและรูปเมนู (เก็บที่เดียวกับสลิป: R2 ถ้ามี ไม่งั้น D1)
ALTER TABLE shops ADD COLUMN image_key TEXT;
ALTER TABLE menu_items ADD COLUMN image_key TEXT;
