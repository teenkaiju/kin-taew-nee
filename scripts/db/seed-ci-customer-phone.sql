-- ข้อมูลเพิ่มสำหรับทดสอบหน้ามือถือของแอปลูกค้าใน GitHub Actions (ฐานข้อมูลในเครื่องของ Actions เท่านั้น ห้ามรันกับของจริง)
-- ใช้หลัง seed-ci-customer.sql · ลูกค้า ci-c2 มีออเดอร์ครบทุกหน้า: รอจ่าย พร้อมรับ เพิ่งจบ (ยังไม่ให้คะแนน) และคืนเงินแล้ว
-- มือถือใช้ออเดอร์ชุดของตัวเอง เอาสองใบของหน้าแท็บเล็ตออก (รหัสรับซ้ำกัน)
DELETE FROM order_shop_notes WHERE order_id IN ('ci-u1', 'ci-u2');
DELETE FROM order_messages WHERE order_id IN ('ci-u1', 'ci-u2');
DELETE FROM order_items WHERE order_id IN ('ci-u1', 'ci-u2');
DELETE FROM orders WHERE id IN ('ci-u1', 'ci-u2');
-- ออเดอร์ที่หน้าแท็บเล็ตเพิ่งสั่งไว้ (QR หมดอายุแล้ว) ย้ายไปเป็นของลูกค้าอีกคน
UPDATE orders SET customer_id = 'ci-c1' WHERE customer_id = 'ci-c2' AND id NOT LIKE 'ci-%';
INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, phone, delivery_lat, delivery_lng, delivery_note, distance_m, table_label, pickup_code, qr_payload, qr_expires_at,
  slip_key, slip_uploaded_at, slip_check, paid_at, created_at, updated_at, queue_no, pickup_at, discount, discount_code, promo_discount, promo_text, courier_id, diet_note, platform_discount) VALUES
 ('ci-p1', 'A110', 'demo-shop-4', 'ci-c2', 'pickup', 'pending_payment', 10500, 0, 10000, NULL, NULL, NULL, NULL, NULL, NULL, '5521', '00020101021229370016A000000677010111011300668123456785802TH5406100.0053037646304ABCD', unixepoch() + 3600, NULL, NULL, NULL, NULL, unixepoch() - 60, unixepoch() - 60, NULL, NULL, 0, NULL, 500, 'ลดเที่ยงวัน', NULL, NULL, 0),
 ('ci-p2', 'A111', 'demo-shop-2', 'ci-c2', 'pickup', 'ready', 10500, 0, 10000, NULL, NULL, NULL, NULL, NULL, NULL, '4821', 'x', unixepoch(), 'ci/none', unixepoch() - 1400, NULL, unixepoch() - 1300, unixepoch() - 1500, unixepoch() - 100, 12, NULL, 0, NULL, 500, 'ลดเที่ยงวัน', NULL, NULL, 0),
 ('ci-p3', 'A112', 'demo-shop-2', 'ci-c2', 'pickup', 'completed', 5500, 0, 5500, NULL, NULL, NULL, NULL, NULL, NULL, '6110', 'x', unixepoch(), 'ci/none', unixepoch() - 176000, NULL, unixepoch() - 176000, unixepoch() - 176200, unixepoch() - 174000, 3, NULL, 0, NULL, 0, NULL, NULL, NULL, 0),
 ('ci-p4', 'A113', 'demo-shop-5', 'ci-c2', 'pickup', 'rejected', 8000, 0, 8000, NULL, NULL, NULL, NULL, NULL, NULL, '7110', 'x', unixepoch(), 'ci/none', unixepoch() - 432000, NULL, NULL, unixepoch() - 432200, unixepoch() - 430000, 5, NULL, 0, NULL, 0, NULL, NULL, NULL, 0);
INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note) VALUES
 ('ci-pl1', 'ci-p1', 'demo-i-4-1', 'กะเพราหมูสับ', 5250, 2, 'ไข่ดาว', 'เผ็ดน้อย'),
 ('ci-pl2', 'ci-p2', 'demo-i-2-1', 'ก๋วยเตี๋ยวเรือน้ำตก หมู', 4500, 2, 'พิเศษ', 'ไม่ใส่ผักชี'), ('ci-pl3', 'ci-p2', 'demo-i-2-3', 'ก๋วยเตี๋ยวน้ำใส หมู', 1500, 1, NULL, NULL),
 ('ci-pl4', 'ci-p3', 'demo-i-2-1', 'ก๋วยเตี๋ยวเรือน้ำตก หมู', 5500, 1, NULL, NULL), ('ci-pl5', 'ci-p4', 'demo-i-5-1', 'ส้มตำไทย', 8000, 1, NULL, NULL);
