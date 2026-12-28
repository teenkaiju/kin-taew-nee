/** เทียบตัวหนังสือบนรูปสลิปกับ QR บัญชีร้าน และเวลาที่สั่ง (ฟังก์ชันล้วน)
 *
 * ไม่ตรง = เตือนร้านให้ดูเพิ่ม ไม่ปฏิเสธสลิปเอง เพราะธนาคารย่อชื่อ ปิดบางตัวอักษร และระบบอ่านผิดได้
 * ไม่แน่ใจ = null เสมอ (ไม่ขึ้นเตือน) · กันไม่ได้: โอนจริงแล้วแต่งยอดในรูป ร้านต้องเช็กเงินเข้าเอง
 */
import { slipDateMatches } from "./slip.ts";

export type SlipText = { ref: string | null; to: string | null; date: string | null; time: string | null };
export type CrossMark = "match" | "mismatch" | null;
export type SlipCross = { ref: CrossMark; payee: CrossMark; time: CrossMark };
/** เวลาโอนบนรูปเทียบกับเวลาที่สั่ง
 * ok = ใกล้กัน · far = ห่างเกินไป (สลิปเก่า) หรือหลังแนบสลิป (เป็นไปไม่ได้) · unread = อ่านวันเวลาไม่ครบ
 * at = เวลาโอนที่อ่านได้ · ordered = เวลาที่สั่ง (unix) */
export type SlipTransfer = { state: "ok" | "far" | "unread"; at: number | null; ordered: number };

/** คำตอบของโมเดล (JSON) → ข้อความแต่ละช่อง · อ่านไม่ได้ = null ทุกช่อง */
export function parseSlipText(raw: unknown): SlipText {
  const none: SlipText = { ref: null, to: null, date: null, time: null };
  if (typeof raw !== "string") return none;
  const pick = (k: string) => {
    const m = raw.match(new RegExp(`"${k}"\\s*:\\s*"((?:[^"\\\\]|\\\\.){1,80})"`));
    const v = m?.[1].replace(/\\(.)/g, "$1").trim();
    return v && !/^(null|none|n\/a|-)$/i.test(v) ? v : null;
  };
  return { ref: pick("ref"), to: pick("to"), date: pick("date"), time: pick("time") };
}

/** จำนวนตัวอักษรที่ต่างกันน้อยสุด (Levenshtein) */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** ธนาคารที่เลขอ้างอิงบนรูปเป็นเลขเดียวกับใน QR (กสิกรไทย ไทยพาณิชย์) · ธนาคารอื่นอาจพิมพ์คนละเลข จึงไม่ถือว่าผิด */
const SAME_REF_BANKS = new Set(["004", "014"]);

export function refMark(read: string | null, qr: { bankCode: string; transRef: string }): CrossMark {
  const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const a = clean(read ?? "");
  const b = clean(qr.transRef);
  if (a.length < 10 || b.length < 10) return null;
  // อ่านผิดได้ 1-2 ตัวจากเลขยาว
  if (distance(a, b) <= 2 || a.includes(b) || b.includes(a)) return "match";
  return SAME_REF_BANKS.has(qr.bankCode) ? "mismatch" : null;
}

const TITLE = /^(นางสาว|น\.\s?ส\.|นส\.|นาย|นาง|คุณ|บจก\.?|หจก\.?|บริษัท|ร้าน|mrs\.?|miss|mr\.?|ms\.?)\s*/i;
/** ชื่อแต่ละคำ ตัดคำนำหน้าออก · คำที่ถูกปิดด้วย * หรือ x เก็บเฉพาะส่วนหน้าที่เห็น */
function nameWords(s: string): string[] {
  let v = s.normalize("NFC").trim();
  const cut = v.replace(TITLE, "");
  if (cut.length >= 2) v = cut;
  return v
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/(\*|x{2,}|•).*$/, "").replace(/[^a-z\u0E00-\u0E7F]/g, ""))
    .filter((w) => w.length >= 2);
}
const isThai = (s: string) => /[\u0E00-\u0E7F]/.test(s);

/** ชื่อผู้รับบนสลิปกับชื่อบัญชีที่ร้านตั้ง · คนละภาษา หรือร้านใส่ชื่อร้านแทนชื่อบัญชี = เทียบไม่ได้ */
export function payeeMark(read: string | null, payee: string, shopName = ""): CrossMark {
  if (!read || /^[*x•]/i.test(read.trim().replace(TITLE, ""))) return null;
  const [first, last, more] = nameWords(read);
  const want = nameWords(payee);
  if (!first || !want.length) return null;
  const same = want.filter((w) => isThai(w) === isThai(first));
  if (!same.length) return null;
  const like = (w: string) => w.startsWith(first) || first.startsWith(w) || distance(w, first) / Math.max(w.length, first.length) <= 0.34;
  const hit = same.findIndex(like);
  if (hit >= 0) {
    // ชื่อต้นตรงแต่นามสกุลที่เห็นเป็นคนละคน · มีคำอื่นปนมาจากรูป = ไม่แน่ใจ ไม่ตัดสินจากนามสกุล
    const next = same[hit + 1];
    const clear = last && next && !more && isThai(last) === isThai(next);
    return clear && !(next.startsWith(last) || last.startsWith(next) || distance(next, last) / Math.max(next.length, last.length) <= 0.34)
      ? "mismatch"
      : "match";
  }
  const flat = (s: string) => nameWords(s).join("");
  if (flat(payee) === flat(shopName)) return null;
  return "mismatch";
}

