/** ยอดเงินบนสลิป: อ่านคำตอบจากโมเดลอ่านรูป → สตางค์ และเทียบกับยอดออเดอร์ (ฟังก์ชันล้วน) */

/** คำสั่งถึงโมเดล: ตอบ JSON เท่านั้น */
export const SLIP_AMOUNT_PROMPT =
  'This image should be a Thai bank transfer slip. Copy these fields exactly as printed. Reply with JSON only: {"amount": 179.00, "ref": "...", "to": "...", "date": "...", "time": "..."}. amount = transferred amount in Thai baht (จำนวนเงิน / Amount). ref = transaction reference number (เลขที่รายการ / รหัสอ้างอิง). to = name of the RECIPIENT only (ไปยัง / ผู้รับ, the second person, not the sender). date and time = transfer date and time. Use null for anything missing or unreadable. If this is not a transfer slip, reply {"amount": null}.';

/** ข้อความที่โมเดลตอบ → สตางค์ (null = อ่านไม่ได้/ไม่น่าเชื่อ) */
export function parseSlipAmount(text: unknown): number | null {
  if (typeof text !== "string") return null;
  const m = text.match(/"amount"\s*:\s*("?)([\d,]+(?:\.\d{1,2})?)\1/);
  if (!m) return null;
  const baht = Number(m[2].replace(/,/g, ""));
  if (!Number.isFinite(baht) || baht <= 0 || baht > 100000) return null;
  return Math.round(baht * 100);
}

/** ตรงกันถ้าต่างไม่เกิน 1 สตางค์ */
export const amountMatches = (readSatang: number | null, expectedSatang: number) => readSatang != null && Math.abs(readSatang - expectedSatang) <= 1;
