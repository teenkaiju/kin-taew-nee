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
