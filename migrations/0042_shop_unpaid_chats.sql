-- เมนูแชทของร้าน: ลูกค้าเขียนมาก่อนจ่ายหรือยกเลิกไปแล้ว ร้านต้องเห็นด้วย (worker/services/shop-day.ts)
-- index เฉพาะออเดอร์กลุ่มนี้ หน้าร้านที่ถามซ้ำทุก 5 วินาทีจึงอ่านไม่กี่แถว ไม่ไล่ทั้งประวัติร้าน
CREATE INDEX idx_orders_shop_unpaid ON orders(shop_id, updated_at) WHERE status IN ('pending_payment','awaiting_slip','cancelled');
