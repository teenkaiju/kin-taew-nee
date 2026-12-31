-- ร้านกดเลื่อนสถานะแล้วย้อนกลับได้ 10 วินาที (#214) · ระหว่างนี้ orders.status ยังเป็นสถานะเดิม ลูกค้าจึงเห็นเหมือนเดิมทุกที่
-- 1 แถวต่อออเดอร์ อยู่ไม่กี่วินาที: ครบเวลา = เปลี่ยนสถานะจริงแล้วลบแถว · ย้อนกลับ = ลบแถว
CREATE TABLE order_steps (
  order_id TEXT PRIMARY KEY,
  id TEXT NOT NULL,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  pressed_at INTEGER NOT NULL,
  due_at INTEGER NOT NULL -- มิลลิวินาที
);
