-- ข้อมูลจำลองของร้าน demo-shop-1 สำหรับทดสอบแอปร้านค้าอัตโนมัติใน GitHub Actions (ฐานข้อมูลในเครื่องของ Actions เท่านั้น ห้ามรันกับของจริง)
-- ใช้หลัง seed-demo.sql + seed-demo-photos.sql · ให้ทุกหน้าของแอปมีข้อมูลครบทุกแบบ
-- เงินเป็นสตางค์ · เบอร์และเลขบัญชีเป็นเลขปลอม

UPDATE users SET nickname = name, terms_version = '2026-12-11', terms_at = unixepoch(), shop_terms_version = '2026-12-11', shop_terms_at = unixepoch() WHERE id LIKE 'demo-owner-%';
INSERT INTO users (id, email, name, nickname, created_at) VALUES
 ('ci-c1', 'ci-c1@demo.kintaewnee', 'มินท์', 'มินท์', unixepoch()), ('ci-c2', 'ci-c2@demo.kintaewnee', 'ต้น', 'ต้น', unixepoch()),
 ('ci-c3', 'ci-c3@demo.kintaewnee', 'ฟ้า', 'ฟ้า', unixepoch()), ('ci-s1', 'ci-s1@demo.kintaewnee', 'พี่หนึ่ง', 'หนึ่ง', unixepoch()), ('ci-s2', 'ci-s2@demo.kintaewnee', 'น้องเจ', 'เจ', unixepoch());
UPDATE users SET terms_version = '2026-12-11', terms_at = unixepoch(), shop_terms_version = '2026-12-11', shop_terms_at = unixepoch() WHERE id LIKE 'ci-s%';

-- CI ล็อกอินใหม่ทุกหน้า: ไม่ให้ติดจำกัดจำนวนครั้ง
CREATE TRIGGER ci_rate AFTER UPDATE ON rate_limits WHEN NEW.count > 1 BEGIN
  UPDATE rate_limits SET count = 0 WHERE key = NEW.key;
END;
-- บัญชีทดลองแก้ข้อมูลได้ไม่กี่อย่าง (demoGuard) ใน CI ให้เข้าแบบบัญชีจริงเพื่อลองกดบันทึกได้ทุกหน้า
-- shop4 = พนักงานหน้าร้านของร้านแรก · shop5 = พนักงานส่งของร้านแรก
CREATE TRIGGER ci_session AFTER INSERT ON sessions WHEN NEW.via = 'demo' BEGIN
  UPDATE sessions SET via = 'google', user_id = CASE NEW.user_id WHEN 'demo-owner-4' THEN 'ci-s1' WHEN 'demo-owner-5' THEN 'ci-s2' ELSE NEW.user_id END WHERE id = NEW.id;
END;
CREATE TRIGGER ci_grant AFTER INSERT ON app_grants WHEN NEW.via = 'demo' BEGIN
  UPDATE app_grants SET via = 'google', user_id = CASE NEW.user_id WHEN 'demo-owner-4' THEN 'ci-s1' WHEN 'demo-owner-5' THEN 'ci-s2' ELSE NEW.user_id END WHERE id = NEW.id;
END;

UPDATE shops SET token_balance = 420, rating_sum = 14, rating_count = 3, ref_code = 'CHKN24', slot_capacity = 4, queue_minutes_auto = 4, payshop_enabled = 1,
  -- วันนี้และพรุ่งนี้เปิดทั้งวันเสมอ ไม่งั้นผลทดสอบขึ้นกับวันที่รัน · อีก 3 วันหยุด อีก 4 วันเปิดสองช่วง
  hours = json_set('{"auto":true,"days":[[[0,1440]],[[0,1440]],[[0,1440]],[[0,1440]],[[0,1440]],[[0,1440]],[[0,1440]]]}',
    '$.days[' || ((strftime('%w', 'now', '+7 hours') + 3) % 7) || ']', json('[]'),
    '$.days[' || ((strftime('%w', 'now', '+7 hours') + 4) % 7) || ']', json('[[420,840],[1020,1200]]')),
  closures = json_array(json_object('from', date('now', '+7 hours', '+9 days'), 'to', date('now', '+7 hours', '+11 days'), 'note', 'กลับบ้านช่วงปีใหม่'))
 WHERE id = 'demo-shop-1';

