-- ร้านตัวอย่างสำหรับทดสอบ (ลบได้ด้วย scripts/db/remove-demo.sql)
-- พร้อมเพย์เป็นเลขปลอม 13 หลัก ธนาคารจะไม่รับโอน กันลูกค้าโอนเงินจริงเข้าเบอร์คนอื่น
-- เงินเป็นสตางค์

INSERT OR IGNORE INTO users (id, email, name, role, created_at) VALUES
 ('demo-owner-1', 'shop1@demo.kintaewnee', 'ป้าแดง', 'customer', unixepoch()),
 ('demo-owner-2', 'shop2@demo.kintaewnee', 'ลุงชัย', 'customer', unixepoch()),
 ('demo-owner-3', 'shop3@demo.kintaewnee', 'น้องบี', 'customer', unixepoch()),
 ('demo-owner-4', 'shop4@demo.kintaewnee', 'แม่ศรี', 'customer', unixepoch()),
 ('demo-owner-5', 'shop5@demo.kintaewnee', 'ป้าน้อย', 'customer', unixepoch());

INSERT OR IGNORE INTO shops (id, owner_id, name, description, phone, lat, lng, promptpay_id, promptpay_name, status, is_open,
  accept_pickup, accept_delivery, accept_dinein, delivery_config, prep_minutes, created_at, approved_at) VALUES
 ('demo-shop-1', 'demo-owner-1', 'ข้าวมันไก่ป้าแดง [ตัวอย่าง]', 'ข้าวมันไก่ต้ม ทอด ผสม', '0000000001', 13.8180, 100.5155,
  '0000000000001', 'ร้านตัวอย่าง 1', 'approved', 1, 1, 1, 1,
  '{"min_order":0,"fee_tiers":[{"up_to_km":1,"fee":1000},{"up_to_km":3,"fee":1500}],"rules":[{"type":"free_over","min_subtotal":10000}]}', 10, unixepoch(), unixepoch()),
 ('demo-shop-2', 'demo-owner-2', 'ก๋วยเตี๋ยวเรือลุงชัย [ตัวอย่าง]', 'ก๋วยเตี๋ยวเรือ น้ำตก น้ำใส', '0000000002', 13.8175, 100.5162,
  '0000000000002', 'ร้านตัวอย่าง 2', 'approved', 1, 1, 0, 1,
  '{"min_order":0,"fee_tiers":[],"rules":[]}', 8, unixepoch(), unixepoch()),
 ('demo-shop-3', 'demo-owner-3', 'ชานมไข่มุก Bubble Corner [ตัวอย่าง]', 'ชานม ชาเขียว โกโก้', '0000000003', 13.8192, 100.5170,
  '0000000000003', 'ร้านตัวอย่าง 3', 'approved', 1, 1, 1, 0,
  '{"min_order":6000,"fee_tiers":[{"up_to_km":1.5,"fee":1500}],"rules":[]}', 5, unixepoch(), unixepoch()),
 ('demo-shop-4', 'demo-owner-4', 'กะเพราตามสั่ง ครัวแม่ศรี [ตัวอย่าง]', 'อาหารตามสั่ง กะเพรา ผัดพริกแกง', '0000000004', 13.8168, 100.5148,
  '0000000000004', 'ร้านตัวอย่าง 4', 'approved', 1, 1, 1, 1,
  '{"min_order":0,"fee_tiers":[{"up_to_km":1,"fee":1000},{"up_to_km":3,"fee":2000}],"rules":[{"type":"discount_over","min_subtotal":8000,"discount":500}]}', 12, unixepoch(), unixepoch()),
 ('demo-shop-5', 'demo-owner-5', 'ส้มตำไก่ย่างป้าน้อย [ตัวอย่าง]', 'ส้มตำ ไก่ย่าง ลาบ', '0000000005', 13.8199, 100.5139,
  '0000000000005', 'ร้านตัวอย่าง 5', 'approved', 0, 1, 1, 0,
  '{"min_order":0,"fee_tiers":[{"up_to_km":2,"fee":1500}],"rules":[{"type":"free_over","min_subtotal":15000}]}', 15, unixepoch(), unixepoch());

INSERT OR IGNORE INTO menu_categories (id, shop_id, name, sort) VALUES
 ('demo-cat-1a', 'demo-shop-1', 'ข้าวมันไก่', 1), ('demo-cat-1b', 'demo-shop-1', 'เครื่องดื่ม', 2),
 ('demo-cat-2a', 'demo-shop-2', 'ก๋วยเตี๋ยว', 1), ('demo-cat-2b', 'demo-shop-2', 'ของทานเล่น', 2),
 ('demo-cat-3a', 'demo-shop-3', 'ชา', 1), ('demo-cat-3b', 'demo-shop-3', 'ไม่มีชา', 2),
 ('demo-cat-4a', 'demo-shop-4', 'จานเดียว', 1), ('demo-cat-4b', 'demo-shop-4', 'กับข้าว', 2),
 ('demo-cat-5a', 'demo-shop-5', 'ส้มตำ', 1), ('demo-cat-5b', 'demo-shop-5', 'ย่าง', 2);

