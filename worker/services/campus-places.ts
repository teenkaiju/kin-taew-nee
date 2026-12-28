/**
 * สถานที่รอบ มจพ. ที่แอดมินใส่เอง (หอพัก ตึก ซอย พร้อมชื่อที่คนเรียก) · ค้นจากที่นี่ก่อน แล้วเติมด้วยแผนที่กลาง (services/places.ts)
 */
import type { Env } from "../types.ts";
import type { Place } from "./places.ts";
import { placeKey, rankPlaces, type Candidate } from "../../shared/place-search.ts";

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

type Entry = Candidate<CampusPlace>;
export const entry = (p: CampusPlace & { people?: number }): Entry => ({
  item: p,
  keys: [p.name, ...p.aliases].map(placeKey),
  km: meters(KMUTNB, p) / 1000,
  home: p.kind !== "spot",
  // แอดมินใส่ (ไม่มี people) หรือลูกค้าปักตรงกันแล้ว
  sure: p.people === undefined || p.people > 0,
});

const KEEP_MS = 5 * 60_000;
let memo: { until: number; index: Promise<Entry[]> } | null = null;
/** รายชื่อมีหลายพันที่ จึงจำไว้ 5 นาที ไม่อ่านฐานข้อมูลใหม่ทุกครั้งที่มีคนพิมพ์ค้น */
function placeIndex(env: Env): Promise<Entry[]> {
  if (!memo || memo.until < Date.now()) {
    const index = searchablePlaces(env).then((l) => l.map(entry));
    memo = { until: Date.now() + KEEP_MS, index };
    index.catch(() => (memo = null));
  }
  return memo.index;
}
/** แอดมินเพิ่งแก้: ค้นรอบหน้าอ่านใหม่ (เครื่องอื่นเห็นภายใน 5 นาที) */
export const forgetIndex = () => void (memo = null);

const show = (p: CampusPlace): Place => {
  // ชื่อซ้ำหลายสาขา (เซเว่น อเมซอน) ไม่มีซอยบอก → บอกระยะแทน
  const far = Math.round(meters(KMUTNB, p) / 50) * 50;
  const road = /ซอย|ถนน|มจพ/.test(p.detail) ? "" : far < 1000 ? `${far} ม. จาก มจพ.` : `${(far / 1000).toFixed(1)} กม. จาก มจพ.`;
  return { name: p.name, detail: [p.detail, road].filter(Boolean).join(" · "), lat: p.lat, lng: p.lng };
};

export const searchIn = (q: string, index: Entry[], more: Place[] = [], max = 6): Place[] => {
  type Any = { place: Place; ours: boolean };
  const list: Candidate<Any>[] = index.map((e) => ({ ...e, item: { place: e.item as Place, ours: true } }));
  // แผนที่กลางให้คะแนนด้วยกติกาเดียวกัน · จุดที่รู้จักทั่วไปหมุดเชื่อได้กว่าข้อมูลเปิด
  for (const p of more) list.push({ item: { place: p, ours: false }, keys: [placeKey(p.name)], km: meters(KMUTNB, p) / 1000, sure: true });
  const out: Any[] = [];
  const add = (x: Any) => {
    const same = out.some((o) => meters(o.place, x.place) < 35 && (o.ours !== x.ours || placeKey(o.place.name).text === placeKey(x.place.name).text));
    if (!same && out.length < max) out.push(x);
  };
  for (const r of rankPlaces(q, list, max * 3)) add(r.item);
  // ที่เหลือของแผนที่กลาง (เขาเจอจากที่อยู่ ไม่ใช่ชื่อ) ต่อท้าย
  for (const p of more) if (!out.some((o) => o.place === p)) add({ place: p, ours: false });
  return out.map((x) => (x.ours ? show(x.place as CampusPlace) : x.place));
};
export const findCampus = (q: string, list: CampusPlace[], max = 4): Place[] => searchIn(q, list.map(entry), [], max);
export const searchPlacesOf = async (env: Env, q: string, more: Place[]) => searchIn(q, await placeIndex(env), more);

export type NearPlace = Place & { m: number };
/** ชื่อของจุดที่ปักหมุด: auto = มั่นใจพอจะเติมชื่อให้เอง · list = ชื่อใกล้ ๆ ให้แตะเลือก */
export function nearIn(at: { lat: number; lng: number }, index: Entry[]): { auto: string | null; list: NearPlace[] } {
  const near = index
    .map((e) => ({ e, m: meters(at, e.item) }))
    .filter((x) => x.m <= (x.e.home ? 90 : 45))
    // หอและตึกมาก่อนร้าน ที่ที่มีคนยืนยันมาก่อนที่หมุดโดยประมาณ
    .sort((a, b) => a.m - (a.e.home ? 40 : 0) - (a.e.sure ? 10 : 0) - (b.m - (b.e.home ? 40 : 0) - (b.e.sure ? 10 : 0)));
  const [first, second] = near.filter((x) => x.e.home);
  const sure = first && first.m <= (first.e.sure ? 50 : 35) && (!second || second.m - first.m >= 8 || second.m > 50);
  const seen = new Set<string>();
  const list = near.filter((x) => !seen.has(x.e.keys[0].text) && seen.add(x.e.keys[0].text)).slice(0, 4);
  return {
    auto: sure ? first.e.item.name : null,
    list: list.map(({ e, m }) => ({ name: e.item.name, detail: e.item.detail, lat: e.item.lat, lng: e.item.lng, m: Math.round(m) })),
  };
}
/** หอและตึกทั้งหมด [ชื่อ, lat, lng] ให้เครื่องลูกค้าหาชื่อที่ "สั่งจาก" เอง (ตำแหน่งปัจจุบันไม่ออกจากเครื่อง) */
export const homeNames = async (env: Env) =>
  (await placeIndex(env)).filter((e) => e.home && /[ก-๙a-z]{3}/i.test(e.item.name)).map((e) => [e.item.name, e.item.lat, e.item.lng] as const);

export const nearPlaces = async (env: Env, at: { lat: number; lng: number }) =>
  inArea(at.lat, at.lng) ? nearIn(at, await placeIndex(env)) : { auto: null, list: [] };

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
