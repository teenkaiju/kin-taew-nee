/**
 * สถานที่รอบ มจพ. ที่แอดมินใส่เอง (หอพัก ตึก ซอย พร้อมชื่อที่คนเรียก) · ค้นจากที่นี่ก่อน แล้วเติมด้วยแผนที่กลาง (services/places.ts)
 */
import type { Env } from "../types.ts";
import type { Place } from "./places.ts";

const KMUTNB = { lat: 13.8196, lng: 100.5145 };
/** ระยะเส้นตรง (เมตร) ใช้ได้ในระยะไม่กี่กิโลเมตร */
export const meters = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 111_200, (a.lng - b.lng) * 111_200 * Math.cos((a.lat * Math.PI) / 180));

export type CampusPlace = {
  id: string;
  name: string;
  aliases: string[];
  detail: string;
  lat: number;
  lng: number;
  /** หอ ตึก หมู่บ้าน = home (ไม่ใส่ = home) · ร้านและจุดอื่น = spot */ kind?: "home" | "spot";
};
type Row = { id: string; name: string; aliases: string; detail: string; lat: number; lng: number };

export const PLACES_MAX = 500;
/** กรุงเทพฯ–นนทบุรี–ปทุมธานี (กรอบเดียวกับที่ค้นแผนที่กลาง) กันใส่พิกัดสลับกัน */
const inArea = (lat: number, lng: number) => lat > 13.6 && lat < 14.1 && lng > 100.3 && lng < 100.8;

/** ตัดเว้นวรรค จุด ขีด และวรรณยุกต์ ให้ "หอ พี.เอ็น" กับ "หอพีเอ็น" ตรงกัน */
export const flat = (s: string) =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s.\-_()·,/]+/g, "")
    .replace(/[\u0e48-\u0e4c]/g, "");

export async function campusPlaces(env: Env): Promise<CampusPlace[]> {
  const { results } = await env.DB.prepare("SELECT id, name, aliases, detail, lat, lng FROM places ORDER BY name LIMIT ?").bind(PLACES_MAX).all<Row>();
  return results.map((r) => ({ ...r, aliases: r.aliases.split("\n").filter(Boolean) }));
}

export type AutoPlace = CampusPlace & { source: "overture" | "customers"; kind: "home" | "spot"; people: number; far: number };
/** ที่ที่ระบบเพิ่มเอง: ข้อมูลเปิด หรือที่ที่ลูกค้าอย่างน้อย 3 คนปักตรงกัน · เรียงจากใกล้ มจพ. */
export async function autoPlaces(env: Env): Promise<AutoPlace[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, name, aliases, detail, lat, lng, source, kind, people FROM place_candidates WHERE state = 'new' LIMIT 8000"
  ).all<Row & Pick<AutoPlace, "source" | "kind" | "people">>();
  return results.map((r) => ({ ...r, aliases: r.aliases.split("\n").filter(Boolean), far: Math.round(meters(KMUTNB, r)) })).sort((a, b) => a.far - b.far);
}

/** ทุกที่ที่ลูกค้าค้นเจอ · ที่ที่ยังไม่มีใครยืนยันบอกไว้ในรายละเอียด (ทุกแอปแสดงให้เอง) */
export async function searchablePlaces(env: Env): Promise<CampusPlace[]> {
  const [ours, auto] = await Promise.all([campusPlaces(env), autoPlaces(env)]);
  return [...ours, ...auto.map((p) => (p.people ? p : { ...p, detail: [p.detail, "หมุดโดยประมาณ"].filter(Boolean).join(" · ") }))];
}

/** spot = ร้านและจุดอื่นจากข้อมูลเปิด หมุดเชื่อได้น้อยกว่าแผนที่กลาง */
type Found = Place & { spot: boolean };
type Indexed = { p: CampusPlace; keys: string[]; far: number };
const indexOf = (list: CampusPlace[]): Indexed[] => list.map((p) => ({ p, keys: [p.name, ...p.aliases].map(flat).filter(Boolean), far: meters(KMUTNB, p) }));

