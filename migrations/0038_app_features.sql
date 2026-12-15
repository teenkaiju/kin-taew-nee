-- ฟีเจอร์ในแอปมือถือที่ทำไว้แต่ยังซ่อน (shared/app-features.ts) · แอดมินเปิดได้ที่หน้า "สถานะระบบ"
-- ผู้ใช้สั่ง 15 ธ.ค. 2026: ทำสแกน QR โต๊ะในแอปไว้ก่อน แต่ยังไม่เปิดใช้จริง → ค่าเริ่มต้นปิด
INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('app_table_scan', '0');
