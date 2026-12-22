-- ออเดอร์ใหม่ใบเดียวที่จ่ายครบ ของร้าน demo-shop-2 (shop2) สำหรับทดสอบหน้ารับออเดอร์ใบเดียวบนมือถือ
-- GitHub Actions เท่านั้น ใช้หลัง seed-ci-shop.sql และ seed-ci-tablet.sql · รันซ้ำได้
DELETE FROM order_messages WHERE order_id = 'ci-p1';
DELETE FROM order_items WHERE order_id = 'ci-p1';
DELETE FROM orders WHERE id = 'ci-p1';
INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, phone, delivery_lat, delivery_lng, delivery_note, distance_m, qr_payload, qr_expires_at,
  slip_key, slip_uploaded_at, slip_check, created_at, updated_at, queue_no) VALUES
 ('ci-p1', 'B201', 'demo-shop-2', 'ci-c3', 'delivery', 'slip_review', 13000, 1000, 14000, '0000000000', 13.8212, 100.5142, 'หอพักซอย 5 ห้อง 118', 620, 'x', unixepoch() + 600, 'ci/none', unixepoch() - 20,
  '{"qr_read":true,"verdict":"pass","reasons":[],"amount_read":14000,"amount_expected":14000,"amount_match":true}', unixepoch() - 90, unixepoch() - 20, 13);
INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note) VALUES
 ('ci-pl1', 'ci-p1', 'demo-i-2-1', 'ก๋วยเตี๋ยวเรือน้ำตก หมู', 4000, 2, 'เส้นเล็ก', 'ไม่ใส่ถั่วงอก'), ('ci-pl2', 'ci-p1', 'demo-i-2-4', 'เกาเหลาเรือ', 5000, 1, NULL, NULL);

-- ลูกค้าแจ้งว่ายังไม่ได้เงินคืน (ร้านกดยินยอมให้แอดมินดูสลิปได้) ของร้าน demo-shop-1
DELETE FROM disputes WHERE id = 'ci-pd1';
DELETE FROM refunds WHERE id = 'ci-rd1';
INSERT INTO refunds (id, order_id, amount, reason, status, channel, account_no, account_name, bank, deadline_at, created_at, updated_at) VALUES
 ('ci-rd1', 'ci-o7', 4000, 'ของหมด', 'disputed', 'promptpay', NULL, NULL, NULL, unixepoch() - 3600, unixepoch() - 90000, unixepoch() - 600);
INSERT INTO disputes (id, kind, order_id, shop_id, customer_id, status, created_at) VALUES ('ci-pd1', 'refund_not_received', 'ci-o7', 'demo-shop-1', 'ci-c1', 'open', unixepoch() - 600);