const MONTHS = [
  ["ม.ค.", "มกราคม", "jan"],
  ["ก.พ.", "กุมภาพันธ์", "feb"],
  ["มี.ค.", "มีนาคม", "mar"],
  ["เม.ย.", "เมษายน", "apr"],
  ["พ.ค.", "พฤษภาคม", "may"],
  ["มิ.ย.", "มิถุนายน", "jun"],
  ["ก.ค.", "กรกฎาคม", "jul"],
  ["ส.ค.", "สิงหาคม", "aug"],
  ["ก.ย.", "กันยายน", "sep"],
  ["ต.ค.", "ตุลาคม", "oct"],
  ["พ.ย.", "พฤศจิกายน", "nov"],
  ["ธ.ค.", "ธันวาคม", "dec"],
].map((names) => names.map((n) => n.replace(/\./g, "")));

/** "26 ธ.ค. 69" "26/12/2569" "26 Dec 2026" → "2026-12-26" */
export function printedDate(s: string | null): string | null {
  if (!s) return null;
  const v = s.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
  let d: number, m: number, y: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  const num = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/.exec(v);
  if (iso) [y, m, d] = [+iso[1], +iso[2], +iso[3]];
  else if (num) [d, m, y] = [+num[1], +num[2], +num[3]];
  else {
    const w = /(\d{1,2}) ?([a-z\u0E00-\u0E7F]+) ?(\d{2,4})/.exec(v);
    if (!w) return null;
    d = +w[1];
    m = MONTHS.findIndex((names) => names.some((n) => w[2].startsWith(n))) + 1;
    y = +w[3];
  }
  // ปีสองหลัก: 69 = 2569 (พ.ศ.) · 26 = 2026
  if (y < 100) y += y >= 50 ? 2500 : 2000;
  if (y > 2400) y -= 543;
  const at = new Date(Date.UTC(y, m - 1, d));
  if (m < 1 || at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return null;
  return at.toISOString().slice(0, 10);
}

/** โอนช้าได้ถึง 1 ชั่วโมงหลังสั่ง: คนโอนช้าต้องไม่มีปัญหา (เจ้าของสั่ง 26 ธ.ค. 2569) */
export const TRANSFER_NEAR = 60 * 60;
/** สลิปไม่บอกวินาที และนาฬิกาธนาคารเดินต่างกันได้ */
const SLACK = 5 * 60;

/** เวลาโอนต้องใกล้กับเวลาที่สั่ง และไม่อยู่หลังตอนแนบสลิป */
export function transferTime(read: Pick<SlipText, "date" | "time">, o: { orderedAt: number; sentAt: number }): SlipTransfer {
  const ordered = o.orderedAt;
  const day = printedDate(read.date);
  if (!day) return { state: "unread", at: null, ordered };
  const c = /(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*(am|pm)?/i.exec(read.time ?? "");
  // มีแต่วันที่: ผิดวันบอกได้เลย ถูกวันแต่ไม่รู้เวลา = ให้ร้านดูเอง
  if (!c || +c[1] > 23 || +c[2] > 59) return { state: slipDateMatches(day, ordered, ordered + TRANSFER_NEAR) ? "unread" : "far", at: null, ordered };
  const hour = c[3] ? (+c[1] % 12) + (c[3].toLowerCase() === "pm" ? 12 : 0) : +c[1];
  const at = Date.parse(`${day}T00:00:00Z`) / 1000 - 7 * 3600 + hour * 3600 + +c[2] * 60;
  const near = at >= ordered - SLACK && at <= ordered + TRANSFER_NEAR && at <= o.sentAt + SLACK;
  return { state: near ? "ok" : "far", at, ordered };
}

const TIME_MARK = { ok: "match", far: "mismatch", unread: null } as const;

export function crossCheck(
  read: SlipText,
  o: { qr: { bankCode: string; transRef: string }; image?: "match" | "mismatch" | "unread"; payee: string; shopName: string; transfer: SlipTransfer }
): SlipCross {
  // QR ในรูปไม่ใช่ใบที่แอปส่งมา = มีคนแก้ข้อมูลก่อนส่ง
  return {
    ref: o.image === "mismatch" ? "mismatch" : refMark(read.ref, o.qr),
    payee: payeeMark(read.to, o.payee, o.shopName),
    time: TIME_MARK[o.transfer.state],
  };
}

export const crossBad = (c: SlipCross | null | undefined) => !!c && (c.ref === "mismatch" || c.payee === "mismatch" || c.time === "mismatch");
