/**
 * จำว่าเครื่องนี้เคยเข้าด้วยอะไร ชื่อเล่นอะไร → session หมดอายุแล้วกลับมา หน้าเข้าสู่ระบบแสดง "ยินดีต้อนรับกลับ" เข้าต่อได้ในแตะเดียว
 * กดออกจากระบบเอง = ล้างทิ้ง (ไม่ทักชื่อคนที่ตั้งใจออกแล้ว)
 */
const KEY = "ktn.lastLogin";
export type LastLogin = { nick: string; via: "google" | "line" };

export function getLastLogin(): LastLogin | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && (v.via === "google" || v.via === "line") && typeof v.nick === "string" ? v : null;
  } catch {
    return null;
  }
}

export function setLastLogin(v: LastLogin) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
}

export function clearLastLogin() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
