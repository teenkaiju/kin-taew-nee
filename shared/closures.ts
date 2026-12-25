/** วันหยุดร้าน (ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ) — วันที่เป็น "YYYY-MM-DD" ตามเวลาไทย */

export type ClosureMethod = "pickup" | "delivery" | "dinein";
/**
 * at = หยุดเฉพาะช่วงเวลา [นาทีเริ่ม, นาทีจบ] ของทุกวันในช่วง · only = งดเฉพาะบริการ · ไม่มีทั้งสอง = หยุดทั้งวัน
 * ahead = ให้ลูกค้าเห็นล่วงหน้ากี่วัน (ไม่ใส่ = CLOSURE_NOTICE_DAYS)
 */
export type Closure = { from: string; to: string; note?: string; at?: [number, number]; only?: ClosureMethod[]; ahead?: number };

export const CLOSURE_METHODS: ClosureMethod[] = ["pickup", "delivery", "dinein"];
export const CLOSURE_AHEAD_OPTIONS = [3, 7, 14] as const;
export const MAX_CLOSURES = 40;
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
    const { from, to, note, at, only, ahead } = x as Record<string, unknown>;
    if (!validDay(from) || !validDay(to) || to < from) continue;
    const c: Closure = { from, to };
    const n = typeof note === "string" ? note.trim().slice(0, 80) : "";
    if (n) c.note = n;
    if (Array.isArray(at)) {
      const [a, b] = at.map((v) => Math.round(Number(v)));
      // เวลาผิด = ทิ้งทั้งรายการ ไม่งั้นกลายเป็นหยุดทั้งวัน
      if (!(a >= 0 && b <= 1440 && a < b)) continue;
      if (b - a < 1440) c.at = [a, b];
    }
    if (Array.isArray(only)) {
      const list = CLOSURE_METHODS.filter((m) => only.includes(m));
      if (!list.length) continue;
      if (list.length < CLOSURE_METHODS.length) c.only = list;
    }
    if ((CLOSURE_AHEAD_OPTIONS as readonly unknown[]).includes(ahead) && ahead !== CLOSURE_NOTICE_DAYS) c.ahead = ahead as number;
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

/**
 * แอปรุ่นเก่าไม่รู้จัก at/only/ahead และส่งรายการเดิมกลับมาโดยไม่มีช่องพวกนี้ → เติมของเดิมให้
 * แอปรุ่นใหม่ส่ง at/only มาเสมอ (ไม่มี = null)
 */
export function keepExtras(raw: unknown, saved: Closure[]): unknown {
  if (!Array.isArray(raw)) return raw;
  return raw.map((x) => {
    if (!x || typeof x !== "object" || "at" in x || "only" in x) return x;
    const old = saved.find((c) => c.from === x.from && c.to === x.to && (c.note ?? "") === (typeof x.note === "string" ? x.note.trim() : ""));
    return old ? { ...old } : x;
  });
}

export const isFullDay = (c: Closure) => !c.at && !c.only;
const covers = (c: Closure, ymd: string) => c.from <= ymd && ymd <= c.to;
const bkkMinute = (epochSec: number) => Math.floor(((((epochSec + 7 * 3600) % 86400) + 86400) % 86400) / 60);

/** วันนั้นหยุดทั้งวันไหม (คืนช่วงที่ครอบ) */
export function closureOn(list: Closure[], ymd: string): Closure | null {
  return list.find((c) => isFullDay(c) && covers(c, ymd)) ?? null;
}

/** ปิดทั้งร้านเฉพาะช่วงเวลา ณ ตอนนี้ */
export function partClosureAt(list: Closure[], epochSec: number): Closure | null {
  const day = bkkYmd(epochSec);
  const m = bkkMinute(epochSec);
  return list.find((c) => c.at && !c.only && covers(c, day) && m >= c.at[0] && m < c.at[1]) ?? null;
}

/** บริการที่งดอยู่ ณ เวลานั้น */
export function methodsOff(list: Closure[], epochSec: number): ClosureMethod[] {
  const day = bkkYmd(epochSec);
  const m = bkkMinute(epochSec);
  const off = new Set(list.filter((c) => c.only && covers(c, day) && (!c.at || (m >= c.at[0] && m < c.at[1]))).flatMap((c) => c.only!));
  return CLOSURE_METHODS.filter((x) => off.has(x));
}

