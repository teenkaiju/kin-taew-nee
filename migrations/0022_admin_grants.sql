-- สิทธิ์แอดมินที่ให้จากหน้า "สิทธิ์แอดมิน" ในเว็บแอดมิน (เพิ่มจาก ADMIN_EMAILS ใน wrangler.jsonc)
-- ให้สิทธิ์ล่วงหน้าได้ แม้คนนั้นยังไม่เคยเข้าสู่ระบบ: เข้าด้วย Google ครั้งแรกก็เป็นแอดมินทันที
-- ถอดสิทธิ์ = ลบแถวนี้ + ตั้ง users.role กลับเป็น customer · ทุกครั้งบันทึกใน admin_audit (kind = admin_roles)
CREATE TABLE IF NOT EXISTS admin_grants (
  email TEXT PRIMARY KEY,
  granted_by TEXT NOT NULL REFERENCES users(id),
  granted_at INTEGER NOT NULL
);
