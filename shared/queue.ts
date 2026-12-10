/** คิวรวม (ลูกค้าหน้าร้าน + ออนไลน์) และนัดเวลารับ — ฟังก์ชันล้วน ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ */
import { isShopOpen } from "./hours.ts";

/** ความยาวช่วงนัดรับ (นาที) */
export const SLOT_MINUTES = 15;
/** ออเดอร์นัดรับนับเข้าคิวเมื่อเหลือเวลาถึงช่วงนัดไม่เกินนี้ (วินาที) */
export const SCHEDULED_QUEUE_LEAD = 30 * 60;
/** สถานะออเดอร์ออนไลน์ที่ยังอยู่ในคิว (รอตรวจสลิป / กำลังทำ) */
export const QUEUE_ORDER_STATUSES = ["slip_review", "preparing"] as const;

/** เลขคิวที่แสดง เช่น 7 → "07" */
export const queueLabel = (n: number) => String(n).padStart(2, "0");

/** เวลารอโดยประมาณ (นาที) ถ้าสั่งตอนนี้: เวลาทำของร้าน + คิวที่อยู่ก่อนหน้า × นาทีต่อออเดอร์ */
export function waitMinutes(ahead: number, prepMinutes: number, minutesPerOrder: number): number {
  return Math.max(1, Math.round(prepMinutes + Math.max(0, ahead) * Math.max(0, minutesPerOrder)));
}

export type PickupSlot = { at: number; left: number };

/**
 * ช่วงนัดรับที่เลือกได้วันนี้ (เวลาไทย): เริ่มหลังเวลาทำของร้าน ปัดขึ้นทีละ 15 นาที
 * ต้องอยู่ในเวลาเปิด (โหมดอัตโนมัติ) หรือภายใน 3 ชม. (โหมดเปิด-ปิดเอง) · left = ที่ว่างที่เหลือ
 */
export function pickupSlots(
  shop: { is_open: number | boolean; hours?: string | null; closed_until?: number | null; prep_minutes: number },
  nowSec: number,
  capacity: number,
  taken: Record<number, number>
): PickupSlot[] {
  if (capacity <= 0) return [];
  const step = SLOT_MINUTES * 60;
  const first = Math.ceil((nowSec + shop.prep_minutes * 60) / step) * step;
  // จบวันตามเวลาไทย (UTC+7)
  const dayEnd = Math.floor((nowSec + 7 * 3600) / 86400) * 86400 + 86400 - 7 * 3600;
  let auto = false;
  try {
    auto = Boolean(shop.hours && JSON.parse(shop.hours)?.auto);
  } catch {
    auto = false;
  }
  const until = Math.min(dayEnd, auto ? dayEnd : nowSec + 3 * 3600);
  const out: PickupSlot[] = [];
  for (let at = first; at < until && out.length < 32; at += step) {
    // โหมดอัตโนมัติ: ช่วงนั้นต้องอยู่ในเวลาเปิด และไม่อยู่ในช่วงปิดชั่วคราว · โหมดเปิดเอง: ร้านต้องเปิดอยู่
    const open = isShopOpen(shop, auto ? at : nowSec);
    if (!open) continue;
    out.push({ at, left: Math.max(0, capacity - (taken[at] ?? 0)) });
  }
  return out;
}

/** "12:15–12:30" ตามเวลาไทย */
export function slotText(at: number): string {
  const fmt = (s: number) => {
    const d = new Date((s + 7 * 3600) * 1000);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  };
  return `${fmt(at)}–${fmt(at + SLOT_MINUTES * 60)}`;
}
