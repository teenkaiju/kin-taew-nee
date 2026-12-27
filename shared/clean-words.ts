import { CJK, WORDS } from "./bad-words/foreign.ts";
import { THAI, THAI_OK } from "./bad-words/thai.ts";

/**
 * กรองคำหยาบทุกภาษาในแชทและรีวิว (App Store 1.2 · Google Play UGC): แทนด้วย *** ก่อนเก็บ ข้อความที่เหลืออยู่ครบ
 * รายการคำอยู่ที่ shared/bad-words/ · จับแบบพิมพ์เลี่ยงด้วย: เว้นวรรค จุด ตัวซ้ำ v แทน ว · f u c k · sh1t · f*ck
 * ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น อย่า import ในเว็บ (รายการคำใหญ่)
 */
type Range = [from: number, to: number];
const esc = (s: string) => s.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

// ---------- ไทย ----------
const TH = "\\u0e01-\\u0e4e";
/** สระและวรรณยุกต์ที่เกาะตัวหน้า: ตามหลังคำที่เจอ = ตัวท้ายเป็นของพยางค์ถัดไป ไม่ใช่คำหยาบ (วัสดุ หมอยืน) */
const TAIL = "(?![\\u0e30-\\u0e3a\\u0e47-\\u0e4e])";
/** เห่า เหี่ยว ไม่ใช่ ห่า หี */
const head = (w: string) => (/^ห[ี่]/.test(w) ? "(?<!เ)" : "");
const byLength = (a: string, b: string) => b.length - a.length;
const words = [...THAI].sort(byLength);
const THAI_RE = new RegExp(words.map((w) => `${head(w)}${w[0]}${[...w.slice(1)].map((c) => `${c}+`).join("")}${TAIL}`).join("|"), "g");
const SPACED_RE = new RegExp(`(?<![${TH}])(?:${words.map((w) => [...w].join(" *")).join("|")})(?![${TH}])`, "g");
const OK_RE = THAI_OK.map((w) => new RegExp(`(?:${w})${TAIL}`, "g"));

/** ข้อความที่จัดรูปแล้ว พร้อมตำแหน่งในข้อความเดิมของแต่ละตัว */
function plainThai(text: string): { s: string; at: number[] } {
  const out: string[] = [];
  const at: number[] = [];
  const isTh = (c: string | undefined) => !!c && c >= "\u0e01" && c <= "\u0e4e";
  for (let i = 0; i < text.length; i++) {
    let c = text[i];
    const prev = out[out.length - 1];
    if (/[\u200b-\u200f\u2060\ufeff\u00ad]/.test(c)) continue;
    if (/[.\-_*~|·•]/.test(c) && isTh(prev)) {
      // เครื่องหมายคั่นกลางคำ: ค.ว.ย
      let j = i;
      while (/[.\-_*~|·•]/.test(text[j] ?? "")) j++;
      if (isTh(text[j])) {
        i = j - 1;
        continue;
      }
    }
    if (/\s/.test(c)) c = " ";
    else if (c === "ๅ") c = "า";
    else if (c === "ฅ") c = "ค";
    else if (/[vV]/.test(c) && isTh(prev) && isTh(text[i + 1])) c = "ว";
    if (c === "เ" && prev === "เ") {
      out[out.length - 1] = "แ";
      continue;
    }
    // ํ + า = ำ
    if (c === "า" && prev === "ํ") {
      out[out.length - 1] = "ำ";
      continue;
    }
    // พิมพ์วรรณยุกต์ก่อนสระ
    if (/[ัิ-ู]/.test(c) && /[่-๋]/.test(prev ?? "")) {
      out.splice(-1, 0, c);
      at.push(i);
      continue;
    }
    if (c === " " && prev === " ") continue;
    out.push(c);
    at.push(i);
  }
  return { s: out.join(""), at };
}

function thaiHits(text: string): Range[] {
  if (!/[\u0e01-\u0e4e]/.test(text)) return [];
  const { s, at } = plainThai(text);
  const ok = OK_RE.flatMap((re) => [...s.matchAll(re)].map((m): Range => [m.index, m.index + m[0].length]));
  const hits: Range[] = [];
  const add = (from: number, to: number) => {
    if (!ok.some(([a, b]) => a <= from && b >= to)) hits.push([at[from], at[to - 1] + 1]);
  };
  for (const m of s.matchAll(THAI_RE)) add(m.index, m.index + m[0].length);
  for (const m of s.matchAll(SPACED_RE)) {
    // ต้องมีตัวที่ถูกแยกเดี่ยว ๆ (ค วย · ค ว ย) · "ดอก ทอง" เป็นคนละคำ
    if (m[0].includes(" ") && m[0].split(" ").some((p) => p.length === 1)) add(m.index, m.index + m[0].length);
  }
  return hits;
}

