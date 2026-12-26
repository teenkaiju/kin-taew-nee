/** ข้อความที่เครื่องลูกค้าอ่านได้จากรูปสลิป (OCR) → ยอด เลขอ้างอิง ชื่อผู้รับ วันเวลา (ฟังก์ชันล้วน)
 *
 * แต่ละธนาคารวางข้อความไม่เหมือนกัน จึงหาจากป้ายก่อน แล้วค่อยเดาจากรูปแบบ · ไม่แน่ใจ = null (ร้านตรวจเอง)
 * ข้อความมาจากเครื่องลูกค้า แก้ได้เหมือนแต่งรูป: ใช้ช่วยร้านคัดสลิป ไม่ใช่หลักฐานว่าเงินเข้า
 */
import { payeeMark, printedDate, refMark, type SlipText } from "./slip-cross.ts";

export const SLIP_TEXT_MAX = 4000;
/** สั้นกว่านี้ = อ่านไม่ออก ถือว่าไม่ได้ส่งข้อความมา */
export const SLIP_TEXT_MIN = 30;

type Hint = { qr: { bankCode: string; transRef: string }; payee: string; shopName: string };

/** สระอำที่ OCR แยกเป็นสองตัว เว้นวรรคซ้ำ และบรรทัดว่าง */
const lines = (raw: string) =>
  raw
    .normalize("NFC")
    .replace(/\u0E4D([\u0E48-\u0E4B]?)\u0E32/g, "$1\u0E33")
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

const FEE = /ธรรมเนียม|fee\b/i;
const AMOUNT = /จ[ำา]?นวน|ยอด(เงิน|โอน|ชำระ)|amount/i;
const MONEY = /(?<![\d.,-])(\d{1,3}(?:,\d{3})+|\d{1,6})[.](\d{2})(?![\d.])/g;

const moneyIn = (l: string) => [...l.matchAll(MONEY)].map((m) => +m[1].replace(/,/g, "") * 100 + +m[2]).filter((v) => v > 0 && v <= 10_000_000);

function amountOf(ls: string[]): number | null {
  // เวลา "12.03 น." กับวันที่ไม่ใช่ยอดเงิน
  const text = ls.map((l) => l.replace(/\d{1,2}\.\d{2} ?น\.?/g, " "));
  const isFee = text.map((l, i) => FEE.test(l) || (i > 0 && FEE.test(text[i - 1]) && !/\d\.\d{2}/.test(text[i - 1])));
  for (let i = 0; i < text.length; i++) {
    if (!AMOUNT.test(text[i]) || isFee[i]) continue;
    // ยอดอยู่บรรทัดเดียวกับป้าย หรือไม่เกิน 2 บรรทัดถัดไป
    for (let j = i; j <= i + 2 && j < text.length; j++) {
      if (isFee[j]) continue;
      const v = moneyIn(text[j]);
      if (v.length === 1) return v[0];
      if (v.length > 1) return null;
    }
  }
  // ไม่มีป้าย (เช่น ทีทีบี): ใช้ได้เมื่อมีจำนวนเงินค่าเดียวทั้งใบ
  const rest = new Set(text.flatMap((l, i) => (isFee[i] ? [] : moneyIn(l))));
  return rest.size === 1 ? [...rest][0] : null;
}

const REF_LABEL = /อ้างอิง|เลขที่รายการ|\bref|transaction/i;
function refOf(ls: string[], h: Hint): string | null {
  const tokens = (l: string) => (l.match(/[A-Za-z0-9][A-Za-z0-9-]{9,39}/g) ?? []).filter((x) => /\d{4}/.test(x));
  const all = ls.flatMap(tokens);
  const hit = all.find((x) => refMark(x, h.qr) === "match");
  if (hit) return hit;
  // เลขยาวถูกตัดเป็นสองบรรทัด
  for (let i = 0; i + 1 < ls.length; i++) {
    const two = (ls[i].split(":").at(-1)! + ls[i + 1]).replace(/\s/g, "");
    if (refMark(two, h.qr) === "match") return two;
  }
  for (let i = 0; i < ls.length; i++) {
    if (!REF_LABEL.test(ls[i])) continue;
    const near = [...tokens(ls[i]), ...tokens(ls[i + 1] ?? "")];
    if (near.length) return near[0];
  }
  return null;
}

const TO_LABEL = /^\W{0,2}(ไปยัง|ไปที่|ผู้รับ(เงิน|โอน)?|to|recipient)\b|^\W{0,2}(ไปยัง|ไปที่|ผู้รับ(เงิน|โอน)?)/i;
const TITLED = /^\W{0,3}(นางสาว|น\. ?ส\.|นส\.|นาย|นาง|บจก|หจก|บริษัท|mr\b|mrs\b|ms\b|miss\b)/i;
function payeeOf(ls: string[], h: Hint): string | null {
  const name = (l: string) =>
    l
      .replace(TO_LABEL, "")
      .replace(/^[^\p{L}*]+/u, "")
      .trim();
  const same = (l: string) => payeeMark(name(l), h.payee, h.shopName) === "match";
  for (let i = 0; i < ls.length; i++) {
    if (!TO_LABEL.test(ls[i])) continue;
    const near = [ls[i], ls[i + 1] ?? "", ls[i + 2] ?? ""].filter((l) => name(l).length >= 2);
    return name(near.find(same) ?? near.find((l) => TITLED.test(name(l))) ?? "") || null;
  }
  // ไม่มีป้าย (เช่น กสิกรไทย): คนที่มีคำนำหน้าคนแรก = ผู้โอน คนที่สอง = ผู้รับ
  const people = ls.filter((l) => TITLED.test(l));
  return people.length === 2 ? name(people[1]) : null;
}

function whenOf(ls: string[]): { date: string | null; time: string | null } {
  const clock = /(?<!\d)([01]?\d|2[0-3])[:.][0-5]\d(?:[:.][0-5]\d)?(?!\d)(?: ?(?:am|pm)\b)?/i;
  for (let i = 0; i < ls.length; i++) {
    const m = /(?<!\d)\d{4}-\d{1,2}-\d{1,2}(?!\d)|(?<!\d)\d{1,2} ?[/-] ?\d{1,2} ?[/-] ?\d{2,4}|\d{1,2} ?[a-z\u0E00-\u0E7F.]{3,12} ?\d{2,4}/i.exec(ls[i]);
    const day = m && printedDate(m[0].replace(/ ?([/-]) ?/g, "$1"));
    if (!m || !day) continue;
    const after = ls[i].slice(m.index + m[0].length);
    // เวลาต่อท้ายวันที่ บรรทัดถัดไป หรือมีป้าย "เวลา" แยกอยู่บรรทัดอื่น
    const labeled = ls.find((l) => /เวลา|\btime\b/i.test(l) && clock.test(l));
    return { date: day, time: clock.exec(after)?.[0] ?? clock.exec(ls[i + 1] ?? "")?.[0] ?? clock.exec(labeled ?? "")?.[0] ?? null };
  }
  return { date: null, time: null };
}

export function readSlipText(raw: string, h: Hint): { amount: number | null; text: SlipText } {
  const ls = lines(raw.slice(0, SLIP_TEXT_MAX));
  return { amount: amountOf(ls), text: { ref: refOf(ls, h), to: payeeOf(ls, h), ...whenOf(ls) } };
}
