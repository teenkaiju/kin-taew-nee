/** เทียบคำตอบของธนาคาร (ผ่านบริการตรวจสลิป) กับรายการที่ต้องจ่าย (ฟังก์ชันล้วน)
 *
 * ธนาคารปิดเลขบัญชีบางหลักและย่อนามสกุล จึงเทียบเฉพาะส่วนที่เห็น · ไม่แน่ใจ = null ให้คนตรวจ
 */
import { bkkDate, type SlipReason } from "./slip.ts";
import type { SlipCross, SlipTransfer } from "./slip-cross.ts";

export type BankSlip = {
  ref: string;
  /** สตางค์ */
  amount: number;
  /** เวลาโอนจริง (unix) · null = ธนาคารไม่บอก */
  at: number | null;
  to: { name: string | null; proxy: string | null; account?: string | null; bank?: string | null };
};

/** ok = ตรงครบ · bad = ไม่ตรงชัดเจน · unsure = เทียบบางข้อไม่ได้ · not_found = ธนาคารไม่พบรายการ
 * off = ถามไม่ได้ (ล่ม เครดิตหมด กุญแจเสีย) ใช้ระบบตรวจของเราแทน · unsupported = สลิปชนิดที่บริการนี้ไม่รับ */
export type BankState = "ok" | "bad" | "unsure" | "not_found" | "off" | "unsupported";
export type BankCheck = {
  state: BankState;
  amount?: number;
  /** เวลาโอนจริง (unix) */
  at?: number | null;
  amount_ok?: boolean;
  payee?: "match" | "mismatch" | null;
  time?: "match" | "mismatch" | null;
  ref_ok?: boolean;
  /** แฮชของบัญชีผู้รับที่เทียบไม่ได้ ใช้จำเมื่อร้านยืนยันว่าเงินเข้า (services/slip-memory.ts) */
  mark?: string;
};

/** เลขพร้อมเพย์ที่ปิดบางหลัก เทียบจากท้าย · ต้องเห็นอย่างน้อย 4 หลัก */
export function proxyMark(seen: string | null, ours: string): "match" | "mismatch" | null {
  const mask = (seen ?? "").toLowerCase().replace(/[^0-9x*•]/g, "");
  const full = ours.replace(/\D/g, "");
  if (!mask || !full) return null;
  // เบอร์โทรขึ้นต้นได้ทั้ง 0, 66, 0066 จึงเทียบ 9 หลักท้าย
  const n = full.length === 10 ? 9 : full.length;
  if (mask.length < n) return null;
  const a = mask.slice(-n);
  const b = full.slice(-n);
  let shown = 0;
  for (let i = 0; i < n; i++) {
    if (!/\d/.test(a[i])) continue;
    if (a[i] !== b[i]) return "mismatch";
    shown++;
  }
  return shown >= 4 ? "match" : null;
}

const TITLE = /^(นางสาว|น\.\s?ส\.|นส\.|นาย|นาง|คุณ|บจก\.?|หจก\.?|บริษัท|mrs\.?|miss|mr\.?|ms\.?)\s*/i;
const words = (s: string) =>
  s
    .normalize("NFC")
    .trim()
    .replace(TITLE, "")
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z\u0E00-\u0E7F*•]/g, "").replace(/[*•].*$|x{2,}$/, ""))
    .filter(Boolean);
const thai = (s: string) => /[\u0E00-\u0E7F]/.test(s);

/** ชื่อผู้รับจากธนาคาร: ชื่อต้นต้องตรงทุกตัว และนามสกุลส่วนที่เห็นต้องตรง · คนละภาษา = เทียบไม่ได้ */
export function holderMark(seen: string | null, ours: string): "match" | "mismatch" | null {
  const a = words(seen ?? "");
  const b = words(ours);
  if (!a.length || !b.length || thai(a[0]) !== thai(b[0])) return null;
  // ชื่อต้นถูกปิดบางส่วน เทียบได้แค่ว่าขัดกันหรือไม่
  if (a[0] !== b[0]) return b[0].startsWith(a[0]) ? null : "mismatch";
  if (!a[1] || !b[1]) return null;
  return b[1].startsWith(a[1]) || a[1].startsWith(b[1]) ? "match" : "mismatch";
}

/** เลขบัญชีที่ธนาคารปิดบางหลัก (xxx-x-x5678-x) เทียบทีละหลัก · คนละธนาคาร = ไม่ตรง · เห็นน้อยกว่า 3 หลัก = ไม่แน่ใจ */
export function accountMark(
  seen: string | null | undefined,
  seenBank: string | null | undefined,
  ours: { bank: string; no: string }
): "match" | "mismatch" | null {
  const mask = (seen ?? "").toLowerCase().replace(/[^0-9x*•]/g, "");
  const bank = (seenBank ?? "").replace(/\D/g, "").padStart(3, "0").slice(-3);
  if (!mask || !/\d/.test(mask)) return null;
  if (bank !== "000" && bank !== ours.bank) return "mismatch";
  if (mask.length !== ours.no.length) return null;
  let shown = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!/\d/.test(mask[i])) continue;
    if (mask[i] !== ours.no[i]) return "mismatch";
    shown++;
  }
  return shown >= 3 && bank !== "000" ? "match" : null;
}

