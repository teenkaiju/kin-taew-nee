-- ตัวเลือกเมนู (ขนาด/ท็อปปิ้ง) เก็บเป็น JSON ต่อเมนู
ALTER TABLE menu_items ADD COLUMN options TEXT NOT NULL DEFAULT '[]';
-- ตัวเลือกที่ลูกค้าเลือก + หมายเหตุ ต่อรายการในออเดอร์
ALTER TABLE order_items ADD COLUMN options_text TEXT;
ALTER TABLE order_items ADD COLUMN note TEXT;
-- หมวดอาหารของร้าน (ใช้กรองหน้าแรก)
ALTER TABLE shops ADD COLUMN cuisine TEXT;