-- เพิ่มเมนูในแชทที่ร้านยืนยันเงินแล้ว (ใบเสร็จต้องนับรวม)
INSERT INTO order_extras (id, order_id, items, note, amount, status, slip_key, slip_uploaded_at, created_at, updated_at) VALUES
 ('ci-px1', 'ci-p2', '[{"item_id":"demo-i-2-3","name":"ก๋วยเตี๋ยวน้ำใส หมู","qty":1,"price":1500}]', '', 1500, 'paid', 'ci/none', unixepoch() - 800, unixepoch() - 900, unixepoch() - 780);
INSERT INTO refunds (id, order_id, amount, reason, status, channel, account_no, account_name, bank, deadline_at, created_at, updated_at) VALUES
 ('ci-pr1', 'ci-p4', 8000, 'ของหมด', 'done', 'promptpay', NULL, NULL, NULL, unixepoch() - 300000, unixepoch() - 430000, unixepoch() - 400000);
INSERT INTO order_messages (id, order_id, sender, body, created_at, kind, meta) VALUES
 ('ci-pm1', 'ci-p2', 'customer', 'ฝากไม่ใส่ผักชีด้วยนะ', unixepoch() - 1300, 'text', NULL), ('ci-pm2', 'ci-p2', 'shop', 'ได้เลย อีกแป๊บเสร็จ', unixepoch() - 700, 'text', NULL);
INSERT INTO notifications (id, user_id, kind, title, body, url, created_at) VALUES
 ('ci-pn1', 'ci-c2', 'order_ready', 'อาหารพร้อมแล้ว', '#A111 มารับได้เลย รหัส 4821', '/o/ci-p2', unixepoch() - 100),
 ('ci-pn2', 'ci-c2', 'chat', 'ก๋วยเตี๋ยวเรือลุงชัย ส่งข้อความ', 'ได้เลย อีกแป๊บเสร็จ', '/o/ci-p2', unixepoch() - 700),
 ('ci-pn4', 'ci-c2', 'slip_passed', 'สลิปผ่านแล้ว 105฿', 'ก๋วยเตี๋ยวเรือลุงชัย · #A111 รอร้านกดรับออเดอร์', '/o/ci-p2', unixepoch() - 900),
 ('ci-pn5', 'ci-c2', 'refund_sent', 'ร้านโอนคืนแล้ว 45฿', 'ข้าวมันไก่ป้าแดง · #A106 เช็กบัญชีแล้วกดยืนยัน', '/o/ci-p3', unixepoch() - 90000),
 ('ci-pn3', 'ci-c2', 'review_ask', 'มื้อเมื่อวานเป็นไงบ้าง', 'ให้คะแนนก๋วยเตี๋ยวเรือลุงชัยได้เลย', '/o/ci-p3', unixepoch() - 100000);
UPDATE platform_settings SET value = '1' WHERE key = 'invite_enabled';
UPDATE platform_settings SET value = '2000' WHERE key IN ('invite_friend_amount', 'invite_reward_amount');
UPDATE users SET invite_code = 'MINT24' WHERE id = 'ci-c2';
-- ร้านแจ้งว่าไม่ได้รับเงินของออเดอร์เก่า 1 ใบ
INSERT INTO disputes (id, kind, order_id, shop_id, customer_id, status, created_at) VALUES ('ci-pd1', 'payment_not_received', 'ci-p3', 'demo-shop-2', 'ci-c2', 'open', unixepoch() - 170000);
-- ร้านขอเก็บเงินเพิ่มด้วย QR (#211): รอจ่าย และใบที่ร้านเช็กแล้วไม่พบเงิน
INSERT INTO order_extras (id, order_id, items, note, amount, status, asked_by, slip_key, slip_uploaded_at, created_at, updated_at) VALUES
 ('ci-ch1', 'ci-o2', '[]', 'น้ำจิ้มเพิ่ม 1 ถุง', 2000, 'accepted', 'shop', 'ci/none', (SELECT created_at FROM order_messages WHERE id = 'ci-sw1') - 30, (SELECT created_at FROM order_messages WHERE id = 'ci-sw1') - 60, (SELECT created_at FROM order_messages WHERE id = 'ci-sw1') - 25),
 ('ci-ch2', 'ci-o2', '[]', 'ค่าส่งเพิ่ม', 3500, 'accepted', 'shop', NULL, NULL, (SELECT created_at FROM order_messages WHERE id = 'ci-sw1') - 20, (SELECT created_at FROM order_messages WHERE id = 'ci-sw1') - 20);
INSERT INTO order_messages (id, order_id, sender, body, created_at, kind, meta) VALUES
 ('ci-chm1', 'ci-o2', 'shop', 'ขอเก็บเงินเพิ่ม 20฿: น้ำจิ้มเพิ่ม 1 ถุง', (SELECT created_at FROM order_messages WHERE id = 'ci-sw1') - 60, 'charge', '{"extra_id":"ci-ch1"}'),
 ('ci-chm2', 'ci-o2', 'shop', 'ขอเก็บเงินเพิ่ม 35฿: ค่าส่งเพิ่ม', (SELECT created_at FROM order_messages WHERE id = 'ci-sw1') - 20, 'charge', '{"extra_id":"ci-ch2"}');