INSERT INTO ingredients (id, shop_id, name, available, sort, created_at) VALUES ('ci-g1', 'demo-shop-1', 'ไก่ต้ม', 1, 1, unixepoch()), ('ci-g2', 'demo-shop-1', 'ไก่ทอด', 0, 2, unixepoch());
UPDATE menu_items SET ingredients = '["ci-g1"]' WHERE id = 'demo-i-1-1';
UPDATE menu_items SET ingredients = '["ci-g2"]' WHERE id = 'demo-i-1-3';

INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('ci-st1', 'demo-shop-1', 'ci-s1', 'front', unixepoch()), ('ci-st2', 'demo-shop-1', 'ci-s2', 'delivery', unixepoch());
INSERT INTO staff_invites (code, shop_id, role, created_by, created_at, expires_at) VALUES ('K7M2QX', 'demo-shop-1', 'front', 'demo-owner-1', unixepoch(), unixepoch() + 90000);

INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, phone, delivery_lat, delivery_lng, delivery_note, distance_m, table_label, pickup_code, qr_payload, qr_expires_at,
  slip_key, slip_uploaded_at, slip_check, paid_at, created_at, updated_at, queue_no, pickup_at, discount, discount_code, promo_discount, promo_text, courier_id, diet_note, platform_discount) VALUES
 ('ci-o1', 'A101', 'demo-shop-1', 'ci-c1', 'pickup', 'slip_review', 9500, 0, 9000, NULL, NULL, NULL, NULL, NULL, NULL, '4821', 'x', unixepoch() + 600, 'ci/none', unixepoch() - 420,
  json_object('qr_read', json('true'), 'bank_code', '014', 'bank_name', 'ไทยพาณิชย์', 'ref_tail', '9K2F', 'slip_date', date('now', '+7 hours'), 'verdict', 'pass', 'reasons', json('[]')), NULL, unixepoch() - 600, unixepoch() - 420, 12, NULL, 500, 'KMUTNB5', 0, NULL, NULL, 'แพ้ถั่ว', 0),
 ('ci-o2', 'A102', 'demo-shop-1', 'ci-c2', 'delivery', 'preparing', 8500, 1000, 9500, '0000000000', 13.8203, 100.5139, 'หอพักซอย 3 ห้อง 204', 640, NULL, NULL, 'x', unixepoch(), 'ci/none', unixepoch() - 1500, NULL, unixepoch() - 1320, unixepoch() - 1620, unixepoch() - 1320, 10, NULL, 0, NULL, 0, NULL, 'ci-s2', NULL, 0),
 ('ci-o3', 'A103', 'demo-shop-1', 'ci-c3', 'dinein', 'preparing', 4500, 0, 4500, NULL, NULL, NULL, NULL, NULL, '5', NULL, 'x', unixepoch(), 'ci/none', unixepoch() - 300, NULL, unixepoch() - 240, unixepoch() - 360, unixepoch() - 240, 11, NULL, 0, NULL, 500, 'ลดเที่ยงวัน', NULL, NULL, 0),
 ('ci-o4', 'A104', 'demo-shop-1', 'ci-c1', 'pickup', 'ready', 4000, 0, 4000, NULL, NULL, NULL, NULL, NULL, NULL, '1177', 'x', unixepoch(), 'ci/none', unixepoch() - 1800, NULL, unixepoch() - 1700, unixepoch() - 1900, unixepoch() - 200, 9, unixepoch() + 900, 0, NULL, 0, NULL, NULL, NULL, 0),
 ('ci-o5', 'A105', 'demo-shop-1', 'ci-c2', 'pickup', 'completed', 4500, 0, 2500, NULL, NULL, NULL, NULL, NULL, NULL, '3310', 'x', unixepoch(), 'ci/none', unixepoch() - 7800, NULL, unixepoch() - 7600, unixepoch() - 8000, unixepoch() - 6000, 4, NULL, 0, 'WELCOME', 0, NULL, NULL, NULL, 2000),
 ('ci-o6', 'A106', 'demo-shop-1', 'ci-c3', 'pickup', 'rejected', 4500, 0, 4500, NULL, NULL, NULL, NULL, NULL, NULL, '8080', 'x', unixepoch(), 'ci/none', unixepoch() - 9000, NULL, NULL, unixepoch() - 9200, unixepoch() - 8000, 3, NULL, 0, NULL, 0, NULL, NULL, NULL, 0),
 ('ci-o7', 'A107', 'demo-shop-1', 'ci-c1', 'dinein', 'completed', 9000, 0, 9000, NULL, NULL, NULL, NULL, NULL, '2', NULL, 'x', unixepoch(), 'ci/none', unixepoch() - 180000, NULL, unixepoch() - 180000, unixepoch() - 180200, unixepoch() - 178000, 6, NULL, 0, NULL, 0, NULL, NULL, NULL, 0);
INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note) VALUES
 ('ci-l1', 'ci-o1', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 2, 'พิเศษ', 'ไม่เอาแตงกวา'), ('ci-l2', 'ci-o1', 'demo-i-1-7', 'น้ำเก๊กฮวย', 1500, 1, NULL, NULL),
 ('ci-l3', 'ci-o2', 'demo-i-1-4', 'ข้าวมันไก่ผสม', 5000, 1, 'ธรรมดา', NULL), ('ci-l4', 'ci-o2', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 3500, 1, NULL, NULL),
 ('ci-l5', 'ci-o3', 'demo-i-1-3', 'ข้าวมันไก่ทอด', 4500, 1, NULL, NULL), ('ci-l6', 'ci-o4', 'demo-i-1-1', 'ข้าวมันไก่ต้ม', 4000, 1, NULL, NULL),
 ('ci-l7', 'ci-o5', 'demo-i-1-3', 'ข้าวมันไก่ทอด', 4500, 1, NULL, NULL), ('ci-l8', 'ci-o6', 'demo-i-1-3', 'ข้าวมันไก่ทอด', 4500, 1, NULL, NULL), ('ci-l9', 'ci-o7', 'demo-i-1-3', 'ข้าวมันไก่ทอด', 4500, 2, NULL, NULL);

INSERT INTO order_extras (id, order_id, items, note, amount, status, created_at, updated_at) VALUES
 ('ci-x1', 'ci-o2', '[{"menu_item_id":"demo-i-1-7","name":"น้ำเก๊กฮวย","qty":2,"price":1500}]', 'หวานน้อย', 3000, 'pending', unixepoch() - 200, unixepoch() - 200);
INSERT INTO order_messages (id, order_id, sender, body, created_at, kind, meta) VALUES
 ('ci-m1', 'ci-o2', 'customer', 'สวัสดีค่ะ ขอน้ำจิ้มเพิ่มได้ไหมคะ', unixepoch() - 1000, 'text', NULL),
 ('ci-m2', 'ci-o2', 'shop', 'ได้เลย เดี๋ยวใส่ให้นะ', unixepoch() - 900, 'text', NULL),
 ('ci-m3', 'ci-o2', 'customer', 'ออเดอร์ #A102', unixepoch() - 800, 'order', '{"code":"A102","status":"preparing","total":9500,"pickup_code":null,"items":[{"name":"ข้าวมันไก่ผสม","qty":1}]}'),
 ('ci-m4', 'ci-o2', 'customer', 'จุดรับของ', unixepoch() - 700, 'pickup', '{"note":"หน้าหอ ใต้ต้นไม้","lat":13.8203,"lng":100.5139}'),
 ('ci-m5', 'ci-o2', 'customer', 'ขอเพิ่มเมนู: น้ำเก๊กฮวย ×2 (30฿)', unixepoch() - 200, 'extra', '{"extra_id":"ci-x1"}'),
 ('ci-m6', 'ci-o1', 'customer', 'โอนแล้วนะครับ', unixepoch() - 400, 'text', NULL),
 ('ci-m7', 'ci-o4', 'customer', 'ถึงร้านแล้ว', unixepoch() - 60, 'arrived', '{"code":"A104","pickup_code":"1177"}');