// ---------- ภาษาอื่น ----------
const DICT = new Set(WORDS);
for (const w of ["asshole", "assholes", "faggot", "nigga", "motherfucker", "motherfuckers", "slut", "sluts", "dyke bitch", "wanker", "twat", "pussy", "bitchs"])
  DICT.add(w);
const LONGEST = Math.max(...[...DICT].map((w) => w.split(" ").length));
const STEM = /^(?:mother|mutha|mudda)?f+u+c+k+\p{L}*$|^bull+shit\p{L}*$/u;
const CJK_RE = new RegExp([...CJK].sort(byLength).map(esc).join("|"), "gu");
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };
/** f*ck sh*t: ดอกจันแทนได้หนึ่งตัว เทียบเฉพาะคำหลัก */
const STARRED = ["fuck", "fucker", "fucking", "fucked", "shit", "bitch", "cunt", "dick", "pussy", "nigger", "nigga", "bullshit", "asshole"];

function isBad(token: string): boolean {
  if (DICT.has(token) || STEM.test(token)) return true;
  if (token.includes("*")) {
    if (!/[a-z]/.test(token)) return false;
    const re = new RegExp(`^${token.split(/\*+/).map(esc).join(".{1,2}")}$`);
    return token.replace(/\*/g, "").length >= 2 && STARRED.some((w) => re.test(w));
  }
  let t = token;
  // เลขปนตัวอักษรเท่านั้น ตัวเลขล้วนไม่ใช่คำ
  if (/[0-9@$!]/.test(t) && /\p{L}/u.test(t)) t = t.replace(/[0-9@$!]/g, (c) => LEET[c] ?? c);
  if (t !== token && (DICT.has(t) || STEM.test(t))) return true;
  // shiiiit
  if (/(.)\1\1/u.test(t)) return DICT.has(t.replace(/(.)\1{2,}/gu, "$1")) || DICT.has(t.replace(/(.)\1{2,}/gu, "$1$1"));
  return false;
}

function otherHits(text: string): Range[] {
  const hits: Range[] = [];
  for (const m of text.matchAll(CJK_RE)) hits.push([m.index, m.index + m[0].length]);
  const tokens = [...text.matchAll(/[\p{L}\p{N}@$](?:[\p{L}\p{M}\p{N}@$!*]*[\p{L}\p{M}\p{N}$])?/gu)].map((m) => ({
    w: m[0].normalize("NFKC").toLowerCase(),
    from: m.index,
    to: m.index + m[0].length,
  }));
  for (let i = 0; i < tokens.length; i++) {
    if (isBad(tokens[i].w)) hits.push([tokens[i].from, tokens[i].to]);
    let phrase = tokens[i].w;
    for (let n = 1; n < LONGEST && i + n < tokens.length; n++) {
      // วลีต้องติดกัน คั่นได้แค่เว้นวรรค ขีด หรืออะพอสทรอฟี
      if (!/^[\s\-'’]{1,2}$/.test(text.slice(tokens[i + n - 1].to, tokens[i + n].from))) break;
      phrase += ` ${tokens[i + n].w}`;
      if (DICT.has(phrase)) hits.push([tokens[i].from, tokens[i + n].to]);
    }
  }
  // f u c k · f.u.c.k
  for (const m of text.matchAll(/(?<![\p{L}\p{N}])[a-z](?:[\s.\-_*]+[a-z]){3,}(?![\p{L}\p{N}])/giu))
    if (isBad(m[0].replace(/[^a-z]/gi, "").toLowerCase())) hits.push([m.index, m.index + m[0].length]);
  return hits;
}

export function maskBadWords(text: string): string {
  const hits = [...thaiHits(text), ...otherHits(text)].sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  if (!hits.length) return text;
  let out = "";
  let pos = 0;
  for (const [from, to] of hits) {
    if (to <= pos) continue;
    // คำติดกัน = *** ชุดเดียว
    if (from > pos || !out) out += `${text.slice(pos, from)}***`;
    pos = to;
  }
  return out + text.slice(pos);
}
