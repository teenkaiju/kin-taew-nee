/**
 * บัญชีรับเงินคืนของลูกค้า: ตรวจรูปแบบ + ปิดบางส่วนก่อนแสดง (ไม่แตะฐานข้อมูล ทดสอบได้ตรง ๆ)
 * ใช้ทั้งตอนส่งข้อมูลคืนเงินของออเดอร์ และตอนบันทึกไว้ใช้ครั้งหน้า
 */

export type RefundChannel = "promptpay" | "bank";
export type RefundAccount = { channel: RefundChannel; account_no: string; account_name: string; bank: string | null };

/** ตรวจและทำความสะอาดข้อมูลจากฟอร์ม · คืน error เป็นข้อความไทยสำหรับแสดงผู้ใช้ */
export function parseRefundAccount(b: {
  channel?: unknown;
  account_no?: unknown;
  account_name?: unknown;
  bank?: unknown;
}): { ok: true; account: RefundAccount } | { ok: false; error: string } {
  const channel: RefundChannel = b.channel === "bank" ? "bank" : "promptpay";
  const accountNo = (typeof b.account_no === "string" ? b.account_no : "").replace(/\D/g, "");
  const accountName = (typeof b.account_name === "string" ? b.account_name : "").trim().slice(0, 80);
  const bank = channel === "bank" ? (typeof b.bank === "string" ? b.bank : "").trim().slice(0, 40) : null;
  if (channel === "promptpay" && !/^(0\d{9}|\d{13})$/.test(accountNo)) return { ok: false, error: "เบอร์หรือเลขบัตรพร้อมเพย์ไม่ถูกต้อง" };
  if (channel === "bank" && (!bank || !/^\d{10,15}$/.test(accountNo))) return { ok: false, error: "กรุณาเลือกธนาคารและใส่เลขบัญชีให้ถูกต้อง" };
  if (!accountName) return { ok: false, error: "กรุณาใส่ชื่อบัญชี" };
  return { ok: true, account: { channel, account_no: accountNo, account_name: accountName, bank } };
}

/** ปิดเลขทุกหลักยกเว้น 4 หลักท้าย (เช่น 0812345678 → xxxxxx5678) */
export function maskAccountNo(no: string | null | undefined): string | null {
  if (!no) return null;
  return no.replace(/\d(?=\d{4})/g, "x");
}
