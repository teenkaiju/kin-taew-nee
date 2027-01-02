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

-- ลูกค้าเขียนมาก่อนจ่าย และเขียนแล้วยกเลิก: ต้องอยู่ในเมนูแชท แต่ไม่อยู่หน้าออเดอร์ · U302 ยังไม่จ่ายและไม่ได้เขียน = ไม่เห็นที่ไหนเลย
DELETE FROM order_messages WHERE order_id LIKE 'ci-u%';
DELETE FROM order_items WHERE order_id LIKE 'ci-u%';
DELETE FROM orders WHERE id LIKE 'ci-u%';
INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES
 ('ci-u1', 'U301', 'demo-shop-1', 'ci-c3', 'pickup', 'pending_payment', 4000, 0, 4000, 'x', unixepoch() + 86400, unixepoch() - 7200, unixepoch() - 7100),
 ('ci-u2', 'U302', 'demo-shop-1', 'ci-c2', 'pickup', 'pending_payment', 4000, 0, 4000, 'x', unixepoch() + 86400, unixepoch() - 7200, unixepoch() - 7200),
 ('ci-u3', 'U303', 'demo-shop-1', 'ci-c1', 'pickup', 'cancelled', 4000, 0, 4000, 'x', unixepoch() - 7200, unixepoch() - 9000, unixepoch() - 7300);
INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note) VALUES
 ('ci-ul1', 'ci-u1', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 1, NULL, NULL), ('ci-ul2', 'ci-u2', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 1, NULL, NULL), ('ci-ul3', 'ci-u3', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 1, NULL, NULL);
INSERT INTO order_messages (id, order_id, sender, body, created_at) VALUES
 ('ci-um1', 'ci-u1', 'customer', 'ยังมีน่องไก่เหลือไหมครับ', unixepoch() - 7100), ('ci-um3', 'ci-u3', 'customer', 'ขอยกเลิกก่อนนะคะ', unixepoch() - 7400);

-- ออเดอร์ที่ปิดแล้วของวันนี้ กระจายตั้งแต่เที่ยงคืนถึงตอนนี้ (หน้า "เสร็จ" ทั้งวัน ยอดรายชั่วโมง ขายดีวันนี้) · A099 ปิดตั้งแต่ต้นวัน
DELETE FROM order_items WHERE order_id LIKE 'ci-d%';
DELETE FROM orders WHERE id LIKE 'ci-d%';
WITH day AS (SELECT (unixepoch() + 25200) / 86400 * 86400 - 25200 AS m), d(id, code, customer_id, method, status, total, table_label, part) AS (VALUES
 ('ci-d0', 'A099', 'ci-c1', 'pickup', 'completed', 8000, NULL, 0.0), ('ci-d1', 'A088', 'ci-c3', 'dinein', 'completed', 13000, '2', 0.62),
 ('ci-d2', 'A087', 'ci-c2', 'pickup', 'completed', 4000, NULL, 0.7), ('ci-d3', 'A086', 'ci-c1', 'dinein', 'completed', 21000, '6', 0.78),
 ('ci-d4', 'A085', 'ci-c3', 'pickup', 'completed', 9500, NULL, 0.86), ('ci-d5', 'A084', 'ci-c2', 'pickup', 'rejected', 4500, NULL, 0.9))
INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, table_label, qr_payload, qr_expires_at, slip_key, slip_uploaded_at, paid_at, created_at, updated_at)
 SELECT id, code, 'demo-shop-1', customer_id, method, status, total, 0, total, table_label, 'x', m, 'ci/none', m, m, CAST(m + (unixepoch() - m) * part AS INTEGER), CAST(m + (unixepoch() - m) * part AS INTEGER) + 60 FROM d, day;
INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note) VALUES
 ('ci-dl0', 'ci-d0', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 2, NULL, NULL), ('ci-dl1', 'ci-d1', 'demo-i-1-4', 'ข้าวมันไก่ผสม', 5000, 1, NULL, NULL), ('ci-dl2', 'ci-d1', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 2, NULL, NULL),
 ('ci-dl3', 'ci-d2', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 1, NULL, NULL), ('ci-dl4', 'ci-d3', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 4, NULL, NULL), ('ci-dl5', 'ci-d3', 'demo-i-1-4', 'ข้าวมันไก่ผสม', 5000, 1, NULL, NULL),
 ('ci-dl6', 'ci-d4', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 2, NULL, NULL), ('ci-dl7', 'ci-d4', 'demo-i-1-7', 'น้ำเก๊กฮวย', 1500, 1, NULL, NULL), ('ci-dl8', 'ci-d5', 'demo-i-1-3', 'ข้าวมันไก่ทอด', 4500, 1, NULL, NULL);
UPDATE reviews SET tags = '["tasty","fast"]' WHERE order_id = 'ci-o5';

-- ลูกค้าแจ้งว่ายังไม่ได้เงินคืน (ร้านกดยินยอมให้แอดมินดูสลิปได้) ของร้าน demo-shop-1
DELETE FROM disputes WHERE id = 'ci-pd1';
DELETE FROM refunds WHERE id = 'ci-rd1';
INSERT INTO refunds (id, order_id, amount, reason, status, channel, account_no, account_name, bank, deadline_at, created_at, updated_at) VALUES
 ('ci-rd1', 'ci-o7', 4000, 'ของหมด', 'disputed', 'promptpay', NULL, NULL, NULL, unixepoch() - 3600, unixepoch() - 90000, unixepoch() - 600);
INSERT INTO disputes (id, kind, order_id, shop_id, customer_id, status, created_at) VALUES ('ci-pd1', 'refund_not_received', 'ci-o7', 'demo-shop-1', 'ci-c1', 'open', unixepoch() - 600);
-- เมนูราคาเท่าข้าวมันไก่ผสม ไม่มีตัวเลือกบังคับ: ใช้ทดสอบเสนอเมนูแทนในแชท (ออเดอร์ ci-o2)
INSERT INTO menu_items (id, shop_id, category_id, name, description, price, available, sort) VALUES ('ci-i1', 'demo-shop-1', 'demo-cat-1a', 'ข้าวมันไก่สับ', '', 5000, 1, 8)
 ON CONFLICT DO NOTHING;
-- ลูกค้าแนบสลิปส่วนเพิ่มที่ร้านขอแล้ว รอร้านเช็กเงิน (#211) ออเดอร์ ci-o4
DELETE FROM order_extras WHERE id IN ('ci-ch3');
INSERT INTO order_extras (id, order_id, items, note, amount, status, asked_by, slip_key, slip_uploaded_at, created_at, updated_at) VALUES
 ('ci-ch3', 'ci-o4', '[]', 'น้ำจิ้มเพิ่ม 1 ถุง', 3500, 'paid_review', 'shop', 'ci/none', unixepoch() - 70, unixepoch() - 90, unixepoch() - 70);
DELETE FROM order_messages WHERE id IN ('ci-chm3');
INSERT INTO order_messages (id, order_id, sender, body, created_at, kind, meta) VALUES
 ('ci-chm3', 'ci-o4', 'shop', 'ขอเก็บเงินเพิ่ม 35฿: น้ำจิ้มเพิ่ม 1 ถุง', unixepoch() - 90, 'charge', '{"extra_id":"ci-ch3"}');
