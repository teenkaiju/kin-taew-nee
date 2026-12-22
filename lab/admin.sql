INSERT INTO users (id, email, name, nickname, role, terms_version, terms_at, created_at) VALUES ('ci-adm', 'ci-adm@demo.kintaewnee', 'แอดมินทดสอบ', 'แอดมิน', 'admin', '2026-12-11', unixepoch(), unixepoch());
CREATE TRIGGER ci_adm AFTER UPDATE ON sessions WHEN NEW.user_id = 'demo-try-admin' BEGIN UPDATE sessions SET via = 'google', user_id = 'ci-adm' WHERE id = NEW.id; END;
