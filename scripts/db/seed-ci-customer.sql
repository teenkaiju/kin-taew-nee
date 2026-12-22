-- ข้อมูลจำลองฝั่งลูกค้าสำหรับทดสอบแอปลูกค้าอัตโนมัติใน GitHub Actions (ฐานข้อมูลในเครื่องของ Actions เท่านั้น ห้ามรันกับของจริง)
-- ใช้หลัง seed-ci-shop.sql · เข้าแบบทดลองเป็นลูกค้า (1234/1234) = ลูกค้า ci-c2 ที่มีออเดอร์ แชท ที่อยู่ และของโปรดครบ
UPDATE users SET terms_version = '2026-12-11', terms_at = unixepoch(), diet_json = '{"allergies":["ถั่ว"],"spice":null,"diets":[],"note":"ไม่ใส่ผักชี"}' WHERE id = 'ci-c2';
-- แทนที่ trigger ของ seed-ci-shop.sql: เพิ่มบัญชีลูกค้าทดลอง (ลำดับการทำงานของ trigger สองตัวบนตารางเดียวกันไม่แน่นอน จึงรวมเป็นตัวเดียว)
DROP TRIGGER ci_grant;
CREATE TRIGGER ci_grant AFTER INSERT ON app_grants WHEN NEW.via = 'demo' BEGIN
  UPDATE app_grants SET via = 'google', user_id = CASE NEW.user_id WHEN 'demo-owner-4' THEN 'ci-s1' WHEN 'demo-owner-5' THEN 'ci-s2' WHEN 'demo-try-customer' THEN 'ci-c2' ELSE NEW.user_id END WHERE id = NEW.id;
END;
DROP TRIGGER ci_session;
CREATE TRIGGER ci_session AFTER INSERT ON sessions WHEN NEW.via = 'demo' BEGIN
  UPDATE sessions SET via = 'google', user_id = CASE NEW.user_id WHEN 'demo-owner-4' THEN 'ci-s1' WHEN 'demo-owner-5' THEN 'ci-s2' WHEN 'demo-try-customer' THEN 'ci-c2' ELSE NEW.user_id END WHERE id = NEW.id;
END;
INSERT INTO favorites (user_id, shop_id, created_at) VALUES ('ci-c2', 'demo-shop-1', unixepoch()), ('ci-c2', 'demo-shop-4', unixepoch());
INSERT INTO favorite_menus (user_id, menu_item_id, created_at) VALUES ('ci-c2', 'demo-i-1-1', unixepoch()), ('ci-c2', 'demo-i-1-3', unixepoch());
INSERT INTO saved_addresses (id, user_id, label, note, lat, lng, is_default, created_at) VALUES
 ('ci-a1', 'ci-c2', 'หอพัก', 'ตึก 2 ห้อง 204', 13.8203, 100.5139, 1, unixepoch()), ('ci-a2', 'ci-c2', 'ตึกคณะวิศวะ', 'หน้าลิฟต์ชั้น 1', 13.8189, 100.5147, 0, unixepoch());
INSERT INTO notifications (id, user_id, kind, title, body, url, created_at) VALUES
 ('ci-cn1', 'ci-c2', 'order', 'ร้านรับออเดอร์แล้ว', 'ออเดอร์ #A102 กำลังทำ', '/orders/ci-o2', unixepoch() - 1300);
-- คำขอเพิ่มเมนูใน seed-ci-shop.sql ใช้ชื่อช่องไม่ตรงกับของจริง (item_id) แอปลูกค้าจึงอ่านแชทไม่ได้
UPDATE order_extras SET items = replace(items, '"menu_item_id"', '"item_id"') WHERE id = 'ci-x1';
-- ออเดอร์ของ ci-c2 อีกสองใบสำหรับหน้าออเดอร์บนแท็บเล็ต: พร้อมรับ (รหัสตัวใหญ่) และกำลังส่ง (แผนที่กับแชท)
INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, phone, delivery_lat, delivery_lng, delivery_note, distance_m, table_label, pickup_code, qr_payload, qr_expires_at,
  slip_key, slip_uploaded_at, paid_at, created_at, updated_at, queue_no, discount, discount_code) VALUES
 ('ci-u1', 'A121', 'demo-shop-1', 'ci-c2', 'pickup', 'ready', 10500, 0, 10000, NULL, NULL, NULL, NULL, NULL, NULL, '4821', 'x', unixepoch(), 'ci/none', unixepoch() - 900, unixepoch() - 880, unixepoch() - 1000, unixepoch() - 60, 12, 500, 'KMUTNB5'),
 ('ci-u2', 'A122', 'demo-shop-1', 'ci-c2', 'delivery', 'delivering', 10500, 1000, 11500, '0000000000', 13.8203, 100.5139, 'หอพักซอย 3 ห้อง 204', 640, NULL, NULL, 'x', unixepoch(), 'ci/none', unixepoch() - 1500, unixepoch() - 1450, unixepoch() - 1600, unixepoch() - 200, 8, 0, NULL);
INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note) VALUES
 ('ci-ul1', 'ci-u1', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4500, 2, 'พิเศษ', 'ไม่เอาแตงกวา'), ('ci-ul2', 'ci-u1', 'demo-i-1-7', 'น้ำเก๊กฮวย', 1500, 1, NULL, NULL),
 ('ci-ul3', 'ci-u2', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4500, 2, 'พิเศษ', 'ไม่เอาแตงกวา'), ('ci-ul4', 'ci-u2', 'demo-i-1-7', 'น้ำเก๊กฮวย', 1500, 1, NULL, NULL);
INSERT INTO order_messages (id, order_id, sender, body, created_at, kind) VALUES
 ('ci-um1', 'ci-u2', 'shop', 'รับออเดอร์แล้วค่ะ ทำให้เลย', unixepoch() - 1400, 'text'), ('ci-um2', 'ci-u2', 'customer', 'ขอบคุณครับ ฝากวางหน้าห้องได้เลย', unixepoch() - 1350, 'text'), ('ci-um3', 'ci-u2', 'shop', 'ได้ค่ะ น้องเจกำลังออกไปส่งนะคะ', unixepoch() - 190, 'text');
