-- ลบร้านตัวอย่างทั้งหมด (และออเดอร์ทดสอบของร้านเหล่านั้น)
DELETE FROM slip_blobs WHERE key IN (SELECT slip_key FROM orders WHERE shop_id LIKE 'demo-shop-%');
DELETE FROM slip_refs WHERE order_id IN (SELECT id FROM orders WHERE shop_id LIKE 'demo-shop-%');
DELETE FROM refunds WHERE order_id IN (SELECT id FROM orders WHERE shop_id LIKE 'demo-shop-%');
DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE shop_id LIKE 'demo-shop-%');
DELETE FROM orders WHERE shop_id LIKE 'demo-shop-%';
DELETE FROM token_ledger WHERE shop_id LIKE 'demo-shop-%';
DELETE FROM menu_items WHERE shop_id LIKE 'demo-shop-%';
DELETE FROM menu_categories WHERE shop_id LIKE 'demo-shop-%';
DELETE FROM shops WHERE id LIKE 'demo-shop-%';
DELETE FROM sessions WHERE user_id LIKE 'demo-owner-%';
DELETE FROM users WHERE id LIKE 'demo-owner-%';
