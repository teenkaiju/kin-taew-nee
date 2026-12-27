/** เวลาแบบไทย (UTC+7) สำหรับรอบวัน/เดือน — ไม่แตะ DB */
const OFFSET = 7 * 3600;

/** "YYYY-MM-DD" ตามเวลาไทย */
export function bkkDay(unix: number): string {
  return new Date((unix + OFFSET) * 1000).toISOString().slice(0, 10);
}

/** "YYYY-MM" ตามเวลาไทย */
/** ชั่วโมงเวลาไทย 0–23 */
export const hourOf = (unix: number) => Math.floor(((unix + 7 * 3600) % 86400) / 3600);

export const bkkMonth = (unix: number) => bkkDay(unix).slice(0, 7);

/** เวลาเริ่มเดือน (unix) ของ "YYYY-MM" ตามเวลาไทย */
export function monthStart(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return Date.UTC(y, m - 1, 1) / 1000 - OFFSET;
}

/** เดือนก่อนหน้าของ "YYYY-MM" */
export function prevMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** เดือนถัดไปของ "YYYY-MM" */
export function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** ชื่อเดือนย่อภาษาไทย เช่น "พ.ย." */
export function thaiMonthShort(month: string): string {
  const names = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  return names[Number(month.slice(5, 7)) - 1];
}
