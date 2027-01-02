-- หน้าต่างตอนเปิดแอป แถบปักหมุด และชุดการ์ด สำหรับ HomeExtrasTests (GitHub Actions) · ใช้หลังชุดทดสอบอื่นจบ เพราะหน้าแรกเปลี่ยนไป
INSERT INTO platform_settings (key, value) VALUES
 ('home_popups_on', '1'),
 ('pin_customer', '{"on":true,"level":"warn","title":"ฝนตกหนัก ร้านส่งช้ากว่าปกติ","body":"รับที่ร้านได้ตามปกติ","target":"","closable":true,"until":null,"at":1}')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
INSERT INTO home_popups (id, kind, layout, image_key, title, body, cta, target, starts_at, status, created_at, updated_at) VALUES
 ('ci-pop', 'ours', 'card', '/demo-photos/chicken-rice-wide.jpg', 'เก็บโค้ดลด 20฿', 'สั่งครบ 80฿ ใช้ได้ทุกร้าน', 'เก็บโค้ด', 'codes', 1, 'on', 1, 1);
INSERT INTO home_groups (id, kind, title, sub, cover, image_key, color, rule, shop_ids, tiles, page, spot, sort, starts_at, status, created_at, updated_at) VALUES
 ('ci-g1', 'shops', 'เลือกมาให้แล้ว', 'อิ่มคุ้มหลังมอ', 'text', NULL, '#FFE4D6', NULL, '["demo-shop-2","demo-shop-4","demo-shop-1"]', '[]', 'home', 'top', 1, 1, 'on', 1, 1),
 ('ci-g2', 'shops', 'ข้าวมันไก่ทั้งหลังมอ', '', 'wide', '/demo-photos/chicken-rice-wide.jpg', '#14532D', NULL, '["demo-shop-1","demo-shop-4"]', '[]', 'home', 'cats', 2, 1, 'on', 1, 1),
 ('ci-g3', 'tiles', 'ทางลัด', '', 'text', NULL, '#DCFCE7', NULL, '[]', '[{"title":"ร้านส่งฟรี","sub":"ไม่มีขั้นต่ำ","icon":"truck","image_key":null,"target":"group:free"},{"title":"จับฉลาก","sub":"","icon":"gift","image_key":null,"target":"spin"},{"title":"ของใหม่","sub":"","icon":"star","image_key":null,"target":"someday:x"}]', 'home', 'banner', 3, 1, 'on', 1, 1),
 ('ci-g4', 'someday', 'ชนิดใหม่ที่แอปยังไม่รู้จัก', '', 'text', NULL, '#DCFCE7', NULL, '[]', '[]', 'home', 'top', 4, 1, 'on', 1, 1);
