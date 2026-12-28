/** เทียบคำตอบของธนาคาร (ผ่านบริการตรวจสลิป) กับรายการที่ต้องจ่าย (ฟังก์ชันล้วน)
 *
 * ธนาคารปิดเลขบัญชีบางหลักและย่อนามสกุล จึงเทียบเฉพาะส่วนที่เห็น · ไม่แน่ใจ = null ให้คนตรวจ
 */

export type BankSlip = {
  ref: string;
  /** สตางค์ */
  amount: number;
  /** เวลาโอนจริง (unix) · null = ธนาคารไม่บอก */
  at: number | null;
  to: { name: string | null; proxy: string | null };
};

/** ok = ตรงครบ · bad = ไม่ตรงชัดเจน · unsure = เทียบบางข้อไม่ได้ · not_found = ธนาคารไม่พบรายการ
 * off = ถามไม่ได้ (ล่ม เครดิตหมด กุญแจเสีย) ใช้ระบบตรวจของเราแทน · unsupported = สลิปชนิดที่บริการนี้ไม่รับ */
export type BankState = "ok" | "bad" | "unsure" | "not_found" | "off" | "unsupported";
export type BankCheck = {
  state: BankState;
  amount?: number;
  amount_ok?: boolean;
  payee?: "match" | "mismatch" | null;
  time?: "match" | "mismatch" | null;
  ref_ok?: boolean;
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

export function checkBankSlip(s: BankSlip, want: { ref: string; amount: number; from: number; to: number; promptpay: string; name: string }): BankCheck {
  const amount_ok = s.amount === want.amount;
  const ref_ok = s.ref === want.ref;
  const time = s.at == null ? null : s.at >= want.from && s.at <= want.to ? "match" : "mismatch";
  // เลขพร้อมเพย์แม่นกว่าชื่อ (ชื่อซ้ำกันได้) · เลขเห็นไม่พอจึงดูชื่อ
  const payee = proxyMark(s.to.proxy, want.promptpay) ?? holderMark(s.to.name, want.name);
  const state = !amount_ok || time === "mismatch" || payee === "mismatch" ? "bad" : ref_ok && time === "match" && payee === "match" ? "ok" : "unsure";
  return { state, amount: s.amount, amount_ok, payee, time, ref_ok };
}
