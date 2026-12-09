import { crc16, tlv } from "./emv.ts";

const PROMPTPAY_AID = "A000000677010111";

/** ทำให้เบอร์/เลขบัตร/e-wallet เป็นรูปแบบที่ใช้ใน QR; คืน null ถ้าไม่ถูกต้อง */
export function normalizePromptPayId(raw: string): { tag: "01" | "02" | "03"; value: string } | null {
  const digits = raw.replace(/\D/g, "");
  if (/^0\d{9}$/.test(digits)) return { tag: "01", value: "0066" + digits.slice(1) }; // เบอร์มือถือ
  if (/^66\d{9}$/.test(digits)) return { tag: "01", value: "00" + digits };
  if (/^\d{13}$/.test(digits)) return { tag: "02", value: digits }; // เลขบัตร/เลขนิติบุคคล
  if (/^\d{15}$/.test(digits)) return { tag: "03", value: digits }; // e-wallet
  return null;
}

/** สร้าง payload QR พร้อมเพย์แบบระบุยอด (amount เป็นสตางค์) */
export function promptPayPayload(promptpayId: string, amountSatang: number): string {
  const id = normalizePromptPayId(promptpayId);
  if (!id) throw new Error("invalid promptpay id");
  if (!Number.isInteger(amountSatang) || amountSatang <= 0) throw new Error("invalid amount");
  const amount = (amountSatang / 100).toFixed(2);
  const body =
    tlv("00", "01") +
    tlv("01", "12") + // 12 = QR ใช้ครั้งเดียว (มียอด)
    tlv("29", tlv("00", PROMPTPAY_AID) + tlv(id.tag, id.value)) +
    tlv("53", "764") +
    tlv("54", amount) +
    tlv("58", "TH") +
    "6304";
  return body + crc16(body);
}
