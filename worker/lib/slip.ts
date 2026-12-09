import { crc16, parseTlv } from "./emv.ts";

export type SlipQr = { bankCode: string; transRef: string };

/**
 * อ่านข้อความจาก QR เล็กบนสลิปธนาคารไทย (มาตรฐาน slip verification)
 * โครง: 00 [00 api id, 01 รหัสธนาคาร, 02 เลขอ้างอิง] 51 TH 91 CRC
 * คืน null ถ้าไม่ใช่ QR สลิปหรือ CRC ไม่ตรง
 */
export function parseSlipQr(payload: string): SlipQr | null {
  const text = payload.trim();
  const top = parseTlv(text);
  if (!top) return null;
  const crc = top.get("91");
  const inner = top.get("00");
  if (!crc || !inner) return null;
  const crcPos = text.lastIndexOf("91" + "04" + crc);
  if (crcPos < 0 || crc16(text.slice(0, crcPos + 4)) !== crc.toUpperCase()) return null;
  const sub = parseTlv(inner);
  if (!sub) return null;
  const bankCode = sub.get("01");
  const transRef = sub.get("02");
  if (!bankCode || !transRef || !/^[A-Za-z0-9]{6,40}$/.test(transRef)) return null;
  return { bankCode, transRef };
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
