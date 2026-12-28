/**
 * ค้นหาสถานที่ (หอ ตึก ร้าน) · ฟังก์ชันล้วน รันบนเซิร์ฟเวอร์ที่เดียว ทุกแอปได้ผลเดียวกัน
 * เข้าใจคำก่อน: คำที่แปลว่าสิ่งเดียวกัน ไทยกับอังกฤษ เสียงเดียวกัน ลืมเปลี่ยนแป้น พิมพ์ผิดเล็กน้อย
 * แล้วเรียงด้วยคะแนนเดียว: ความตรงของคำ + หอหรือตึก + มีคนยืนยัน − ระยะจาก มจพ.
 */
import { fromEnglishKeys } from "./food-search.ts";

/** คำที่คนใช้แทนกัน → คำเดียว (ใช้กับทั้งชื่อสถานที่และคำค้น จึงเจอกันเสมอ) */
const SAME: [string, string][] = [
  ["(?:7|เซเว่น|เซเวน|seven)\\s*-?\\s*(?:11|eleven|อีเลฟเว่น|อิเลฟเว่น|อีเลฟเวน)|เซเว่น|เซเวน|7-?11", "เซเว่น"],
  ["มหาวิทยาลัยเทคโนโลยีพระจอมเกล้า(?:ฯ)?\\s*พระนครเหนือ|(?:ม\\.?\\s*)?พระจอมเกล้า(?:ฯ)?\\s*พระนครเหนือ|ม\\.\\s*พระนครเหนือ|kmutnb|มจพ\\.?", " มจพ "],
  ["หอพักนักศึกษา|หอพัก|dormitory|dorm\\b", " หอ "],
  ["อาคารเรียน|อาคาร|building|bldg\\.?|ตึกเรียน", " ตึก "],
  ["อ\\s?พาร์?[ทต]เ?\\s?ม[้็]?[นเ][้็]?[ทตน]?[์]?[ทต]?์?|อพาร์ทเมนท์|อพาร์ตเมนต์|apartments?|อพาร์ท|อพาท", " อพาท "],
  ["คอนโดมิเนียม|คอนโดมีเนียม|condominiums?|condo", " คอนโด "],
  ["แมนชั่น|แมนชัน|mansion", " แมนชัน "],
  ["เพลส|เพลซ|place\\b", " เพลส "],
  ["เรสซิเดน[ซสท]?[์]?|เรสซิเดนช์|residences?|resident", " เรสซิเดน "],
  ["หมู่บ้าน|\\bม\\.\\s*บ\\.|village", " หมู่บ้าน "],
  ["ซอย|ซ\\.|\\bsoi\\b", " ซอย "],
  ["ถนน|ถ\\.(?=\\s*[ก-ฮ])|\\broad\\b|\\brd\\.?", " ถนน "],
  ["โรงเรียน|รร\\.|\\bschool\\b", " โรงเรียน "],
  ["คาเฟ่\\s*อเมซอน|caf[eé]\\s*amazon|amazon|อเมซอน|อเมซ่อน", " อเมซอน "],
  ["บิ๊ก\\s?ซี|big\\s?c\\b", " บิ๊กซี "],
  ["โลตัสส?|lotus'?s?", " โลตัส "],
  ["เซ็นทรัล|เซนทรัล|central\\b", " เซนทรัล "],
  ["แมคโดนัลด์|แม็คโดนัลด์|แม็คโดนัล|mcdonald'?s?", " แมค "],
  ["เคเอฟซี|kfc", " เคเอฟซี "],
  ["ไปรษณีย์ไทย|ไปรษณีย์|ไปรษณี|post office", " ไปรษณีย์ "],
  ["ห้องสมุด|หอสมุด|library", " หอสมุด "],
  ["โรงอาหาร|canteen|cafeteria", " โรงอาหาร "],
  ["เดอะ|\\bthe\\b", " เดอะ "],
  ["ไลฟ์|\\blife\\b", " ไลฟ์ "],
  ["\\bu(?= )|ยู(?=\\s?(?:ไลฟ์|ดีไลท์))", " ยู "],
  // "หอสุนทรีย์" = หอ + สุนทรีย์ (ต้องอยู่ท้ายสุด ให้หอพักกับหอสมุดตรงก่อน)
  ["(?<![ก-๙])หอ(?=[ก-ฮเ-ไ])", " หอ "],
];
const ALL = new RegExp(SAME.map(([p]) => `(${p})`).join("|"), "gi");
/** หาว่าตรงกลุ่มไหนครั้งเดียว ไม่ไล่ทีละคำ (ชื่อมีหลายพัน) */
const unify = (s: string) =>
  s.replace(ALL, (...m) => {
    for (let i = 0; i < SAME.length; i++) if (m[i + 1] !== undefined) return SAME[i][1];
    return m[0];
  });
