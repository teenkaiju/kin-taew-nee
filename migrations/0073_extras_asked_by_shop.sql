-- เก็บเงินเพิ่มด้วย QR (#211): ใครเป็นคนขอ · ร้านขอ = items ว่าง เริ่มที่ accepted (รอลูกค้าจ่าย)
ALTER TABLE order_extras ADD COLUMN asked_by TEXT NOT NULL DEFAULT 'customer' CHECK (asked_by IN ('customer', 'shop'));
-- ออเดอร์ถูกยกเลิก: 1 = ยอดนี้อยู่ในเรื่องคืนเงินแล้ว · 0 = ยังไม่อยู่ · ว่าง = ออเดอร์ยังไม่ถูกยกเลิก หรือยกเลิกก่อนมีช่องนี้
ALTER TABLE order_extras ADD COLUMN in_refund INTEGER;
