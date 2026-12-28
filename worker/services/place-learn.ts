/**
 * แผนที่ที่แม่นขึ้นเองจากการส่งจริง (เจ้าของสั่ง 28 ธ.ค. 2569)
 * ทุกคืน: ออเดอร์ส่งที่สำเร็จ → เก็บแค่ชื่อสถานที่กับหมุด (ไม่มีบัญชี เบอร์ เลขห้อง หรือเลขออเดอร์)
 * → ครบ 3 คนในจุดใกล้กัน = ระบบเพิ่มที่ใหม่หรือขยับหมุดเดิมให้เอง (เจ้าของสั่งให้ทำเอง ไม่รอแอดมิน) แอดมินแก้หรือเอาออกได้
 */
import type { Env } from "../types.ts";
import { blindIndex } from "../lib/vault.ts";
import { autoPlaces, campusPlaces, flat, meters, type CampusPlace } from "./campus-places.ts";
import { newId, now } from "./auth.ts";
import { maskBadWords } from "../../shared/clean-words.ts";
import { splitNote } from "../../shared/drop-note.ts";

export const PIN_KEEP_DAYS = 180;
/** ต้องมีกี่คนจึงเพิ่มหรือขยับ (ที่อยู่ส่วนตัวของคนคนเดียวไม่มีวันโผล่) */
export const PIN_PEOPLE = 3;
/** หมุดที่ห่างจุดกลางเกินนี้ (เมตร) ถือว่าคนละที่หรือปักพลาด */
const NEAR_M = 80;
/** หมุดเดิมคลาดเกินนี้จึงขยับ */
const MOVE_M = 25;
/** ห่างจากหมุดกลางไม่เกินนี้ = ลูกค้าใช้ตามที่ค้นเจอ ไม่ได้ขยับ */
const SAME_M = 3;
/** หมุดที่แอดมินยืนยันแล้ว ระบบขยับเองได้ไม่เกินนี้ */
const TRUSTED_M = 200;
const SINCE_KEY = "place_pins_since";

type Pin = { lat: number; lng: number };
const KIND = "หอพัก|หอ|ตึก|อาคาร|คอนโด|แมนชั่น|อพาร์[ทต]\\S*|อพาทเม้น\\S*|หมู่บ้าน";
/** คำที่บอกว่าจบชื่อสถานที่แล้ว ต่อจากนี้เป็นเลขห้อง ชื่อคน หรือวิธีส่ง */
const STOP = /ห้อง|ชั้น|เบอร์|โทร|ชื่อ|คุณ|พี่|น้อง|ฝาก|วาง|แขวน|หน้า|หลัง|ตรง|ข้าง|ใต้|ล่าง|ประตู|ลิฟ|รปภ|ยาม|ป้อม|ซอย|ถนน|ไม่|ส่ง|รบกวน|ครับ|ค่ะ|คะ|[·,;:/()|\n]/;

