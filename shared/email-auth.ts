/**
 * สมัคร/เข้าสู่ระบบด้วยอีเมล + รหัสผ่าน — กติกาที่เว็บ แอป และเซิร์ฟเวอร์ใช้ร่วมกัน (ไม่มีโค้ดฝั่งเซิร์ฟเวอร์ที่นี่)
 * แอดมินเข้าด้วย Google เท่านั้น: เว็บแอดมินไม่มีฟอร์มนี้ และ session แบบอีเมลไม่ได้สิทธิ์แอดมิน
 */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;
/** รหัสยืนยันในอีเมล 6 หลัก ใช้ได้ 15 นาที กรอกผิดได้ 5 ครั้ง ขอส่งใหม่ได้ทุก 60 วินาที */
export const CODE_LENGTH = 6;
export const CODE_TTL_SEC = 15 * 60;
export const CODE_MAX_ATTEMPTS = 5;
export const RESEND_AFTER_SEC = 60;
/** เข้าสู่ระบบผิดเกิน 10 ครั้งใน 15 นาที (ต่ออีเมล) = พักก่อน */
export const LOGIN_FAILS_MAX = 10;
export const LOGIN_FAILS_WINDOW_SEC = 15 * 60;

export function normalizeEmail(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase();
}

export function emailOk(email: string): boolean {
  return email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email) && !email.endsWith(".invalid");
}

/** null = ใช้ได้ · ข้อความ = เหตุผลที่ใช้ไม่ได้ (ภาษาไทย แปลผ่าน i18n ในเว็บ) */
export function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || password.length < PASSWORD_MIN) return `รหัสผ่านต้องยาวอย่างน้อย ${PASSWORD_MIN} ตัว`;
  if (password.length > PASSWORD_MAX) return `รหัสผ่านยาวได้ไม่เกิน ${PASSWORD_MAX} ตัว`;
  if (!/[A-Za-z\u0E00-\u0E7F]/.test(password) || !/[0-9]/.test(password)) return "รหัสผ่านต้องมีทั้งตัวอักษรและตัวเลข";
  return null;
}

export function codeOk(code: unknown): code is string {
  return typeof code === "string" && new RegExp(`^[0-9]{${CODE_LENGTH}}$`).test(code.trim());
}
