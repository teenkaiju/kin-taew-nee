/**
 * สถานที่รอบ มจพ. ที่แอดมินใส่เอง (หอพัก ตึก ซอย พร้อมชื่อที่คนเรียก) · ค้นจากที่นี่ก่อน แล้วเติมด้วยแผนที่กลาง (services/places.ts)
 */
import type { Env } from "../types.ts";
import type { Place } from "./places.ts";

const KMUTNB = { lat: 13.8196, lng: 100.5145 };
/** ระยะเส้นตรง (เมตร) ใช้ได้ในระยะไม่กี่กิโลเมตร */
export const meters = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 111_200, (a.lng - b.lng) * 111_200 * Math.cos((a.lat * Math.PI) / 180));

export type CampusPlace = { id: string; name: string; aliases: string[]; detail: string; lat: number; lng: number };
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

export type AutoPlace = CampusPlace & { source: "overture" | "customers"; people: number; far: number };
/** ที่ที่ระบบเพิ่มเอง: ข้อมูลเปิด หรือที่ที่ลูกค้าอย่างน้อย 3 คนปักตรงกัน · เรียงจากใกล้ มจพ. */
export async function autoPlaces(env: Env): Promise<AutoPlace[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, name, aliases, detail, lat, lng, source, people FROM place_candidates WHERE state = 'new' LIMIT 500"
  ).all<Row & Pick<AutoPlace, "source" | "people">>();
  return results.map((r) => ({ ...r, aliases: r.aliases.split("\n").filter(Boolean), far: Math.round(meters(KMUTNB, r)) })).sort((a, b) => a.far - b.far);
}

/** ทุกที่ที่ลูกค้าค้นเจอ · ที่ที่ยังไม่มีใครยืนยันบอกไว้ในรายละเอียด (ทุกแอปแสดงให้เอง) */
export async function searchablePlaces(env: Env): Promise<CampusPlace[]> {
  const [ours, auto] = await Promise.all([campusPlaces(env), autoPlaces(env)]);
  return [...ours, ...auto.map((p) => (p.people ? p : { ...p, detail: [p.detail, "หมุดโดยประมาณ"].filter(Boolean).join(" · ") }))];
}

/** ตรงทั้งคำ → ขึ้นต้น → มีคำนี้ → พิมพ์ครบทุกคำ */
export function findCampus(q: string, list: CampusPlace[], max = 4): Place[] {
  const f = flat(q);
  if ([...f].length < 2) return [];
  const words = q.split(/\s+/).map(flat).filter(Boolean);
  const score = (p: CampusPlace) =>
    Math.max(
      ...[p.name, ...p.aliases].map((n) => {
        const x = flat(n);
        if (!x) return 0;
        if (x === f) return 4;
        if (x.startsWith(f)) return 3;
        if (x.includes(f)) return 2;
        return words.length > 1 && words.every((w) => x.includes(w)) ? 1 : 0;
      })
    );
  return list
    .map((p) => ({ p, s: score(p) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.p.name.localeCompare(b.p.name, "th"))
    .slice(0, max)
    .map(({ p }) => ({ name: p.name, detail: p.detail || "รอบ มจพ.", lat: p.lat, lng: p.lng }));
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
