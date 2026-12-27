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

/** ชื่อคนหรือชื่อร้านตรงกับที่พิมพ์แค่ไหน (0 = ไม่ใช่): รวมเสียงใกล้กัน พิมพ์ผิดหนึ่งตัว และลืมเปลี่ยนแป้นเป็นไทย */
export function nameScore(raw: string, name: string): number {
  const of = (text: string) => textScore({ text: clean(text), dish: null, group: null, fixed: false }, name);
  const s = of(raw);
  if (s || !/^[\x20-\x7e]+$/.test(raw)) return s;
  const th = fromEnglishKeys(raw);
  return /[ก-ฮ]/.test(th) ? Math.max(0, of(th) - 5) : 0;
}

const pull = (x: { rating?: number | null; orders?: number; km?: number | null }) =>
  Math.min(6, Math.log2(1 + (x.orders ?? 0))) + (x.rating ?? 0) * 0.8 - Math.min(5, x.km ?? 0);

/** ร้านหนึ่งในผลค้นหา · items = เมนูที่ตรงคำค้น เรียงแล้ว (ว่าง = ตรงที่ชื่อร้านอย่างเดียว) */
export type ShopHit = { id: string; score: number; named: boolean; items: string[] };
export type Suggestion = { text: string; kind: "dish" | "group" | "shop"; shop_id?: string; shops: number };
export type Found = { query: Query; shops: ShopHit[]; items: string[]; similar: string[] };

/**
 * ผลเป็น "ร้าน" เหมือนแอปสั่งอาหารทั่วไป: ร้านที่สั่งได้ก่อน → ความตรงของเมนูหรือชื่อร้าน → จำนวนเมนูที่ตรง → ยอดสั่ง ดาว ระยะ
 * เมนูในร้านเรียงแบบเดียวกัน หน้าจอโชว์ 3 อย่างแรก
 */
export function searchFood(raw: string, shops: ShopDoc[], menus: MenuDoc[]): Found {
  const query = readQuery(raw);
  if (!squash(query.text)) return { query, shops: [], items: [], similar: [] };
  const plain = { ...query, dish: null, group: null };
  const hits = menus
    .map((m) => ({ m, s: textScore(query, m.name, m.description) }))
    .filter((h) => h.s > 0)
    .sort((a, b) => Number(b.m.ready) - Number(a.m.ready) || b.s - a.s || (b.m.orders ?? 0) - (a.m.orders ?? 0));
  const by = new Map<string, typeof hits>();
  for (const h of hits) {
    const l = by.get(h.m.shop_id);
    if (l) l.push(h);
    else by.set(h.m.shop_id, [h]);
  }
  const found = shops
    .map((shop) => {
      const mine = by.get(shop.id) ?? [];
      const name = textScore(plain, shop.name);
      const group = query.group && shop.groups[0] === query.group ? 45 : 0;
      return { shop, mine, named: name >= 55, score: Math.max(name, group, ...mine.map((h) => h.s)) };
    })
    .filter((r) => r.score > 0)
    .sort(
      (a, b) =>
        // ร้านเปิดแต่เมนูที่ค้นหมด มาหลังร้านที่สั่งได้
        Number(can(b)) - Number(can(a)) ||
        Number(b.shop.ready) - Number(a.shop.ready) ||
        b.score - a.score ||
        b.mine.length - a.mine.length ||
        pull(b.shop) - pull(a.shop)
    );
  const order = new Map(found.map((r, i) => [r.shop.id, i]));
  const group = query.group ?? query.dish?.group ?? null;
  const similar = found.length
    ? []
    : shops
        .filter((s) => s.ready)
        .sort((a, b) => Number(!!group && b.groups.includes(group)) - Number(!!group && a.groups.includes(group)) || pull(b) - pull(a))
        .slice(0, 5)
        .map((s) => s.id);
  return {
    query,
    shops: found.map((r) => ({ id: r.shop.id, score: r.score, named: r.named, items: r.mine.map((h) => h.m.id) })),
    items: hits
      .sort((a, b) => Number(b.m.ready) - Number(a.m.ready) || b.s - a.s || (order.get(a.m.shop_id) ?? 0) - (order.get(b.m.shop_id) ?? 0))
      .map((h) => h.m.id),
    similar,
  };
}
const can = (r: { shop: ShopDoc; mine: { m: MenuDoc }[] }) => r.shop.ready && (!r.mine.length || r.mine[0].m.ready);

const plainOf = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, "");

/** คำแนะนำระหว่างพิมพ์: เฉพาะเมนูกลางและหมวดที่มีร้านขายจริง กับชื่อร้าน · พิมพ์ผิดก็แนะนำคำที่ถูก */
export function suggestFood(raw: string, shops: ShopDoc[], menus: MenuDoc[], max = 8): Suggestion[] {
  const query = readQuery(raw);
  const t = squash(query.text);
  const typed = plainOf(raw);
  const k = sound(query.text);
  const sells = new Map<string, Set<string>>();
  const groups = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, key: string, id: string) => (m.get(key) ?? m.set(key, new Set()).get(key)!).add(id);
  for (const m of menus) {
    const d = keyOf(m.name).dish;
    if (d) {
      add(sells, d.name, m.shop_id);
      add(groups, d.group, m.shop_id);
    }
  }
  // ยังไม่พิมพ์อะไร = หมวดที่มีร้านขาย ร้านเยอะมาก่อน
  if (!t)
    return [...groups]
      .map(([text, s]) => ({ text, kind: "group" as const, shops: s.size }))
      .sort((a, b) => b.shops - a.shops)
      .slice(0, max);
  /** 3 = คำที่หมายถึง · 2 = ขึ้นต้น · 1 = มีอยู่ข้างใน */
  const near = (words: string[]) => {
    let best = 0;
    for (const w of words) {
      const f = squash(w);
      if (f === t) return 3;
      // เทียบคำที่ยังไม่แก้ตัวสะกดด้วย: พิมพ์ถึง "กระเ" ต้องเจอกะเพราแล้ว
      if (f.startsWith(t) || (typed.length >= 2 && plainOf(w).startsWith(typed)) || (k.length >= 2 && sound(w).startsWith(k))) best = 2;
      else if (!best && t.length >= 2 && f.includes(t)) best = 1;
    }
    return best;
  };
  const out: (Suggestion & { rank: number })[] = [];
  for (const d of DISH_LIST) {
    const n = sells.get(d.name)?.size ?? 0;
    const r = query.dish?.name === d.name ? 3 : near(d.words);
    if (n && r) out.push({ text: d.name, kind: "dish", shops: n, rank: r + 0.3 });
  }
  for (const g of FOOD_GROUPS) {
    const n = groups.get(g)?.size ?? 0;
    const r = query.group === g ? 3 : near([g, ...(GROUP_WORDS[g] ?? [])]) || (query.dish?.group === g ? 0.5 : 0);
    if (n && r && !out.some((x) => x.text === g)) out.push({ text: g, kind: "group", shops: n, rank: r + 0.2 });
  }
  for (const s of shops) {
    const r = near([s.name]);
    if (r) out.push({ text: s.name.replace(/\s*\[[^\]]*\]/g, ""), kind: "shop", shop_id: s.id, shops: 1, rank: r });
  }
  return out
    .sort((a, b) => b.rank - a.rank || b.shops - a.shops)
    .slice(0, max)
    .map(({ rank: _r, ...x }) => x);
}