INSERT OR IGNORE INTO menu_items (id, shop_id, category_id, name, description, price, available, sort) VALUES
 ('demo-i-1-1', 'demo-shop-1', 'demo-cat-1a', 'ข้าวมันไก่ต้ม', 'ธรรมดา', 4000, 1, 1),
 ('demo-i-1-2', 'demo-shop-1', 'demo-cat-1a', 'ข้าวมันไก่ต้ม พิเศษ', 'เพิ่มเนื้อ', 5000, 1, 2),
 ('demo-i-1-3', 'demo-shop-1', 'demo-cat-1a', 'ข้าวมันไก่ทอด', '', 4500, 1, 3),
 ('demo-i-1-4', 'demo-shop-1', 'demo-cat-1a', 'ข้าวมันไก่ผสม', 'ต้ม + ทอด', 5000, 1, 4),
 ('demo-i-1-5', 'demo-shop-1', 'demo-cat-1a', 'ข้าวมันไก่ย่าง', '', 5500, 0, 5),
 ('demo-i-1-6', 'demo-shop-1', 'demo-cat-1b', 'น้ำเปล่า', '', 1000, 1, 6),
 ('demo-i-1-7', 'demo-shop-1', 'demo-cat-1b', 'น้ำเก๊กฮวย', '', 1500, 1, 7),
 ('demo-i-2-1', 'demo-shop-2', 'demo-cat-2a', 'ก๋วยเตี๋ยวเรือน้ำตก หมู', '', 4000, 1, 1),
 ('demo-i-2-2', 'demo-shop-2', 'demo-cat-2a', 'ก๋วยเตี๋ยวเรือน้ำตก เนื้อ', '', 5000, 1, 2),
 ('demo-i-2-3', 'demo-shop-2', 'demo-cat-2a', 'ก๋วยเตี๋ยวน้ำใส หมู', '', 4000, 1, 3),
 ('demo-i-2-4', 'demo-shop-2', 'demo-cat-2a', 'เกาเหลาเรือ', '', 5000, 1, 4),
 ('demo-i-2-5', 'demo-shop-2', 'demo-cat-2b', 'กากหมู', '', 2000, 1, 5),
 ('demo-i-3-1', 'demo-shop-3', 'demo-cat-3a', 'ชานมไข่มุก', 'หวานปกติ', 4500, 1, 1),
 ('demo-i-3-2', 'demo-shop-3', 'demo-cat-3a', 'ชาเขียวนม', '', 5000, 1, 2),
 ('demo-i-3-3', 'demo-shop-3', 'demo-cat-3a', 'ชาไทย', '', 4000, 1, 3),
 ('demo-i-3-4', 'demo-shop-3', 'demo-cat-3b', 'โกโก้เย็น', '', 4500, 1, 4),
 ('demo-i-3-5', 'demo-shop-3', 'demo-cat-3b', 'นมสดคาราเมล', '', 5500, 1, 5),
 ('demo-i-4-1', 'demo-shop-4', 'demo-cat-4a', 'ข้าวกะเพราหมูสับ ไข่ดาว', '', 5000, 1, 1),
 ('demo-i-4-2', 'demo-shop-4', 'demo-cat-4a', 'ข้าวกะเพราไก่ ไข่ดาว', '', 5000, 1, 2),
 ('demo-i-4-3', 'demo-shop-4', 'demo-cat-4a', 'ข้าวผัดพริกแกงหมู', '', 5000, 1, 3),
 ('demo-i-4-4', 'demo-shop-4', 'demo-cat-4a', 'ข้าวผัดหมู', '', 4500, 1, 4),
 ('demo-i-4-5', 'demo-shop-4', 'demo-cat-4b', 'ไข่เจียวหมูสับ', 'เพิ่มกับ', 3000, 1, 5),
 ('demo-i-5-1', 'demo-shop-5', 'demo-cat-5a', 'ส้มตำไทย', '', 4000, 1, 1),
 ('demo-i-5-2', 'demo-shop-5', 'demo-cat-5a', 'ส้มตำปูปลาร้า', '', 4500, 1, 2),
 ('demo-i-5-3', 'demo-shop-5', 'demo-cat-5b', 'ไก่ย่าง ครึ่งตัว', '', 9000, 1, 3),
 ('demo-i-5-4', 'demo-shop-5', 'demo-cat-5b', 'คอหมูย่าง', '', 6000, 1, 4),
 ('demo-i-5-5', 'demo-shop-5', 'demo-cat-5b', 'ข้าวเหนียว', '', 1000, 1, 5);
