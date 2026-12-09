-- รูปถ่ายจริงจาก Wikimedia Commons (ไฟล์อยู่ใน public/demo-photos) + หมวดอาหาร + ตัวเลือกเมนูตัวอย่าง
-- ใช้หลังรัน seed-demo.sql · เครดิตรูปดู public/demo-photos/CREDITS.md
UPDATE shops SET image_key = '/demo-photos/chicken-rice-wide.jpg', cuisine = 'ข้าวมันไก่' WHERE id = 'demo-shop-1';
UPDATE shops SET image_key = '/demo-photos/noodle-wide.jpg', cuisine = 'ก๋วยเตี๋ยว' WHERE id = 'demo-shop-2';
UPDATE shops SET cuisine = 'ชานม กาแฟ' WHERE id = 'demo-shop-3';
UPDATE shops SET image_key = '/demo-photos/fried-rice-wide.jpg', cuisine = 'ตามสั่ง' WHERE id = 'demo-shop-4';
UPDATE shops SET image_key = '/demo-photos/somtam-wide.jpg', cuisine = 'ของทานเล่น' WHERE id = 'demo-shop-5';

UPDATE menu_items SET image_key = '/demo-photos/chicken-rice-plate.jpg' WHERE id IN ('demo-i-1-1', 'demo-i-1-2');
UPDATE menu_items SET image_key = '/demo-photos/noodle-sq.jpg' WHERE id IN ('demo-i-2-1', 'demo-i-2-2', 'demo-i-2-3');
UPDATE menu_items SET image_key = '/demo-photos/fried-rice-sq.jpg' WHERE id = 'demo-i-4-4';
UPDATE menu_items SET image_key = '/demo-photos/somtam-sq.jpg' WHERE id = 'demo-i-5-1';

-- ตัวเลือก: ข้าวมันไก่ (ขนาด + เพิ่มเติม), ก๋วยเตี๋ยว (เส้น + ขนาด), ชานม (ความหวาน + ท็อปปิ้ง), ตามสั่ง (ไข่)
UPDATE menu_items SET options = '[{"id":"size","name":"ขนาด","min":1,"max":1,"choices":[{"id":"n","name":"ธรรมดา","price":0},{"id":"s","name":"พิเศษ","price":500}]},{"id":"add","name":"เพิ่มเติม","min":0,"max":3,"choices":[{"id":"egg","name":"ไข่ต้ม","price":1000},{"id":"chk","name":"เพิ่มไก่","price":1500},{"id":"rice","name":"ข้าวเพิ่ม","price":500}]}]'
  WHERE id IN ('demo-i-1-1', 'demo-i-1-3', 'demo-i-1-4');
UPDATE menu_items SET options = '[{"id":"noodle","name":"เส้น","min":1,"max":1,"choices":[{"id":"sen-lek","name":"เส้นเล็ก","price":0},{"id":"sen-yai","name":"เส้นใหญ่","price":0},{"id":"mama","name":"มาม่า","price":0},{"id":"wun","name":"วุ้นเส้น","price":0}]},{"id":"size","name":"ขนาด","min":1,"max":1,"choices":[{"id":"n","name":"ธรรมดา","price":0},{"id":"s","name":"พิเศษ","price":1000}]}]'
  WHERE id IN ('demo-i-2-1', 'demo-i-2-2', 'demo-i-2-3');
UPDATE menu_items SET options = '[{"id":"sweet","name":"ความหวาน","min":1,"max":1,"choices":[{"id":"100","name":"หวานปกติ","price":0},{"id":"50","name":"หวานน้อย","price":0},{"id":"0","name":"ไม่หวาน","price":0}]},{"id":"top","name":"ท็อปปิ้ง","min":0,"max":2,"choices":[{"id":"pearl","name":"ไข่มุก","price":500},{"id":"pudding","name":"พุดดิ้ง","price":1000}]}]'
  WHERE shop_id = 'demo-shop-3';
UPDATE menu_items SET options = '[{"id":"egg","name":"ไข่","min":0,"max":1,"choices":[{"id":"fried","name":"ไข่ดาว","price":1000},{"id":"omelet","name":"ไข่เจียว","price":1000}]}]'
  WHERE id IN ('demo-i-4-1', 'demo-i-4-2', 'demo-i-4-3', 'demo-i-4-4');
-- เมนู "ข้าวมันไก่ต้ม พิเศษ" ซ้ำกับตัวเลือกขนาดแล้ว จึงซ่อนไว้
UPDATE menu_items SET deleted_at = unixepoch() WHERE id = 'demo-i-1-2';
