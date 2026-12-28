/**
 * รหัสข้อความแชท (รูปแบบเดียวกับ UUID) คิดจาก บัญชี + ที่อยู่ของห้อง + รหัสที่แอปตั้ง
 * เซิร์ฟเวอร์ (worker/lib/send-once.ts) และเว็บ (src/lib/outbox.ts) คิดเหมือนกัน จึงรู้ว่าข้อความที่รอส่งกับข้อความในห้องคืออันเดียวกัน
 */
export async function sendIdOf(userId: string, path: string, key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${userId}|${path}|${key}`)));
  const hex = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export const SEND_KEY = /^[A-Za-z0-9_-]{12,64}$/;
