-- กฎสโตร์ (25 ธ.ค. 2569): Sign in with Apple ที่ยกเลิกสิทธิ์ได้ · เจ้าของร้านลบบัญชีเองได้ (ร้านปิดถาวร) · แจ้งรีวิว/ลูกค้า · ร้านบล็อกลูกค้า

-- refresh token ของ Apple (ปิดผนึกด้วย DATA_KEY) ใช้ครั้งเดียวตอนลบบัญชี เพื่อยกเลิกสิทธิ์แอปใน Apple ID · apple_client = Bundle ID ที่ออกให้
ALTER TABLE users ADD COLUMN apple_refresh TEXT;
ALTER TABLE users ADD COLUMN apple_client TEXT;

-- ร้านที่เจ้าของลบบัญชี = ปิดถาวร (status เป็น rejected ด้วย จึงหายจากทุกหน้าลูกค้า) · แอดมินเปิดคืนไม่ได้
ALTER TABLE shops ADD COLUMN closed_at INTEGER;

-- รีวิวที่แอดมินซ่อน (ยังอยู่ให้ตรวจย้อนได้ แต่ไม่มีใครเห็นและไม่นับดาว)
ALTER TABLE reviews ADD COLUMN hidden_at INTEGER;

-- เรื่องที่แจ้งเข้ามา: chat = ลูกค้าแจ้งข้อความร้าน (เดิม) · customer = ร้านแจ้งลูกค้า · review = แจ้งรีวิวหรือคำตอบของร้าน
ALTER TABLE chat_reports ADD COLUMN kind TEXT NOT NULL DEFAULT 'chat';
CREATE INDEX idx_chat_reports_kind ON chat_reports(kind, order_id, status);

-- ร้านบล็อกลูกค้า: สั่งร้านนี้และทักแชทใหม่ไม่ได้
CREATE TABLE customer_blocks (
  shop_id TEXT NOT NULL REFERENCES shops(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (shop_id, user_id)
);
CREATE INDEX idx_customer_blocks_user ON customer_blocks(user_id);
