-- 1) ตรวจยอดเงินบนสลิป: เก็บใน orders.slip_check (JSON) ไม่ต้องเพิ่มคอลัมน์
-- 2) แอดมินซ่อน/ระงับร้าน (แยกจาก status เพราะ CHECK ของ status แก้ไม่ได้ใน SQLite)
--    admin_hold = 'hidden' (ไม่ขึ้นหน้าแรก/ค้นหา/โฆษณา แต่ลิงก์ร้านยังสั่งได้) | 'suspended' (สั่งใหม่ไม่ได้ ไม่ขึ้นที่ไหน)
--    admin_hold_until = หมดเวลาเมื่อไร (NULL = จนกว่าจะปลด) · เลยเวลาแล้วถือว่าไม่มีผล
ALTER TABLE shops ADD COLUMN admin_hold TEXT CHECK (admin_hold IN ('hidden', 'suspended'));
ALTER TABLE shops ADD COLUMN admin_hold_until INTEGER;
ALTER TABLE shops ADD COLUMN admin_hold_reason TEXT;
ALTER TABLE shops ADD COLUMN admin_hold_at INTEGER;
-- 3) วันหยุดร้าน: JSON [{"from":"YYYY-MM-DD","to":"YYYY-MM-DD","note":"..."}] เวลาไทย
ALTER TABLE shops ADD COLUMN closures TEXT;
