/**
 * ค้นหาร้านและเมนู · ใช้ฟังก์ชันล้วน รันบนเซิร์ฟเวอร์ที่เดียว ทุกแอปได้ผลเดียวกัน
 * ลำดับ: ตรงตัว > ขึ้นต้น > มีคำนั้น > มีครบทุกคำ > เมนูกลางเดียวกัน > หมวดเดียวกัน > พิมพ์ผิด 1 ตัว
 * แล้วค่อยเรียงด้วย พร้อมสั่งตอนนี้ > ความตรงของคำ > ยอดสั่ง ดาว ระยะ (ร้านซื้อโฆษณาไม่ได้อันดับดีขึ้นในผลค้นหา)
 */
import { DISH_LIST, FOOD_GROUPS, GROUP_WORDS, dishOf, type Dish, type FoodGroup } from "./dishes.ts";

/** แป้นอังกฤษที่ลืมเปลี่ยนภาษา → ไทย (เกษมณี) */
const EN = "1234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./!@#$%^&*()_+QWERTYUIOP{}|ASDFGHJKL:\"ZXCVBNM<>?";
const TH = 'ๅ/_ภถุึคตจขชๆไำพะัีรนยบลฃฟหกดเ้่าสวงผปแอิืทมใฝ+๑๒๓๔ู฿๕๖๗๘๙๐"ฎฑธํ๊ณฯญฐ,ฅฤฆฏโฌ็๋ษศซ.()ฉฮฺ์?ฒฬฦ';
export const fromEnglishKeys = (s: string) => [...s].map((c) => (EN.includes(c) ? [...TH][EN.indexOf(c)] : c)).join("");

const clean = (s: string) =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, "")
    .replaceAll("ํา", "ำ")
    .replaceAll("กระเพรา", "กะเพรา")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
const squash = (s: string) => clean(s).replaceAll(" ", "");
/** รูปเสียง: ไม่สนวรรณยุกต์ การันต์ ไม้ไต่คู้ และตัวอักษรที่เสียงเดียวกัน ("ก๊วยเตี๋ยว" = "ก๋วยเตี๋ยว") */
const SAME: Record<string, string> = { ศ: "ส", ษ: "ส", ณ: "น", ญ: "ย", ฎ: "ด", ฏ: "ต", ฐ: "ถ", ฬ: "ล", ฆ: "ค", ภ: "พ", ใ: "ไ", ฤ: "ร" };
export const sound = (s: string) =>
  [...squash(s).replace(/.์/g, "").replace(/[่้๊๋็]/g, "")]
    .map((c) => SAME[c] ?? c)
    .join("")
    .replace(/(.)\1+/g, "$1");

