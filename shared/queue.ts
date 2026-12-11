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

/** นาทีต่อออเดอร์ที่ใช้จริง: ค่าอัตโนมัติ (ถ้าเปิดและมีข้อมูลพอ) ไม่งั้นค่าที่ร้านตั้ง */
export function effectiveQueueMinutes(s: { queue_minutes?: number | null; queue_auto?: number | boolean | null; queue_minutes_auto?: number | null }): number {
  if (s.queue_auto && s.queue_minutes_auto) return s.queue_minutes_auto;
  return s.queue_minutes ?? 3;
}

/** ข้อมูลขั้นต่ำก่อนใช้ค่าอัตโนมัติ (จำนวนช่วงห่างระหว่างออเดอร์ที่พร้อม) */
export const AUTO_MIN_SAMPLES = 20;

/**
 * นาทีต่อออเดอร์จากเวลาที่ออเดอร์พร้อมจริง (ออนไลน์ + หน้าร้าน) ย้อนหลัง:
 * ใช้ช่วงห่างระหว่างออเดอร์ที่พร้อมต่อกัน ไม่เกิน 20 นาที (ช่วงที่ร้านทำงานต่อเนื่อง) แล้วเอาค่ากลาง (median)
 * ข้อมูลไม่พอ = null
 */
export function medianGapMinutes(readyTimes: number[]): number | null {
  const ts = [...readyTimes].sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < ts.length; i++) {
    const g = ts[i] - ts[i - 1];
    if (g > 0 && g <= 20 * 60) gaps.push(g);
  }
  if (gaps.length < AUTO_MIN_SAMPLES) return null;
  gaps.sort((a, b) => a - b);
  const mid = gaps.length >> 1;
  const median = gaps.length % 2 ? gaps[mid] : (gaps[mid - 1] + gaps[mid]) / 2;
  return Math.min(30, Math.max(1, Math.round(median / 60)));
}