/** ร้านมีทั้งพร้อมเพย์และบัญชีธนาคาร: ตรงอันใดอันหนึ่งคือเงินเข้าร้าน · ขัดทุกอันที่เทียบได้ = ไม่ตรง */
function payeeOf(to: BankSlip["to"], want: { promptpay: string; name: string; bank?: { code: string; no: string; holder: string } | null }) {
  const proxy = proxyMark(to.proxy, want.promptpay);
  if (proxy || !want.bank) return proxy ?? holderMark(to.name, want.name);
  const account = accountMark(to.account, to.bank, { bank: want.bank.code, no: want.bank.no });
  if (account === "match") return "match";
  const names = [holderMark(to.name, want.name), holderMark(to.name, want.bank.holder)];
  return names.includes("match") ? "match" : names.every((n) => n === "mismatch") ? "mismatch" : null;
}

export function checkBankSlip(
  s: BankSlip,
  want: {
    ref: string;
    amount: number;
    from: number;
    to: number;
    promptpay: string;
    name: string;
    bank?: { code: string; no: string; holder: string } | null;
    known?: boolean;
  }
): BankCheck {
  const amount_ok = s.amount === want.amount;
  const ref_ok = s.ref === want.ref;
  const time = s.at == null ? null : s.at >= want.from && s.at <= want.to ? "match" : "mismatch";
  // เลขพร้อมเพย์แม่นกว่าชื่อ (ชื่อซ้ำกันได้) · เลขเห็นไม่พอจึงดูชื่อ
  // known = ร้านเคยยืนยันบัญชีหน้าตาแบบนี้แล้ว
  const payee = payeeOf(s.to, want) ?? (want.known ? "match" : null);
  const state = !amount_ok || time === "mismatch" || payee === "mismatch" ? "bad" : ref_ok && time === "match" && payee === "match" ? "ok" : "unsure";
  return { state, amount: s.amount, at: s.at, amount_ok, payee, time, ref_ok };
}

/** ใส่ผลจากธนาคารทับค่าที่อ่านจากรูป (ออเดอร์) · ใช้ช่องเดิม แอปทุกรุ่นจึงเห็นยอดและเวลาจริงโดยไม่ต้องอัปเดต */
export function withBank<T extends BankedCheck>(check: T, b: BankCheck | null): T & { bank?: BankCheck; rest?: SlipRest } {
  if (!b) return check;
  if (b.state === "off") return { ...check, bank: b };
  // ธนาคารไม่ยืนยัน: ต้องเปิดดูสลิปก่อนรับเสมอ
  if (b.amount == null) return { ...check, verdict: "warn", bank: b };
  const ordered = check.transfer.ordered;
  const at = b.at ?? null;
  const rest = check.cross.ref !== "mismatch" ? restOf(b, check.amount_expected) : null;
  return {
    ...check,
    // QR ในรูปไม่ใช่ใบที่ส่งมา: ไม่ผ่านแม้ธนาคารพบรายการ
    verdict: b.state === "ok" && check.cross.ref !== "mismatch" ? "pass" : "warn",
    reasons: at == null ? check.reasons : check.reasons.filter((r) => r !== "date_unknown" && r !== "late"),
    ...(at == null ? {} : { slip_date: bkkDate(at), transfer: { state: b.time === "match" ? "ok" : "far", at, ordered } }),
    cross: { ref: check.cross.ref, payee: b.payee ?? null, time: b.time ?? null },
    amount_read: b.amount,
    amount_match: !!b.amount_ok,
    bank: b,
    ...(rest ? { rest } : {}),
  };
}

/** โอนขาดที่ธนาคารยืนยันแล้ว (สตางค์) · sent = ส่งสลิปส่วนที่ขาดแล้ว state = ผลของสลิปใบนั้น */
export type SlipRest = { paid: number; due: number; sent?: boolean; state?: BankState };
/** จ่ายส่วนที่ขาดต่อได้เฉพาะเมื่อเงินก้อนแรกเข้าบัญชีร้านจริง */
const restOf = (b: BankCheck, want: number): SlipRest | null =>
  b.state === "bad" && b.amount && b.amount < want && b.payee === "match" && b.time === "match" && b.ref_ok ? { paid: b.amount, due: want - b.amount } : null;

/** สลิปส่วนที่ขาดผ่านธนาคาร: รวมสองใบเป็นจ่ายครบ */
export function restPaid<T extends BankedCheck & { rest?: SlipRest }>(check: T, rest: SlipRest, at: number | null | undefined) {
  const total = rest.paid + rest.due;
  return {
    ...check,
    verdict: "pass" as const,
    amount_read: total,
    amount_match: true,
    bank: { state: "ok" as const, amount: total, at: at ?? null, amount_ok: true, payee: "match" as const, time: "match" as const, ref_ok: true },
    rest: { ...rest, sent: true, state: "ok" as const },
  };
}

/** ชื่อผลตรวจสำหรับสถิติ: ไม่ตรงแยกตามสาเหตุ */
export const bankResult = (b: BankCheck) => (b.state !== "bad" ? b.state : b.amount_ok === false ? "amount" : b.payee === "mismatch" ? "payee" : "time");
export type BankedCheck = {
  verdict: "pass" | "warn";
  reasons: SlipReason[];
  slip_date: string | null;
  cross: SlipCross;
  transfer: SlipTransfer;
  amount_read: number | null;
  amount_match: boolean | null;
  amount_expected: number;
};