const KEEP_MS = 5 * 60_000;
let memo: { until: number; index: Promise<Indexed[]> } | null = null;
/** รายชื่อมีหลายพันที่ จึงจำไว้ 5 นาที ไม่อ่านฐานข้อมูลใหม่ทุกครั้งที่มีคนพิมพ์ค้น */
export async function searchCampus(env: Env, q: string, max = 5): Promise<Found[]> {
  if (!memo || memo.until < Date.now()) {
    const index = searchablePlaces(env).then(indexOf);
    memo = { until: Date.now() + KEEP_MS, index };
    index.catch(() => (memo = null));
  }
  return pickPlaces(q, await memo.index, max);
}
/** แอดมินเพิ่งแก้: ค้นรอบหน้าอ่านใหม่ (เครื่องอื่นเห็นภายใน 5 นาที) */
export const forgetIndex = () => void (memo = null);

export const findCampus = (q: string, list: CampusPlace[], max = 4): Place[] => pickPlaces(q, indexOf(list), max).map(({ spot: _, ...p }) => p);

/** ตรงทั้งคำ → ขึ้นต้น → มีคำนี้ → พิมพ์ครบทุกคำ · เท่ากันให้หอและตึกก่อนร้านค้า แล้วที่ใกล้ มจพ. ก่อน */
function pickPlaces(q: string, index: Indexed[], max: number): Found[] {
  const f = flat(q);
  if ([...f].length < 2) return [];
  const words = q.split(/\s+/).map(flat).filter(Boolean);
  const score = (keys: string[]) => {
    let best = 0;
    for (const x of keys) {
      if (x === f) return 4;
      if (x.startsWith(f)) best = Math.max(best, 3);
      else if (x.includes(f)) best = Math.max(best, 2);
      else if (!best && words.length > 1 && words.every((w) => x.includes(w))) best = 1;
    }
    return best;
  };
  const spot = (p: CampusPlace) => Number(p.kind === "spot");
  return index
    .map((r) => ({ ...r, s: score(r.keys) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => Number(b.s === 4) - Number(a.s === 4) || spot(a.p) - spot(b.p) || b.s - a.s || a.far - b.far)
    .slice(0, max)
    .map(({ p }) => ({ name: p.name, detail: p.detail || "รอบ มจพ.", lat: p.lat, lng: p.lng, spot: p.kind === "spot" }));
}

/** ตรวจข้อมูลที่แอดมินกรอก · คืนข้อความเมื่อผิด */
export function cleanPlace(b: Record<string, unknown> | null): Omit<CampusPlace, "id"> | string {
  const text = (v: unknown, n: number) => (typeof v === "string" ? v.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, n) : "");
  const name = text(b?.name, 80);
  if (name.length < 2) return "กรุณาใส่ชื่อสถานที่";
  const lat = Number(b?.lat);
  const lng = Number(b?.lng);
  if (b?.lat == null || b?.lng == null || !inArea(lat, lng)) return "ปักหมุดในแผนที่ก่อน (กรุงเทพฯ และปริมณฑลด้านเหนือ)";
  const raw = Array.isArray(b?.aliases) ? b.aliases : [];
  const aliases = [...new Set(raw.map((a) => text(a, 60)).filter((a) => a.length > 1 && a !== name))].slice(0, 10);
  return { name, aliases, detail: text(b?.detail, 80), lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

/** หอและตึกของเรา → แผนที่กลาง → ร้านจากข้อมูลเปิด · ชื่อเดียวกันแต่คนละที่ เชื่อแผนที่กลาง */
export function mergePlaces(ours: Found[], more: Place[], max = 6): Place[] {
  const near = (a: Place, b: Place, m: number) => meters(a, b) < m;
  const homes = ours.filter((p) => !p.spot);
  const fresh = more.filter((p) => !homes.some((o) => near(o, p, 35)));
  const known = new Set(more.map((p) => flat(p.name)));
  const spots = ours.filter((p) => p.spot && !known.has(flat(p.name)) && !fresh.some((m) => near(m, p, 35)));
  return [...homes, ...fresh, ...spots].slice(0, max).map(({ name, detail, lat, lng }) => ({ name, detail, lat, lng }));
}
