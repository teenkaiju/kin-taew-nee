-- กล่องแจ้งเตือนในแอป: อ่านแล้วเมื่อไร (NULL = ยังไม่อ่าน)
ALTER TABLE notifications ADD COLUMN read_at INTEGER;
-- ลูกค้ายกเลิกเอง: เหตุผลที่เลือก
ALTER TABLE orders ADD COLUMN cancel_reason TEXT;
