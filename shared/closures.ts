/** วันหยุดร้าน (ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ) — วันที่เป็น "YYYY-MM-DD" ตามเวลาไทย */

export type Closure = { from: string; to: string; note?: string };

export const MAX_CLOSURES = 20;
/** ตั้งล่วงหน้าได้ไม่เกินกี่วัน */
export const CLOSURE_AHEAD_DAYS = 366;
/** ลูกค้าเห็นวันหยุดล่วงหน้ากี่วัน */
export const CLOSURE_NOTICE_DAYS = 7;

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (s: unknown): s is string =>
  typeof s === "string" && YMD.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

/** "YYYY-MM-DD" ตามเวลาไทย */
export const bkkYmd = (epochSec: number) => new Date((epochSec + 7 * 3600) * 1000).toISOString().slice(0, 10);

/** เลื่อนวัน "YYYY-MM-DD" ไป n วัน */
export const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** อ่านจาก DB/คำขอ → รายการที่ถูกรูปแบบ เรียงตามวันเริ่ม (ไม่ throw) */
export function parseClosures(raw: unknown): Closure[] {
  let v: unknown = raw;
  if (typeof raw === "string") {
    try {
      v = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(v)) return [];
  const out: Closure[] = [];
  for (const x of v) {
    if (!x || typeof x !== "object") continue;
    const { from, to, note } = x as Record<string, unknown>;
    if (!validDay(from) || !validDay(to) || to < from) continue;
    const c: Closure = { from, to };
    const n = typeof note === "string" ? note.trim().slice(0, 80) : "";
    if (n) c.note = n;
    out.push(c);
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)).slice(0, MAX_CLOSURES);
}

/** ก่อนบันทึก: ทิ้งช่วงที่จบไปแล้ว และช่วงที่เริ่มไกลเกินไป */
export function cleanClosures(raw: unknown, epochSec: number): Closure[] {
  const today = bkkYmd(epochSec);
  const last = addDays(today, CLOSURE_AHEAD_DAYS);
  return parseClosures(raw).filter((c) => c.to >= today && c.from <= last);
}

/** วันนั้นอยู่ในวันหยุดไหม (คืนช่วงที่ครอบ) */
export function closureOn(list: Closure[], ymd: string): Closure | null {
  return list.find((c) => c.from <= ymd && ymd <= c.to) ?? null;
}

/** หยุดวันนี้ หรือวันหยุดที่จะถึงภายใน CLOSURE_NOTICE_DAYS วัน (ให้ลูกค้าเห็นล่วงหน้า) */
export function closureNotice(list: Closure[], epochSec: number): (Closure & { now: boolean; reopen: string }) | null {
  const today = bkkYmd(epochSec);
  const until = addDays(today, CLOSURE_NOTICE_DAYS);
  const c = list.find((x) => x.to >= today && x.from <= until);
  if (!c) return null;
  // วันหยุดติดกันหลายช่วง → วันเปิดคือวันแรกที่ไม่อยู่ในช่วงใด
  let reopen = addDays(c.to, 1);
  for (let i = 0; i < MAX_CLOSURES && closureOn(list, reopen); i++) reopen = addDays(closureOn(list, reopen)!.to, 1);
  return { ...c, now: c.from <= today, reopen };
}

/** "24–26 ธ.ค." / "1 ม.ค." แบบสั้น */
export function closureText(c: Closure, lang: "th" | "en" = "th"): string {
  const loc = lang === "en" ? "en-GB" : "th-TH";
  const d = (s: string, month: boolean) =>
    new Date(`${s}T00:00:00Z`).toLocaleDateString(loc, { day: "numeric", ...(month ? { month: "short" } : {}), timeZone: "UTC" });
  if (c.from === c.to) return d(c.from, true);
  const sameMonth = c.from.slice(0, 7) === c.to.slice(0, 7);
  return `${sameMonth ? d(c.from, false) : d(c.from, true)}–${d(c.to, true)}`;
}