const THAI_DIGIT = "๐๑๒๓๔๕๖๗๘๙";
const LETTER: Record<string, string> = {
  ศ: "ส",
  ษ: "ส",
  ณ: "น",
  ญ: "ย",
  ฌ: "ช",
  ฎ: "ด",
  ฏ: "ต",
  ฐ: "ถ",
  ฒ: "ท",
  ฑ: "ท",
  ธ: "ท",
  ฬ: "ล",
  ฆ: "ค",
  ภ: "พ",
  ใ: "ไ",
  ฤ: "ร",
};
/** รูปเสียง ทั้งประโยคในรอบเดียว: ไม่สนวรรณยุกต์ การันต์ และตัวที่เสียงเดียวกัน · เลขไม่ยุบ (ตึก 44 ไม่ใช่ตึก 4) */
const say = (s: string) =>
  s
    .replace(/[ก-ฮ][ิุ]?์|[่้๊๋็]/g, "")
    .replace(/[ศษณญฌฎฏฐฒฑธฬฆภใฤ]/g, (c) => LETTER[c])
    .replace(/([^\d\s])\1+/g, "$1");

export type PlaceKey = { text: string; words: string[]; nums: string };
export function placeKey(raw: string): PlaceKey {
  const s = unify(
    raw
      .normalize("NFC")
      .replaceAll("ํา", "ำ")
      .replace(/[๐-๙]/g, (c) => String(THAI_DIGIT.indexOf(c)))
  );
  // "s.p." และ "พี.เค." เป็นคำเดียว · เลขแยกจากตัวหนังสือ
  const words = say(
    s
      .toLowerCase()
      .replace(/\./g, "")
      .replace(/\d+/g, " $& ")
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
  )
    .trim()
    .split(" ")
    .filter(Boolean);
  return { text: words.join(""), words, nums: words.filter((w) => /^\d/.test(w)).join(" ") };
}

/** คำบอกตำแหน่งที่ไม่ใช่ชื่อ "หน้าหอสวนพุด" "แถวตึก 81" */
const LEAD = /^\s*(?:ที่|แถว ?ๆ?|แถวๆ|ตรง|อยู่|หน้า|หลัง|ข้าง ?ๆ?|ใกล้ ?ๆ?|ใต้|ปาก)+\s*(?=\S{3})/;

