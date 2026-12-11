-- กินที่ร้านเป็นรอบ: ออเดอร์หลายรอบของโต๊ะเดียวกันใช้รหัสรอบโต๊ะเดียวกัน (เพิ่มคอลัมน์อย่างเดียว)
ALTER TABLE orders ADD COLUMN table_session TEXT;
CREATE INDEX IF NOT EXISTS idx_orders_table_session ON orders (customer_id, table_session) WHERE table_session IS NOT NULL;