/** ชื่อสถานที่จากโน้ตส่ง · ไม่แน่ใจ = null (ไม่เก็บ) */
export function placeName(note: string): string | null {
  const m = note.normalize("NFC").match(new RegExp(`(?:${KIND})[^\\n]*`));
  if (!m) return null;
  const kind = m[0].match(new RegExp(`^(?:${KIND})`))![0];
  const rest = m[0].slice(kind.length).split(STOP)[0];
  // เลข 3 หลักขึ้นไปคือเลขห้องหรือเบอร์ · เลขตึกมีไม่เกิน 2 หลัก
  const words = rest.trim().split(/\s+/).filter(Boolean);
  const keep: string[] = [];
  for (const w of words.slice(0, 3)) {
    if (/\d{3}|[@#]/.test(w)) break;
    keep.push(w);
  }
  const name = `${kind}${/^\s/.test(rest) ? " " : ""}${keep.join(" ")}`.trim();
  if (maskBadWords(name) !== name) return null;
  return keep.length && [...flat(name)].length >= 4 && name.length <= 40 ? name : null;
}

const VAGUE = /^(บ้าน|หอ|หอพัก|ตึก|อาคาร|คอนโด|ห้อง|ที่ทำงาน|ออฟฟิศ|ที่พัก|office|home|house|test|ทดสอบ)$/i;
const PRIVATE = /^บ้าน(เลขที่|คุณ|พี่|น้อง|แม่|พ่อ|ยาย|ตา|ป้า|ลุง|นาย|นาง|เพื่อน)|^\d/;
/** ช่อง "ชื่อหอ" ของแอปรุ่นใหม่: ทั้งช่องคือชื่อ ไม่ต้องขึ้นต้นด้วยหอหรือตึก */
export function typedPlace(note: string): string | null {
  const name = splitNote(note)
    .place.normalize("NFC")
    .split(/ห้อง|ชั้น|เบอร์|โทร|คุณ|ฝาก/)[0]
    .replace(/\s+/g, " ")
    .trim();
  const n = [...flat(name)].length;
  if (n < 4 || name.length > 40 || /\d{3}|[@#]/.test(name) || VAGUE.test(name) || PRIVATE.test(name) || maskBadWords(name) !== name) return null;
  return name;
}

/** โน้ตนี้พูดถึงสถานที่ที่เรามีอยู่แล้วไหม (ชื่อยาวชนะ · ชื่อเดียวกันหลายที่ = ที่ใกล้หมุดสุด) */
export const knownPlace = (note: string, list: CampusPlace[], pin?: Pin) => matcher(list)(note, pin);
/** เตรียมชื่อทั้งหมดครั้งเดียว ใช้กับทุกออเดอร์ */
function matcher(list: CampusPlace[]) {
  const names = list.flatMap((p) => [p.name, ...p.aliases].map((n) => ({ p, x: flat(n.replace(/\s*มจพ\.?$/, "")) }))).filter((n) => [...n.x].length >= 4);
  return (note: string, pin?: Pin): CampusPlace | null => {
    const f = flat(note);
    let best: { p: CampusPlace; n: number } | null = null;
    for (const { p, x } of names) {
      const at = f.indexOf(x);
      // "ตึก 4" ต้องไม่ตรงกับ "ตึก 44"
      if (at < 0 || (/\d$/.test(x) && /\d/.test(f[at + x.length] ?? ""))) continue;
      if (!best || x.length > best.n || (x.length === best.n && pin && meters(p, pin) < meters(best.p, pin))) best = { p, n: x.length };
    }
    return best?.p ?? null;
  };
}

const mid = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const i = s.length >> 1;
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};
/** รวมหมุดที่อยู่ใกล้กันเป็นจุดเดียว (ค่ากลาง) · ชื่อเดียวกันแต่คนละที่ได้หลายจุด · หมุดหลุดไม่ถูกนับ */
export function spots(pins: Pin[]): (Pin & { people: number })[] {
  const out: (Pin & { people: number })[] = [];
  let left = [...pins];
  while (left.length >= PIN_PEOPLE) {
    const near = left.map((c) => left.filter((p) => meters(c, p) <= NEAR_M)).sort((a, b) => b.length - a.length)[0];
    if (near.length < PIN_PEOPLE) break;
    out.push({ lat: mid(near.map((p) => p.lat)), lng: mid(near.map((p) => p.lng)), people: near.length });
    left = left.filter((p) => !near.includes(p));
  }
  return out;
}

const person = (env: Env, key: string, userId: string) => blindIndex(env, `pin|${key}|${userId}`);

export async function learnPlaces(env: Env, t = now()) {
  // ไม่มีกุญแจ = แปลงบัญชีเป็นรหัสไม่ได้ จึงไม่เก็บเลย
  if (!env.DATA_KEY && !env.DATA_KEY_2) return { skipped: "no key" };
  const db = env.DB;
  // นับเฉพาะออเดอร์หลังวันที่เริ่มใช้ (หลังแจ้งในหน้าความเป็นส่วนตัวแล้ว)
  await db.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING").bind(SINCE_KEY, String(t)).run();
  const since = Number((await db.prepare("SELECT value FROM platform_settings WHERE key = ?").bind(SINCE_KEY).first<{ value: string }>())?.value ?? t);
  const { results: orders } = await db
    .prepare(
      `SELECT o.customer_id AS u, o.delivery_note AS note, o.place_by AS by, o.delivery_lat AS lat, o.delivery_lng AS lng
       FROM orders o JOIN shops s ON s.id = o.shop_id JOIN users c ON c.id = o.customer_id
       WHERE o.method = 'delivery' AND o.status = 'completed' AND o.updated_at >= ? AND o.created_at >= ?
         AND o.delivery_lat IS NOT NULL AND o.delivery_lng IS NOT NULL AND o.delivery_note IS NOT NULL
         AND COALESCE(o.place_by, '') != 'near'
         AND s.demo_only = 0 AND c.is_demo = 0 AND c.deleted_at IS NULL
       ORDER BY o.updated_at LIMIT 1000`
    )
    .bind(t - 2 * 86400, since)
    .all<{ u: string; note: string; by: string | null; lat: number; lng: number }>();
  const [ours, auto] = await Promise.all([campusPlaces(env), autoPlaces(env)]);
  // ร้านค้าไม่ใช่จุดที่คนอยู่ โน้ต "หน้าร้าน..." จึงไม่ใช้ขยับหมุดร้าน
  const list = [...ours, ...auto.filter((p) => p.kind !== "spot")];
  const find = matcher(list);
  const pins = new Map<string, unknown[]>();
  for (const o of orders) {
    const known = find(o.note, o);
    const name = known?.name ?? (o.by ? typedPlace(o.note) : placeName(o.note));
    if (!name) continue;
    const key = known ? `p:${known.id}` : `n:${flat(name)}`;
    const who = await person(env, key, o.u);
    pins.set(`${key}|${who}`, [key, who, name, Math.round(o.lat * 1e6) / 1e6, Math.round(o.lng * 1e6) / 1e6, t]);
  }
  await db.batch([
    db.prepare("DELETE FROM place_pins WHERE created_at < ?").bind(t - PIN_KEEP_DAYS * 86400),
    db
      .prepare(
        `INSERT INTO place_pins (name_key, person, name, lat, lng, created_at)
         SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), json_extract(value, '$[3]'), json_extract(value, '$[4]'), json_extract(value, '$[5]')
         FROM json_each(?) WHERE true
         ON CONFLICT(name_key, person) DO UPDATE SET lat = excluded.lat, lng = excluded.lng, created_at = excluded.created_at`
      )
      .bind(JSON.stringify([...pins.values()])),
  ]);
  return { pins: pins.size, changed: await apply(env, ours, auto, t) };
}

/** หมุดที่ครบคนแล้ว → เพิ่มที่ใหม่ หรือขยับหมุดเดิม */
async function apply(env: Env, ours: CampusPlace[], auto: CampusPlace[], t: number) {
  const db = env.DB;
  const [{ results: rows }, { results: made }] = await Promise.all([
    db
      .prepare("SELECT name_key, name, lat, lng FROM place_pins WHERE name_key IN (SELECT name_key FROM place_pins GROUP BY name_key HAVING COUNT(*) >= ?)")
      .bind(PIN_PEOPLE)
      .all<Pin & { name_key: string; name: string }>(),
    db.prepare("SELECT id, name, lat, lng, people, state FROM place_candidates").all<Pin & { id: string; name: string; people: number; state: string }>(),
  ]);
  const groups = new Map<string, typeof rows>();
  for (const r of rows) groups.set(r.name_key, [...(groups.get(r.name_key) ?? []), r]);
  const round = (n: number) => Math.round(n * 1e6) / 1e6;
  const todo: D1PreparedStatement[] = [];
  for (const [key, pins] of groups) {
    if (key.startsWith("p:")) {
      const id = key.slice(2);
      const trusted = ours.find((p) => p.id === id);
      const place = trusted ?? auto.find((p) => p.id === id);
      if (!place) continue;
      // คนที่ไม่ได้ขยับอาจแค่ไม่ได้ดู จึงนับน้ำหนัก 1 ใน 3 ของคนที่ขยับ
      const stay = pins.filter((p) => meters(place, p) <= SAME_M).length;
      const [s] = spots(pins.filter((p) => meters(place, p) > SAME_M));
      const off = s ? meters(place, s) : 0;
      if (s && off >= MOVE_M && s.people >= stay / 3 && (!trusted || off <= TRUSTED_M))
        todo.push(
          trusted
            ? db.prepare("UPDATE places SET lat = ?, lng = ? WHERE id = ?").bind(round(s.lat), round(s.lng), id)
            : db.prepare("UPDATE place_candidates SET lat = ?, lng = ?, people = ? WHERE id = ?").bind(round(s.lat), round(s.lng), s.people, id)
        );
      else if (!trusted && (!s || off < MOVE_M)) {
        // หมุดเดิมถูกแล้ว: เลิกบอกว่าโดยประมาณเมื่อมีคนยืนยันครบ
        const agree = stay + (s?.people ?? 0);
        const now = made.find((m) => m.id === id)?.people ?? 0;
        if (!now && agree >= PIN_PEOPLE) todo.push(db.prepare("UPDATE place_candidates SET people = ? WHERE id = ?").bind(agree, id));
      }
      continue;
    }
    let added = false;
    for (const s of spots(pins)) {
      // เคยเพิ่มแล้ว หรือแอดมินเอาออกแล้ว = ไม่เพิ่มซ้ำ
      if (made.some((c) => flat(c.name) === flat(pins[0].name) && meters(c, s) <= NEAR_M * 2)) continue;
      todo.push(
        db
          .prepare("INSERT INTO place_candidates (id, name, lat, lng, source, people, created_at) VALUES (?, ?, ?, ?, 'customers', ?, ?)")
          .bind(newId(), pins[0].name, round(s.lat), round(s.lng), s.people, t)
      );
      added = true;
    }
    // เป็นที่ของเราแล้ว ต่อไปนับหมุดกับที่นั้นแทน ไม่เก็บซ้ำสองชุด
    if (added) todo.push(db.prepare("DELETE FROM place_pins WHERE name_key = ?").bind(key));
  }
  if (todo.length) await db.batch(todo.slice(0, 50));
  return Math.min(todo.length, 50);
}

/** ลบบัญชี: ลบหมุดของคนนี้ด้วย (คำนวณรหัสของเขาในแต่ละสถานที่แล้วลบ) */
export async function forgetPins(env: Env, userId: string) {
  const { results } = await env.DB.prepare("SELECT DISTINCT name_key AS k FROM place_pins").all<{ k: string }>();
  if (!results.length) return;
  const mine = await Promise.all(results.map((r) => person(env, r.k, userId)));
  await env.DB.prepare("DELETE FROM place_pins WHERE person IN (SELECT value FROM json_each(?))").bind(JSON.stringify(mine)).run();
}