INSERT INTO walkin_tickets (id, shop_id, queue_no, dine_in, items, total, note, status, created_at, updated_at) VALUES
 ('ci-w1', 'demo-shop-1', 13, 1, '[{"id":"demo-i-1-1","name":"ข้าวมันไก่ต้ม","qty":2,"price":4000}]', 8000, 'โต๊ะ 3', 'waiting', unixepoch() - 120, unixepoch() - 120);

INSERT INTO refunds (id, order_id, amount, reason, status, channel, account_no, account_name, bank, deadline_at, created_at, updated_at) VALUES
 ('ci-r1', 'ci-o6', 4500, 'ของหมด', 'awaiting_transfer', 'promptpay', '0000000000', 'ฟ้า ตัวอย่าง', NULL, unixepoch() + 70000, unixepoch() - 8000, unixepoch() - 7000);
INSERT INTO reviews (order_id, shop_id, customer_id, rating, body, reply, replied_at, created_at) VALUES
 ('ci-o5', 'demo-shop-1', 'ci-c2', 5, 'น้ำจิ้มอร่อยมาก', NULL, NULL, unixepoch() - 5000), ('ci-o7', 'demo-shop-1', 'ci-c1', 4, 'ไก่นุ่ม', 'ขอบคุณมากนะ', unixepoch() - 170000, unixepoch() - 175000);
INSERT INTO order_problems (id, order_id, customer_id, shop_id, category, body, status, created_at) VALUES ('ci-p1', 'ci-o5', 'ci-c2', 'demo-shop-1', 'missing', 'ไม่ได้น้ำจิ้ม', 'open', unixepoch() - 7200);
INSERT INTO notifications (id, user_id, kind, title, body, url, created_at) VALUES
 ('ci-n1', 'demo-owner-1', 'order', 'ออเดอร์ใหม่ #A101', 'รอตรวจสลิป 90฿', '/shop', unixepoch() - 420), ('ci-n2', 'demo-owner-1', 'review', 'รีวิวใหม่ 5 ดาว', 'น้ำจิ้มอร่อยมาก', '/shop/reviews', unixepoch() - 5000);

INSERT INTO promotions (id, shop_id, name, kind, config, schedule, starts_at, created_at, updated_at) VALUES
 ('ci-pr1', 'demo-shop-1', 'ชุดอิ่มคุ้ม', 'combo', '{"items":[{"id":"demo-i-1-6","qty":1},{"id":"demo-i-1-7","qty":2}],"price":3500}', NULL, unixepoch() - 86400, unixepoch(), unixepoch()),
 ('ci-pr2', 'demo-shop-1', 'บ่ายลดเลย', 'item', '{"item_ids":["demo-i-1-1","demo-i-1-3"],"mode":"percent","value":10,"max":1000}', '{"days":[1,2,3,4,5],"from":840,"to":960}', unixepoch() - 86400, unixepoch(), unixepoch()),
 ('ci-pr3', 'demo-shop-1', 'ครบส่งฟรี', 'spend', '{"min":15000,"mode":"free_delivery","value":0,"max":null}', NULL, unixepoch() - 86400, unixepoch(), unixepoch()),
 ('ci-pr4', 'demo-shop-1', 'น้ำ 1 แถม 1', 'bogo', '{"item_id":"demo-i-1-6"}', NULL, unixepoch() - 86400, unixepoch(), unixepoch());
INSERT INTO discount_codes (id, shop_id, code, kind, value, min_order, max_discount, total_limit, per_user_limit, audience, starts_at, ends_at, created_at, updated_at) VALUES
 ('ci-d1', 'demo-shop-1', 'KMUTNB5', 'baht', 500, 5000, NULL, 100, 1, 'all', unixepoch() - 86400, unixepoch() + 864000, unixepoch(), unixepoch()),
 ('ci-d2', 'demo-shop-1', 'NEW10', 'percent', 10, 0, 2000, NULL, NULL, 'new', unixepoch() - 86400, NULL, unixepoch(), unixepoch());

