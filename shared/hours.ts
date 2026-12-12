/** เวลาเปิด-ปิดร้าน (ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ) — นาทีนับจากเที่ยงคืน เวลาไทย, days[0] = วันอาทิตย์ */
import { bkkYmd, closureOn, parseClosures } from "./closures.ts";

export type Slot = [open: number, close: number];
export type Hours = { auto: boolean; days: Slot[][] };

export const DAY_TH = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
export const DAY_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const EMPTY_HOURS: Hours = { auto: false, days: [[], [], [], [], [], [], []] };

/** อ่านค่าจาก DB / คำขอ แล้วทำให้ถูกรูปแบบ (ช่วงละ 0–1440, open < close, ไม่เกิน 3 ช่วงต่อวัน) */
export function parseHours(raw: unknown): Hours {
  let v: any = raw;
  if (typeof raw === "string") {
    try {
      v = JSON.parse(raw);
    } catch {
      return EMPTY_HOURS;
    }
  }
  if (!v || typeof v !== "object" || !Array.isArray(v.days)) return EMPTY_HOURS;
  const days: Slot[][] = [];
  for (let d = 0; d < 7; d++) {
    const list = Array.isArray(v.days[d]) ? v.days[d] : [];
    const slots: Slot[] = [];
    for (const s of list.slice(0, 3)) {
      const a = Math.round(Number(s?.[0]));
      const b = Math.round(Number(s?.[1]));
      if (Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b <= 1440 && a < b) slots.push([a, b]);
    }
    days.push(slots.sort((x, y) => x[0] - y[0]));
  }
  return { auto: Boolean(v.auto), days };
}

/** วันในสัปดาห์และนาทีของวัน ตามเวลาไทย */
export function bkkClock(epochSec: number): { day: number; minute: number } {
  const d = new Date((epochSec + 7 * 3600) * 1000);
  return { day: d.getUTCDay(), minute: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/** ช่วงที่กำลังเปิดอยู่ ณ เวลานั้น (null = นอกเวลา) */
export function currentSlot(h: Hours, epochSec: number): Slot | null {
  const { day, minute } = bkkClock(epochSec);
  return h.days[day]?.find(([a, b]) => minute >= a && minute < b) ?? null;
}

/** วินาที epoch ที่ช่วงปัจจุบันจะปิด */
export function slotCloseAt(slot: Slot, epochSec: number): number {
  const { minute } = bkkClock(epochSec);
  return epochSec - (epochSec % 60) + (slot[1] - minute) * 60;
}

/** ร้านเปิดรับออเดอร์ตอนนี้ไหม: วันหยุดที่ตั้งไว้ = ปิดเสมอ · โหมดอัตโนมัติดูตารางเวลา (เว้นกดปิดชั่วคราว) ไม่งั้นดูสวิตช์ */
export function isShopOpen(
  s: { is_open: number | boolean; hours?: string | null; closed_until?: number | null; closures?: string | null },
  epochSec: number
): boolean {
  if (s.closures && closureOn(parseClosures(s.closures), bkkYmd(epochSec))) return false;
  const h = parseHours(s.hours ?? null);
  if (!h.auto) return Boolean(s.is_open);
  if ((s.closed_until ?? 0) > epochSec) return false;
  return currentSlot(h, epochSec) !== null;
}

export const fmtMinute = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** "10:00–14:00, 17:00–20:00" หรือ "" ถ้าวันนั้นปิด */
export const slotsText = (slots: Slot[]) => slots.map(([a, b]) => `${fmtMinute(a)}–${fmtMinute(b)}`).join(", ");
