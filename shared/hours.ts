/** เวลาเปิด-ปิดร้าน (ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ) — นาทีนับจากเที่ยงคืน เวลาไทย, days[0] = วันอาทิตย์ */
import { bkkYmd, closureOn, parseClosures, partClosureAt } from "./closures.ts";

/** ค่าใน shops.closed_until ที่แปลว่า "ปิดรับออเดอร์ชั่วคราว": ปิดจนกว่าร้านจะกดเปิดเอง (ปี 2100) */
export const PAUSED_UNTIL = 4102444800;

/** open = รับอยู่ · paused = ปิดชั่วคราว ต้องกดเปิดเอง · closed = ปิดร้าน (นอกเวลา วันหยุด หรือกดปิดร้าน) */
export type OpenState = "open" | "paused" | "closed";
type OpenRow = {
  is_open: number | boolean;
  hours?: string | null;
  closed_until?: number | null;
  closures?: string | null;
  /** ค้างค่าบริการเกินกำหนด = ปิดรับออเดอร์จนกว่าจะจ่าย */ fee_overdue?: number | null;
};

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

const isPaused = (s: { closed_until?: number | null }) => (s.closed_until ?? 0) >= PAUSED_UNTIL;

/** ร้านเปิดรับออเดอร์ตอนนี้ไหม: ปิดชั่วคราวและวันหยุด = ปิดเสมอ · โหมดอัตโนมัติดูตารางเวลา (เว้นกดปิดร้านวันนี้) ไม่งั้นดูสวิตช์ */
export function isShopOpen(s: OpenRow, epochSec: number): boolean {
  if (s.fee_overdue || isPaused(s)) return false;
  if (s.closures) {
    const off = parseClosures(s.closures);
    if (closureOn(off, bkkYmd(epochSec)) || partClosureAt(off, epochSec)) return false;
  }
  const h = parseHours(s.hours ?? null);
  if (!h.auto) return Boolean(s.is_open);
  if ((s.closed_until ?? 0) > epochSec) return false;
  return currentSlot(h, epochSec) !== null;
}

export function openState(s: OpenRow, epochSec: number): OpenState {
  return isPaused(s) ? "paused" : isShopOpen(s, epochSec) ? "open" : "closed";
}

/** เที่ยงคืนถัดไป (เวลาไทย) */
const nextMidnight = (epochSec: number) => (Math.floor((epochSec + 7 * 3600) / 86400) + 1) * 86400 - 7 * 3600;

/**
 * กด "ปิดร้าน" ในโหมดอัตโนมัติ: ปิดถึงหมดวันขายนี้
 * ร้านที่ขายข้ามเที่ยงคืน (…–24:00 ต่อด้วย 00:00–…) นับช่วงหลังเที่ยงคืนเป็นวันขายเดียวกับเมื่อคืน
 */
export function dayCloseAt(h: Hours, epochSec: number): number {
  const { day, minute } = bkkClock(epochSec);
  const tail = (d: number) => (h.days[(d + 6) % 7].some((s) => s[1] === 1440) ? h.days[d].find((s) => s[0] === 0 && s[1] < 1440) : undefined);
  const early = tail(day);
  if (early && minute < early[1]) return slotCloseAt(early, epochSec);
  const midnight = nextMidnight(epochSec);
  const late = tail((day + 1) % 7);
  return late ? midnight + late[1] * 60 : midnight;
}

/** ร้านจะเปิดเองอีกทีเมื่อไร (null = เปิดอยู่ ปิดชั่วคราว หรือต้องกดเปิดเอง) */
export function nextOpenAt(s: OpenRow, epochSec: number): number | null {
  const h = parseHours(s.hours ?? null);
  if (s.fee_overdue || openState(s, epochSec) !== "closed") return null;
  const off = parseClosures(s.closures ?? null);
  // หยุดเฉพาะช่วง: จบช่วงแล้วเปิดเอง ถ้าเวลานั้นร้านควรเปิดอยู่
  const part = partClosureAt(off, epochSec);
  if (part) {
    const end = Math.floor((epochSec + 7 * 3600) / 86400) * 86400 - 7 * 3600 + part.at![1] * 60;
    if (isShopOpen(s, end)) return end;
  }
  if (!h.auto) return null;
  const from = Math.max(epochSec, s.closed_until ?? 0);
  const today = nextMidnight(epochSec) - 86400;
  for (let i = 0; i < 60; i++) {
    const start = today + i * 86400;
    if (closureOn(off, bkkYmd(start))) continue;
    for (const [a, b] of h.days[bkkClock(start).day]) {
      if (start + b * 60 <= from) continue;
      let at = Math.max(start + a * 60, from);
      const p = partClosureAt(off, at);
      if (p) at = start + p.at![1] * 60;
      if (at < start + b * 60) return at;
    }
  }
  return null;
}

export const fmtMinute = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** "10:00–14:00, 17:00–20:00" หรือ "" ถ้าวันนั้นปิด */
export const slotsText = (slots: Slot[]) => slots.map(([a, b]) => `${fmtMinute(a)}–${fmtMinute(b)}`).join(", ");
