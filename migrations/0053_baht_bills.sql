-- ค่าบริการรายเดือนเป็นบิลเงินบาท (เจ้าของสั่ง 27 ธ.ค. 2569) · ไม่หักจาก Token อีก · Token ใช้กับโฆษณาอย่างเดียว
-- free_until = เดือนสุดท้ายที่ใช้ฟรี ('YYYY-MM' เวลาไทย)
ALTER TABLE shops ADD COLUMN free_until TEXT;
-- เดือนที่เตือนว่าช่วงฟรีใกล้หมดแล้ว (กันเตือนซ้ำ)
ALTER TABLE shops ADD COLUMN free_notice TEXT;
-- ลิงก์จ่ายบิล: ใครมีลิงก์เปิดดูและจ่ายบิลนี้ได้อย่างเดียว
ALTER TABLE platform_fees ADD COLUMN pay_token TEXT;
ALTER TABLE platform_fees ADD COLUMN free INTEGER NOT NULL DEFAULT 0;
-- สลิปล่าสุดของบิล: NULL = ยังไม่แนบ · pending = รอแอดมินตรวจ · approved = ผ่าน · rejected = ไม่ผ่าน
ALTER TABLE platform_fees ADD COLUMN slip_status TEXT CHECK (slip_status IN ('pending', 'approved', 'rejected'));
ALTER TABLE platform_fees ADD COLUMN slip_key TEXT;
ALTER TABLE platform_fees ADD COLUMN slip_at INTEGER;
ALTER TABLE platform_fees ADD COLUMN check_result TEXT;
ALTER TABLE platform_fees ADD COLUMN admin_note TEXT;
-- ครั้งล่าสุดที่แจ้งเจ้าของร้าน: 1 = ออกบิล · 2 = ใกล้ครบกำหนด · 3 = เลยกำหนด
ALTER TABLE platform_fees ADD COLUMN told INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX idx_fees_pay_token ON platform_fees(pay_token) WHERE pay_token IS NOT NULL;

INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('free_months', '3');
-- ร้านที่เปิดอยู่แล้วได้ช่วงฟรีเท่ากัน: เดือนที่เปิดร้าน + อีก 3 เดือนเต็ม
UPDATE shops SET free_until = strftime('%Y-%m', approved_at + 25200, 'unixepoch', 'start of month', '+3 months') WHERE approved_at IS NOT NULL;