/** คำค้นอยู่ใน text แบบผิดได้ไม่เกิน max ตัว (เพิ่ม ตก หรือสลับเป็นตัวอื่น) */
function near(q: string, text: string, max: number): boolean {
  let prev = new Array(text.length + 1).fill(0); // เริ่มตรงไหนของ text ก็ได้
  for (let i = 1; i <= q.length; i++) {
    const cur = [i];
    for (let j = 1; j <= text.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (q[i - 1] === text[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.min(...prev) <= max;
}

export type MenuDoc = { id: string; shop_id: string; name: string; description?: string; ready: boolean; orders?: number };
export type ShopDoc = { id: string; name: string; groups: FoodGroup[]; ready: boolean; rating?: number | null; orders?: number; km?: number | null };
export type Query = { text: string; dish: Dish | null; group: FoodGroup | null; fixed: boolean };

const WORDS = DISH_LIST.flatMap((d) => d.words.map((w) => ({ w: squash(w), s: sound(w), d }))).sort((a, b) => b.w.length - a.w.length);

/** เข้าใจคำค้น: หมวด เมนูกลาง คำอังกฤษ ลืมเปลี่ยนแป้น พิมพ์ผิด */
export function readQuery(raw: string): Query {
  let text = clean(raw);
  let fixed = false;
  const find = (t: string) => {
    const q = squash(t);
    const k = sound(t);
    return WORDS.find((x) => x.w === q) ?? WORDS.find((x) => x.s === k) ?? WORDS.find((x) => x.w.length >= 3 && q.includes(x.w)) ?? null;
  };
  let hit = text ? find(text) : null;
  if (!hit && /^[\x20-\x7e]+$/.test(raw)) {
    const th = clean(fromEnglishKeys(raw));
    if (/[ก-ฮ]/.test(th) && (find(th) || !/[aeiou]/i.test(raw) || /[;'[\],.]/.test(raw))) {
      text = th;
      fixed = true;
      hit = find(th);
    }
  }
  // สะกดเสียงเดียวกับเมนูกลาง ("ไก่ยาง" "ก๊วยเตี๋ยว") = ใช้คำที่ถูกค้นแทน
  if (hit && squash(text) !== hit.w && sound(text) === hit.s) {
    text = hit.w;
    fixed = true;
  }
  const q = squash(text);
  const group = FOOD_GROUPS.find((g) => squash(g) === q || g.split(" ").includes(q) || GROUP_WORDS[g]?.includes(q)) ?? null;
  if (!hit && !group && q.length >= 4) {
    const k = sound(text);
    const guess = WORDS.filter((x) => x.s.length >= 4 && Math.abs(x.s.length - k.length) <= 1).find((x) => near(k, x.s, 1) && near(x.s, k, 1));
    if (guess) return { text: guess.w, dish: guess.d, group, fixed: true };
  }
  return { text, dish: hit?.d ?? null, group, fixed };
}

/** ชื่อเมนูที่แปลงไว้แล้ว: Workers แผนฟรีให้คำขอละ 10 ms จึงไม่แปลงซ้ำทุกครั้งที่ค้น */
const KEYS = new Map<string, { flat: string; sound: string; dish: Dish | null }>();
function keyOf(name: string) {
  let k = KEYS.get(name);
  if (!k) {
    if (KEYS.size > 20000) KEYS.clear();
    KEYS.set(name, (k = { flat: squash(name), sound: sound(name), dish: dishOf(name) }));
  }
  return k;
}

/** 0 = ไม่เกี่ยว */
export function textScore(q: Query, name: string, description = ""): number {
  const key = keyOf(name);
  const n = key.flat;
  const t = squash(q.text);
  if (!t) return 0;
  if (n === t) return 100;
  if (n.startsWith(t)) return 80;
  if (n.includes(t)) return 70;
  const words = q.text.split(" ");
  if (words.length > 1 && words.every((w) => n.includes(w))) return 60;
  const k = sound(q.text);
  if (k.length >= 2 && key.sound.includes(k)) return 55;
  const d = q.dish || q.group ? key.dish : null;
  if (q.dish && d?.name === q.dish.name) return 50;
  if (q.group && d?.group === q.group) return 40;
  if (t.length >= 3 && squash(description).includes(t)) return 25;
  if (!q.dish && !q.group && k.length >= 5 && near(k, key.sound, 1)) return 20;
  return 0;
}

const pull = (x: { rating?: number | null; orders?: number; km?: number | null }) =>
  Math.min(6, Math.log2(1 + (x.orders ?? 0))) + (x.rating ?? 0) * 0.8 - Math.min(5, x.km ?? 0);

export type Found = { query: Query; shops: string[]; items: string[]; similar: string[] };
export function searchFood(raw: string, shops: ShopDoc[], menus: MenuDoc[]): Found {
  const query = readQuery(raw);
  const shopOf = new Map(shops.map((s) => [s.id, s]));
  const rank = <T extends { ready: boolean }>(list: T[], score: (x: T) => number, extra: (x: T) => number) =>
    list
      .map((x) => ({ x, s: score(x) }))
      .filter((r) => r.s > 0)
      .sort((a, b) => Number(b.x.ready) - Number(a.x.ready) || b.s - a.s || extra(b.x) - extra(a.x))
      .map((r) => r.x);
  const items = rank(
    menus,
    (m) => textScore(query, m.name, m.description),
    (m) => pull(shopOf.get(m.shop_id) ?? {}) + Math.min(6, Math.log2(1 + (m.orders ?? 0)))
  );
  const group = query.group ?? (query.dish && items.length === 0 ? query.dish.group : null);
  const sells = new Set(items.map((m) => m.shop_id));
  const named = rank(
    shops,
    (s) => Math.max(textScore({ ...query, dish: null, group: null }, s.name), query.group && s.groups.includes(query.group) ? 45 : 0),
    pull
  );
  // ไม่มีเมนูนี้เลย: บอกตรง ๆ แล้วเสนอร้านหมวดเดียวกันที่เปิดอยู่
  const similar = named.length || items.length ? [] : rank(shops, (s) => (group ? (s.groups.includes(group) ? 1 : 0) : 1), pull).filter((s) => s.ready);
  return {
    query,
    shops: named.map((s) => s.id),
    items: items.map((m) => m.id),
    similar: similar
      .filter((s) => !sells.has(s.id))
      .slice(0, 5)
      .map((s) => s.id),
  };
}
