-- ออเดอร์หลายใบพร้อมกันของร้าน demo-shop-1 สำหรับทดสอบแอปร้านค้าบนแท็บเล็ต (GitHub Actions เท่านั้น ใช้หลัง seed-ci-shop.sql)
-- ใหม่ 4 ใบ (ผ่าน 2 · ยอดขาด 1 · ร้านส่ง) · กำลังทำ 5 ใบ · พร้อม 2 ใบ · รันซ้ำได้
DELETE FROM order_messages WHERE order_id LIKE 'ci-t%';
DELETE FROM order_items WHERE order_id LIKE 'ci-t%';
DELETE FROM orders WHERE id LIKE 'ci-t%';
INSERT INTO users (id, email, name, nickname, created_at) VALUES
 ('ci-c4', 'ci-c4@demo.kintaewnee', 'อาร์ม', 'อาร์ม', unixepoch()), ('ci-c5', 'ci-c5@demo.kintaewnee', 'เมย์', 'เมย์', unixepoch()), ('ci-c6', 'ci-c6@demo.kintaewnee', 'ปอนด์', 'ปอนด์', unixepoch())
 ON CONFLICT DO NOTHING;
INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, phone, delivery_lat, delivery_lng, delivery_note, distance_m, table_label, pickup_code, qr_payload, qr_expires_at,
  slip_key, slip_uploaded_at, slip_check, paid_at, created_at, updated_at, queue_no, pickup_at, courier_id, diet_note) VALUES
 ('ci-t1', 'A111', 'demo-shop-1', 'ci-c3', 'delivery', 'slip_review', 10500, 1000, 11500, '0000000000', 13.8212, 100.5142, 'หอพักซอย 5 ห้อง 118', 620, NULL, NULL, 'x', unixepoch() + 600, 'ci/none', unixepoch() - 20,
  '{"qr_read":true,"verdict":"pass","reasons":[],"amount_read":11500,"amount_expected":11500,"amount_match":true,"transfer":{"state":"ok","at":' || (unixepoch() - 60) || ',"ordered":' || (unixepoch() - 90) || '}}', NULL, unixepoch() - 90, unixepoch() - 20, 21, NULL, NULL, 'แพ้ถั่ว'),
 ('ci-t2', 'A112', 'demo-shop-1', 'ci-c4', 'dinein', 'slip_review', 5000, 0, 5000, NULL, NULL, NULL, NULL, NULL, '3', NULL, 'x', unixepoch() + 600, 'ci/none', unixepoch() - 60,
  '{"qr_read":true,"verdict":"pass","reasons":[],"amount_read":5000,"amount_expected":5000,"amount_match":true}', NULL, unixepoch() - 120, unixepoch() - 60, 22, NULL, NULL, NULL),
 ('ci-t3', 'A113', 'demo-shop-1', 'ci-c5', 'pickup', 'slip_review', 9000, 0, 9000, NULL, NULL, NULL, NULL, NULL, NULL, '3306', 'x', unixepoch() + 600, 'ci/none', unixepoch() - 400,
  '{"qr_read":true,"verdict":"pass","reasons":[],"amount_read":8000,"amount_expected":9000,"amount_match":false,"cross":{"ref":"match","payee":"mismatch","time":"mismatch"},"transfer":{"state":"far","at":' || (unixepoch() - 11280) || ',"ordered":' || (unixepoch() - 480) || '}}', NULL, unixepoch() - 480, unixepoch() - 400, 23, unixepoch() + 1500, NULL, NULL),
 ('ci-t4', 'A114', 'demo-shop-1', 'ci-c4', 'delivery', 'preparing', 9500, 1000, 10500, '0000000000', 13.8221, 100.5131, 'หอพักซอย 7 ห้อง 309', 900, NULL, NULL, 'x', unixepoch(), 'ci/none', unixepoch() - 700, NULL, unixepoch() - 620, unixepoch() - 800, unixepoch() - 620, 14, NULL, 'ci-s2', NULL),
 ('ci-t5', 'A115', 'demo-shop-1', 'ci-c5', 'pickup', 'preparing', 5000, 0, 5000, NULL, NULL, NULL, NULL, NULL, NULL, '7702', 'x', unixepoch(), 'ci/none', unixepoch() - 500, NULL, unixepoch() - 460, unixepoch() - 560, unixepoch() - 460, 15, unixepoch() + 600, NULL, NULL),
 ('ci-t6', 'A116', 'demo-shop-1', 'ci-c6', 'dinein', 'preparing', 13500, 0, 13500, NULL, NULL, NULL, NULL, NULL, '1', NULL, 'x', unixepoch(), 'ci/none', unixepoch() - 260, NULL, unixepoch() - 200, unixepoch() - 300, unixepoch() - 200, 16, NULL, NULL, NULL),
 ('ci-t7', 'A117', 'demo-shop-1', 'ci-c6', 'pickup', 'preparing', 4000, 0, 4000, NULL, NULL, NULL, NULL, NULL, NULL, '5150', 'x', unixepoch(), 'ci/none', unixepoch() - 120, NULL, unixepoch() - 80, unixepoch() - 160, unixepoch() - 80, 17, NULL, NULL, NULL),
 ('ci-t8', 'A118', 'demo-shop-1', 'ci-c3', 'delivery', 'delivering', 5000, 1000, 6000, '0000000000', 13.8203, 100.5168, 'ตึกคณะวิศวะ ชั้น 1', 480, NULL, NULL, 'x', unixepoch(), 'ci/none', unixepoch() - 1500, NULL, unixepoch() - 1400, unixepoch() - 1600, unixepoch() - 300, 8, NULL, 'ci-s2', NULL);
INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note) VALUES
 ('ci-tl1', 'ci-t1', 'demo-i-1-4', 'ข้าวมันไก่ผสม', 5000, 1, 'พิเศษ', 'ไม่เอาแตงกวา'), ('ci-tl2', 'ci-t1', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 1, NULL, NULL), ('ci-tl3', 'ci-t1', 'demo-i-1-7', 'น้ำเก๊กฮวย', 1500, 1, NULL, NULL),
 ('ci-tl4', 'ci-t2', 'demo-i-1-2', 'ข้าวมันไก่ต้ม พิเศษ', 5000, 1, NULL, 'น้ำจิ้มแยก'), ('ci-tl5', 'ci-t3', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 2, NULL, NULL), ('ci-tl6', 'ci-t3', 'demo-i-1-6', 'น้ำเปล่า', 1000, 1, NULL, NULL),
 ('ci-tl7', 'ci-t4', 'demo-i-1-4', 'ข้าวมันไก่ผสม', 5000, 1, NULL, NULL), ('ci-tl8', 'ci-t4', 'demo-i-1-3', 'ข้าวมันไก่ทอด', 4500, 1, NULL, 'กรอบๆ'), ('ci-tl9', 'ci-t5', 'demo-i-1-2', 'ข้าวมันไก่ต้ม พิเศษ', 5000, 1, NULL, NULL),
 ('ci-tla', 'ci-t6', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 3, NULL, 'หนังน้อย 1 จาน'), ('ci-tlb', 'ci-t6', 'demo-i-1-7', 'น้ำเก๊กฮวย', 1500, 1, NULL, NULL), ('ci-tlc', 'ci-t7', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 1, NULL, NULL),
 ('ci-tld', 'ci-t8', 'demo-i-1-4', 'ข้าวมันไก่ผสม', 5000, 1, NULL, NULL);
INSERT INTO order_messages (id, order_id, sender, body, created_at, kind) VALUES
 ('ci-tm1', 'ci-t8', 'customer', 'ฝากไว้หน้าห้องได้เลยครับ', unixepoch() - 280, 'text'), ('ci-tm2', 'ci-t8', 'shop', 'กำลังออกจากร้านแล้ว', unixepoch() - 240, 'text'), ('ci-tm3', 'ci-t1', 'customer', 'ขอช้อนส้อมด้วยนะ', unixepoch() - 15, 'text')
 ON CONFLICT DO NOTHING;
