/**
 * ตารางช่องแบนเนอร์สำหรับหน้าแอดมิน (สัปดาห์นี้ + สัปดาห์หน้า) — ฟังก์ชันล้วน ไม่แตะ DB
 *
 * เป็น "มุมมอง" ของกฎเดิม ไม่ใช่การจองรายสัปดาห์:
 * - แบนเนอร์ที่ผ่านแล้วกินช่องตั้งแต่ starts_at ถึง ends_at
 * - แบนเนอร์รอตรวจกินช่องตั้งแต่ตอนนี้ (ถ้ากดผ่านตอนนี้จะแสดงถึง now + 7 วัน)
 * - แจกช่องแบบคงที่: เรียงตามเวลาเริ่ม (ผ่านแล้วก่อน แล้วรอตรวจตามเวลาจอง) ใส่ช่องเลขน้อยสุดที่ว่างในเวลานั้น
 * สัปดาห์เริ่มวันจันทร์ 00:00 เวลาไทย
 */
import { bkkDay } from "./bkk-time.ts";

const OFFSET = 7 * 3600;
const DAY = 86400;
const WEEK = 7 * DAY;

export type ScheduleBanner = {
  id: string;
  shop_name: string;
  review: "approved" | "pending";
  starts_at: number;
  ends_at: number;
  created_at: number;
};

export type SlotCell = { slot: number; state: "live" | "pending" | "free"; banner_id?: string; shop_name?: string; until?: number };
export type ScheduleWeek = { starts_at: number; ends_at: number; start_day: string; end_day: string; cells: SlotCell[] };
export type BannerSchedule = {
  weeks: ScheduleWeek[];
  /** กดผ่านแล้วขึ้นได้ทันทีไหม (แบนเนอร์ที่ขึ้นอยู่ยังไม่เต็มช่อง) */
  can_approve_now: boolean;
  /** ถ้าเต็ม: เวลาที่แบนเนอร์ที่ขึ้นอยู่อันแรกหมด (กดผ่านได้ตั้งแต่ตอนนั้น) */
  next_free_at: number | null;
  /** แบนเนอร์ที่ไม่มีช่องให้ (เช่น ลดจำนวนช่องลงทีหลัง) */
  overflow: number;
};

/** เวลาเริ่มสัปดาห์ (วันจันทร์ 00:00 เวลาไทย) ของเวลา t */
export function bkkWeekStart(t: number): number {
  const day = Math.floor((t + OFFSET) / DAY);
  // 1970-01-01 เป็นวันพฤหัส → (day + 3) % 7 = จำนวนวันนับจากวันจันทร์
  const monday = day - ((day + 3) % 7);
  return monday * DAY - OFFSET;
}

type Interval = { b: ScheduleBanner; start: number; end: number };

/** แจกช่อง: คืน [ช่อง 0..slots-1] → รายการแบนเนอร์ในช่องนั้น (เรียงตามเวลา) และจำนวนที่ล้น */
export function allocateSlots(banners: ScheduleBanner[], slots: number, now: number, bannerDays = 7) {
  const items: Interval[] = banners
    .map((b) => (b.review === "pending" ? { b, start: now, end: now + bannerDays * DAY } : { b, start: b.starts_at, end: b.ends_at }))
    .filter((x) => x.b.review === "pending" || x.end > now)
    .sort(
      (x, y) =>
        Number(x.b.review === "pending") - Number(y.b.review === "pending") ||
        x.start - y.start ||
        x.b.created_at - y.b.created_at ||
        (x.b.id < y.b.id ? -1 : x.b.id > y.b.id ? 1 : 0)
    );
  const lanes: Interval[][] = Array.from({ length: Math.max(0, slots) }, () => []);
  let overflow = 0;
  for (const it of items) {
    const lane = lanes.find((l) => l.every((o) => o.end <= it.start || o.start >= it.end));
    if (lane) lane.push(it);
    else overflow++;
  }
  return { lanes, overflow };
}

export function bannerSchedule(banners: ScheduleBanner[], slots: number, now: number, bannerDays = 7, weeks = 2): BannerSchedule {
  const { lanes, overflow } = allocateSlots(banners, slots, now, bannerDays);
  const first = bkkWeekStart(now);
  const out: ScheduleWeek[] = [];
  for (let w = 0; w < weeks; w++) {
    const ws = first + w * WEEK;
    const we = ws + WEEK;
    // สัปดาห์นี้ดู ณ ตอนนี้ · สัปดาห์ถัดไปดู ณ ต้นสัปดาห์ (ถ้าไม่มีใคร ใช้คนแรกที่คาบเกี่ยวในสัปดาห์)
    const at = Math.max(ws, now);
    const cells: SlotCell[] = lanes.map((lane, i) => {
      const hit = lane.find((o) => o.start <= at && o.end > at) ?? lane.find((o) => o.start < we && o.end > Math.max(ws, now));
      if (!hit) return { slot: i + 1, state: "free" };
      return hit.b.review === "pending"
        ? { slot: i + 1, state: "pending", banner_id: hit.b.id, shop_name: hit.b.shop_name }
        : { slot: i + 1, state: "live", banner_id: hit.b.id, shop_name: hit.b.shop_name, until: hit.end };
    });
    out.push({ starts_at: ws, ends_at: we, start_day: bkkDay(ws), end_day: bkkDay(we - 1), cells });
  }
  const liveEnds = banners
    .filter((b) => b.review === "approved" && b.ends_at > now)
    .map((b) => b.ends_at)
    .sort((a, b) => a - b);
  const canNow = liveEnds.length < slots;
  return {
    weeks: out,
    can_approve_now: canNow,
    // ต้องรอให้แบนเนอร์ที่ขึ้นอยู่หมดจนเหลือน้อยกว่าจำนวนช่อง
    next_free_at: canNow || slots <= 0 ? null : liveEnds[liveEnds.length - slots],
    overflow,
  };
}

/** สร้างตารางจากแถวที่หน้าแอดมินดึงอยู่แล้ว (แบนเนอร์ที่ขึ้นอยู่ + ที่รอตรวจ) */
export function scheduleOf(
  live: { id: string; shop_name: string; starts_at: number; ends_at: number }[],
  pending: { id: string; shop_name: string; created_at: number }[],
  slots: number,
  now: number,
  bannerDays = 7
) {
  const rows: ScheduleBanner[] = [
    ...live.map((b) => ({
      id: b.id,
      shop_name: b.shop_name,
      review: "approved" as const,
      starts_at: b.starts_at,
      ends_at: b.ends_at,
      created_at: b.starts_at,
    })),
    ...pending.map((b) => ({ id: b.id, shop_name: b.shop_name, review: "pending" as const, starts_at: now, ends_at: now, created_at: b.created_at })),
  ];
  return bannerSchedule(rows, slots, now, bannerDays);
}
