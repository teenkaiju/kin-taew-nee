-- ข้อมูลจำลองสำหรับตัวทดสอบหน้าเว็บ (tests/e2e) ในฐานข้อมูลเครื่องของ GitHub Actions เท่านั้น
-- ใช้หลัง seed-ci-shop.sql + seed-ci-customer.sql · เข้าแบบทดลองแล้วได้บัญชีที่ใช้งานได้เหมือนบัญชีจริง ไม่ติดข้อจำกัดของบัญชีทดลอง
INSERT INTO users (id, email, name, nickname, role, terms_version, terms_at, created_at) VALUES
 ('ci-adm', 'ci-adm@demo.kintaewnee', 'แอดมินทดสอบ', 'แอดมิน', 'admin', '2026-12-11', unixepoch(), unixepoch());
-- แทนที่ trigger ของ seed-ci-customer.sql: เพิ่มแอดมิน
DROP TRIGGER ci_session;
CREATE TRIGGER ci_session AFTER INSERT ON sessions WHEN NEW.via = 'demo' BEGIN
  UPDATE sessions SET via = 'google', user_id = CASE NEW.user_id WHEN 'demo-owner-4' THEN 'ci-s1' WHEN 'demo-owner-5' THEN 'ci-s2'
    WHEN 'demo-try-customer' THEN 'ci-c2' WHEN 'demo-try-admin' THEN 'ci-adm' ELSE NEW.user_id END WHERE id = NEW.id;
END;
