/**
 * ค้นหาสถานที่ด้วยชื่อ (ปักจุดส่ง/ที่อยู่) — ข้อมูล OpenStreetMap ผ่าน Photon ของ komoot (ฟรี ไม่ต้องมี key)
 * เงื่อนไขของเขา: ใช้ในโปรเจกต์ได้ แต่ต้องพอประมาณ ใช้มากจะถูกหน่วง และไม่รับประกันว่าใช้ได้ตลอด
 * จึงถามผ่านเซิร์ฟเวอร์เราเสมอ: ส่งไปแค่คำค้น (ไม่มีบัญชี IP หรือตำแหน่งของผู้ใช้) จำคำตอบไว้ในหน่วยความจำ จำกัดครั้งต่อคน
 * ไม่บันทึกคำค้นลงฐานข้อมูลหรือ log เพราะสิ่งที่พิมพ์อาจบอกว่าอยู่ที่ไหน
 */
const PHOTON = "https://photon.komoot.io/api/";
/** กรุงเทพฯ–นนทบุรี–ปทุมธานี (ตะวันตก ใต้ ตะวันออก เหนือ) และเอนไปทาง มจพ. */
const BBOX = "100.30,13.60,100.80,14.10";
const NEAR = { lat: 13.8196, lng: 100.5145 };
/** ให้ความใกล้สำคัญกว่าความดัง (ค่าเดิมของเขา คำว่า "หอพัก" ได้ที่ประเวศก่อนหอแถว มจพ.) */
const LOCAL = { zoom: "16", location_bias_scale: "0.1" };

export type Place = { name: string; detail: string; lat: number; lng: number };

/** คำค้นที่เหมือนกันต้องได้ key เดียวกัน · null = สั้นไป */
export function cleanQuery(q: unknown): string | null {
  if (typeof q !== "string") return null;
  const s = q.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 80);
  return [...s].length < 2 ? null : s;
}

/** ชื่อเรียกมหาวิทยาลัยที่คนพิมพ์กัน (ข้อมูลแผนที่ไม่รู้จัก มจพ แล้วพาไป มจธ แทน) */
const UNI = /(?:มหาวิทยาลัย)?(?:เทคโนโลยี)?\s*(?:พระจอมเกล้า)?\s*พระนครเหนือ|มจพ\.?|kmutnb/gi;

/** คำที่ส่งไปค้น: มีแค่ชื่อมหาวิทยาลัย → ชื่อที่แผนที่รู้จัก · มีคำอื่นด้วย → ใช้คำนั้น เพราะผลเอนไปทาง มจพ. อยู่แล้ว */
export function askFor(q: string): string {
  // ตึกเรียนในแผนที่ชื่อ "อาคาร 81" แต่คนเรียก "ตึก 81"
  const named = q.replace(/ตึก\s*(?=\d)/g, "อาคาร ");
  const rest = named.replace(UNI, " ").replace(/\s+/g, " ").trim();
  if (rest === q) return q;
  return [...rest].length < 2 ? "มหาวิทยาลัยเทคโนโลยีพระจอมเกล้า" : rest;
}

/** คำตอบของ Photon (GeoJSON) → รายการสั้น ๆ ที่หน้าจอใช้ */
export function toPlaces(data: unknown): Place[] {
  const features = (data as { features?: unknown[] } | null)?.features;
  if (!Array.isArray(features)) return [];
  const out: Place[] = [];
  const seen = new Set<string>();
  for (const f of features as { geometry?: { coordinates?: unknown }; properties?: Record<string, unknown> }[]) {
    const [lng, lat] = Array.isArray(f?.geometry?.coordinates) ? (f.geometry.coordinates as unknown[]) : [];
    if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const p = f.properties ?? {};
    const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string).trim().slice(0, 80) : "");
    const road = [s("housenumber"), s("street")].filter(Boolean).join(" ");
    const name = s("name") || road;
    if (!name) continue;
    const parts = [road, s("locality"), s("district"), s("city"), s("state")].filter((x) => x && x !== name);
    const detail = [...new Set(parts)].slice(0, 3).join(" · ");
    // ที่เดียวกันมักมีหลายชิ้นใน OSM (ตึก + ประตู)
    const id = `${name}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ name, detail, lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 });
  }
  return out.slice(0, 6);
}

const KEEP_MS = 6 * 3600_000;
const memory = new Map<string, { until: number; places: Place[] }>();

export async function searchPlaces(q: string, get: typeof fetch = fetch): Promise<Place[]> {
  const key = q.toLowerCase();
  const hit = memory.get(key);
  if (hit && hit.until > Date.now()) return hit.places;
  const url = `${PHOTON}?${new URLSearchParams({ q: askFor(q), limit: "10", bbox: BBOX, lat: String(NEAR.lat), lon: String(NEAR.lng), ...LOCAL })}`;
  const res = await get(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`places ${res.status}`);
  const places = toPlaces(await res.json());
  if (memory.size > 500) memory.clear();
  memory.set(key, { until: Date.now() + KEEP_MS, places });
  return places;
}
