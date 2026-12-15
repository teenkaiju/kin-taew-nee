/**
 * จำหน้าที่ลูกค้าอยู่ตอนออกจากแอป (สลับไปแอปธนาคาร ฯลฯ) แล้วพากลับตอนเปิดใหม่
 * - หน้าจ่ายเงินของออเดอร์: กลับได้ภายใน PAY_MS ทั้งเว็บที่ติดตั้งลงจอและเบราว์เซอร์ (เช็กกับเซิร์ฟเวอร์ก่อนว่ายังรอจ่าย)
 * - หน้าอื่น: กลับเฉพาะแอปที่ติดตั้งลงจอ (เบราว์เซอร์จำที่อยู่เองอยู่แล้ว) ภายใน PAGE_MS
 * ตรรกะล้วน ไม่แตะ window/localStorage เพื่อทดสอบได้ (ตัวเรียกอยู่ src/lib/resume.ts)
 */
export type SavedSpot = { path: string; at: number; paying?: boolean };

export const PAY_MS = 6 * 3600_000;
export const PAGE_MS = 30 * 60_000;
export const PAYING_STATUSES = ["pending_payment", "awaiting_slip"];

/** หน้าที่ไม่ควรพากลับ (ล็อกอิน/ลบบัญชี/ร้าน/แอดมิน/หน้าแรก) */
export function rememberable(path: string): boolean {
  if (!path.startsWith("/") || path === "/") return false;
  return !/^\/(login|shop|admin|account\/delete)(\/|$)/.test(path);
}

/** หน้าจ่ายเงินของออเดอร์ /o/:id → id */
export function orderIdOf(path: string): string | null {
  const m = /^\/o\/([^/]+)$/.exec(path);
  return m ? decodeURIComponent(m[1]) : null;
}

/** เปิดแอปมาที่ "/" ควรพากลับไปไหน · null = อยู่หน้าแรก */
export function pickResume(
  saved: SavedSpot | null,
  now: number,
  opts: { standalone: boolean }
): { kind: "pay"; path: string; orderId: string } | { kind: "page"; path: string } | null {
  if (!saved || typeof saved.path !== "string" || typeof saved.at !== "number" || !rememberable(saved.path)) return null;
  const age = now - saved.at;
  if (age < 0) return null;
  const orderId = orderIdOf(saved.path);
  if (saved.paying && orderId && age <= PAY_MS) return { kind: "pay", path: saved.path, orderId };
  if (opts.standalone && age <= PAGE_MS) return { kind: "page", path: saved.path };
  return null;
}
