-- วัตถุดิบของร้าน: วัตถุดิบหมด = เมนู/ตัวเลือกที่ผูกไว้หมดตามอัตโนมัติ
-- (ตัวเลือกเก็บรายการวัตถุดิบไว้ใน menu_items.options เป็น JSON อยู่แล้ว ไม่ต้องมีตารางผูกแยก)
CREATE TABLE ingredients (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  name TEXT NOT NULL,
  available INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_ingredients_shop ON ingredients(shop_id, sort);

-- วัตถุดิบหลักของเมนู (JSON array ของ id) หมดตัวใดตัวหนึ่ง = เมนูหมด
ALTER TABLE menu_items ADD COLUMN ingredients TEXT NOT NULL DEFAULT '[]';