/** ร้านตามวันหยุดตอนนี้: ปิดบริการที่งดไว้ */
export function withClosures<S extends { closures?: string | null; accept_pickup?: number; accept_delivery?: number; accept_dinein?: number }>(
  s: S,
  t: number
): S {
  if (!s.closures) return s;
  const off = methodsOff(parseClosures(s.closures), t);
  if (!off.length) return s;
  return { ...s, ...Object.fromEntries(off.map((m) => [`accept_${m}`, 0])) };
}

/** เปิดก่อนกำหนด: ตัดวันนี้ออก (rest = ยกเลิกวันที่เหลือทั้งหมดด้วย) */
export function reopenNow(list: Closure[], today: string, rest: boolean): Closure[] {
  return list.flatMap((c) => {
    if (!isFullDay(c) || !covers(c, today)) return [c];
    const out: Closure[] = [];
    if (c.from < today) out.push({ ...c, to: addDays(today, -1) });
    if (!rest && c.to > today) out.push({ ...c, from: addDays(today, 1) });
    return out;
  });
}

/** หยุดซ้ำทุกสัปดาห์: รายการแรกกับอีก times-1 สัปดาห์ */
export const repeatWeekly = (c: Closure, times: number): Closure[] =>
  Array.from({ length: Math.max(1, times) }, (_, i) => ({ ...c, from: addDays(c.from, i * 7), to: addDays(c.to, i * 7) }));

/** หยุดวันนี้ หรือวันหยุดที่จะถึงภายใน CLOSURE_NOTICE_DAYS วัน (ให้ลูกค้าเห็นล่วงหน้า) */
export function closureNotice(list: Closure[], epochSec: number): (Closure & { now: boolean; reopen: string }) | null {
  const today = bkkYmd(epochSec);
  const c = list.find((x) => isFullDay(x) && x.to >= today && x.from <= addDays(today, x.ahead ?? CLOSURE_NOTICE_DAYS));
  if (!c) return null;
  // วันหยุดติดกันหลายช่วง → วันเปิดคือวันแรกที่ไม่อยู่ในช่วงใด
  let reopen = addDays(c.to, 1);
  for (let i = 0; i < MAX_CLOSURES && closureOn(list, reopen); i++) reopen = addDays(closureOn(list, reopen)!.to, 1);
  return { ...c, now: c.from <= today, reopen };
}

/**
 * หยุดบางช่วงหรืองดบางบริการที่ใกล้สุด · แยกจาก closureNotice เพราะแอปรุ่นเก่าอ่าน closure แล้วบอกว่า "วันนี้ร้านหยุด"
 */
export function partNotice(list: Closure[], epochSec: number): (Closure & { now: boolean }) | null {
  const today = bkkYmd(epochSec);
  const m = bkkMinute(epochSec);
  const c = list.find(
    (x) => !isFullDay(x) && x.to >= today && x.from <= addDays(today, x.ahead ?? CLOSURE_NOTICE_DAYS) && !(x.to === today && x.at && m >= x.at[1]) // ของวันนี้ที่ผ่านไปแล้ว
  );
  return c ? { ...c, now: covers(c, today) && (!c.at || (m >= c.at[0] && m < c.at[1])) } : null;
}

/** "24–26 ธ.ค." / "1 ม.ค." แบบสั้น */
export function closureText(c: Pick<Closure, "from" | "to">, lang: "th" | "en" = "th"): string {
  const loc = lang === "en" ? "en-GB" : "th-TH";
  const d = (s: string, month: boolean) =>
    new Date(`${s}T00:00:00Z`).toLocaleDateString(loc, { day: "numeric", ...(month ? { month: "short" } : {}), timeZone: "UTC" });
  if (c.from === c.to) return d(c.from, true);
  const sameMonth = c.from.slice(0, 7) === c.to.slice(0, 7);
  return `${sameMonth ? d(c.from, false) : d(c.from, true)}–${d(c.to, true)}`;
}