INSERT INTO token_ledger (id, shop_id, delta, kind, note, created_at) VALUES ('ci-t1', 'demo-shop-1', 500, 'topup', 'เติม Token', unixepoch() - 400000), ('ci-t2', 'demo-shop-1', -80, 'ad', 'โฆษณาแบนเนอร์', unixepoch() - 90000);
INSERT INTO platform_fees (id, shop_id, month, completed_orders, tier, fee, status, due_at, paid_at, created_at) VALUES ('ci-f1', 'demo-shop-1', '2026-11', 40, 1, 99, 'paid', unixepoch() - 900000, unixepoch() - 900000, unixepoch() - 900000);
INSERT INTO ad_search (shop_id, active, daily_budget, updated_at) VALUES ('demo-shop-1', 1, 20, unixepoch());
INSERT INTO ad_banners (id, shop_id, image_key, price, starts_at, ends_at, created_at, review, billing, daily_budget) VALUES ('ci-b1', 'demo-shop-1', '/demo-photos/chicken-rice-wide.jpg', 0, unixepoch() - 86400, unixepoch() + 8640000, unixepoch() - 86400, 'approved', 'per_view', 60);
INSERT INTO paybacks (id, shop_id, amount, order_count, cutoff_at, slip_ref, paid_by, paid_at) VALUES ('ci-y1', 'demo-shop-1', 4000, 2, unixepoch() - 90000, 'REF-CI-1', 'demo-owner-2', unixepoch() - 80000);

INSERT INTO support_messages (id, shop_id, sender, author_id, body, created_at) VALUES ('ci-u1', 'demo-shop-1', 'shop', 'demo-owner-1', 'สอบถามเรื่องตั้งค่าส่ง', unixepoch() - 4000), ('ci-u2', 'demo-shop-1', 'team', 'demo-owner-2', 'ให้ทีมงานช่วยตั้งให้ได้นะ', unixepoch() - 3000);
INSERT INTO support_threads (shop_id, last_at, seen_shop, seen_team) VALUES ('demo-shop-1', unixepoch() - 3000, 0, unixepoch());
-- เคสก่อนหน้าปิดแล้ว ยังไม่ให้ดาว: เปิดห้องมาเห็นช่องให้ดาวกับเมนูช่วยเหลือ
INSERT INTO support_cases (side, ref_id, topic, opened_at, last_user_at, last_team_at, closed_at, closed_by) VALUES ('shop', 'demo-shop-1', 'other', unixepoch() - 4000, unixepoch() - 4000, unixepoch() - 3000, unixepoch() - 2500, 'demo-owner-2');
INSERT INTO help_grants (id, shop_id, requested_by, status, requested_at) VALUES ('ci-h1', 'demo-shop-1', 'demo-owner-2', 'requested', unixepoch() - 2000);

-- ถามก่อนสั่ง: ลูกค้าคนหนึ่งรอร้านตอบ · บัญชีทดสอบลูกค้าได้คำตอบจากร้านชานมแล้วยังไม่อ่าน
INSERT INTO ask_chats (id, shop_id, customer_id, created_at, last_at, seen_customer, seen_shop) VALUES
 ('ci-a1', 'demo-shop-1', 'ci-c3', unixepoch() - 500, unixepoch() - 450, unixepoch() - 450, 0),
 ('ci-a2', 'demo-shop-3', 'ci-c2', unixepoch() - 500, unixepoch() - 350, unixepoch() - 400, unixepoch() - 350);
INSERT INTO ask_messages (id, chat_id, sender, body, created_at) VALUES
 ('ci-am1', 'ci-a1', 'customer', 'วันนี้เปิดถึงกี่โมง', unixepoch() - 450),
 ('ci-am2', 'ci-a2', 'customer', 'หวานน้อยได้ไหม', unixepoch() - 400),
 ('ci-am3', 'ci-a2', 'shop', 'ได้เลย เลือกความหวานตอนสั่งได้', unixepoch() - 350);