/** จำนวนตัวที่ผิดน้อยสุดเมื่อวาง q ไว้ตรงไหนของ text ก็ได้ */
function misses(q: string, text: string): number {
  let prev = new Array(text.length + 1).fill(0);
  for (let i = 1; i <= q.length; i++) {
    const cur = [i];
    for (let j = 1; j <= text.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (q[i - 1] === text[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.min(...prev);
}
/** ต้องมีตัวติดกัน 2 ตัวเหมือนกันบ้าง ถึงจะคุ้มนับตัวผิด */
const alike = (q: string, text: string) => {
  let n = 0;
  for (let i = 0; i + 1 < q.length; i++) if (text.includes(q.slice(i, i + 2))) n++;
  return n >= Math.max(1, Math.floor((q.length - 1) / 3));
};

/** 0 = ไม่เกี่ยว · 100 = ตรงทั้งชื่อ */
export function placeScore(q: PlaceKey, key: PlaceKey, loose = false): number {
  const { text: t } = q;
  const { text: n } = key;
  if (!t || !n) return 0;
  if (n === t) return 100;
  const at = n.indexOf(t);
  // "ตึก 4" ไม่ใช่ "ตึก 44" (แต่ระหว่างพิมพ์ยังให้เห็น เป็นคะแนนต่ำ)
  const cut = at >= 0 && /\d$/.test(t) && /\d/.test(n[at + t.length] ?? "");
  if (at === 0) return cut ? 50 : 86;
  if (at > 0) {
    if (cut) return 45;
    let edge = 0;
    for (const w of key.words) {
      if (edge === at) return 78;
      edge += w.length;
    }
    return 66;
  }
  if (q.words.length > 1) {
    const got = q.words.filter((w) => (/^\d/.test(w) ? key.words.includes(w) : n.includes(w)));
    if (got.length === q.words.length) return 70;
    // ขาดคำเดียว เช่น พิมพ์ "หอ" นำหน้าที่ที่ชื่อเป็นแมนชั่น · คำที่ตรงต้องไม่ใช่แค่คำบอกประเภท
    const real = got.filter((w) => !KINDS.has(w) && !/^\d/.test(w) && w.length >= 3);
    if (real.length && got.length === q.words.length - 1 && (!q.nums || q.nums === key.nums || got.some((w) => /^\d/.test(w)))) return 52;
  }
  if (!loose || t.length < 4 || (q.nums && q.nums !== key.nums) || !alike(t, n)) return 0;
  const bad = misses(t, n);
  return bad <= (t.length >= 9 ? 2 : 1) ? 44 - bad * 6 : 0;
}
const KINDS = new Set(["หอ", "ตึก", "อพาท", "คอนโด", "แมนชัน", "เพลส", "เรสซิเดน", "หมู่บ้าน", "ซอย", "ถนน", "มจพ", "เดอะ"].map(say));

export type Candidate<T> = { item: T; keys: PlaceKey[]; /** กม. จาก มจพ. */ km: number; home?: boolean; sure?: boolean };
export type Ranked<T> = { item: T; score: number; text: number };

/** ใกล้ ๆ ต่างกันนิดเดียว · ไกลเกิน 3 กม. เสียคะแนนมาก เพราะร้านแถวนี้ไปส่งไม่ถึง */
const away = (km: number) => Math.min(km, 3) * 4 + Math.min(20, Math.max(0, km - 3) * 4);

export function rankPlaces<T>(raw: string, list: Candidate<T>[], max: number): Ranked<T>[] {
  const run = (text: string, loose: boolean, minus = 0) => {
    const q = placeKey(text);
    const out: Ranked<T>[] = [];
    for (const c of list) {
      let s = 0;
      for (const k of c.keys) s = Math.max(s, placeScore(q, k, loose));
      if (s) out.push({ item: c.item, text: s, score: s - minus + (c.home ? 9 : 0) + (c.sure ? 4 : 0) - away(c.km) });
    }
    return out;
  };
  const tries: { text: string; minus: number }[] = [{ text: raw, minus: 0 }];
  const bare = raw.replace(LEAD, "");
  if (bare !== raw) tries.push({ text: bare, minus: 2 });
  const th = /^[\x20-\x7e]+$/.test(raw) ? fromEnglishKeys(raw) : "";
  if (/[ก-ฮ]{1}/.test(th)) tries.push({ text: th, minus: 3 });
  let found: Ranked<T>[] = [];
  const good = () => found.some((r) => r.text >= 60);
  for (const loose of [false, true])
    for (const x of tries) {
      if (good()) break;
      const more = [...placeKey(x.text).text].length >= 2 ? run(x.text, loose, x.minus) : [];
      const best = new Map(found.map((r) => [r.item, r]));
      for (const r of more) if ((best.get(r.item)?.score ?? -99) < r.score) best.set(r.item, r);
      found = [...best.values()];
    }
  return found.sort((a, b) => b.score - a.score).slice(0, max);
}
