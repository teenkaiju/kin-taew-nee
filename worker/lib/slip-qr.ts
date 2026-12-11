import { crc16, parseTlv } from "./emv.ts";

export type SlipQr = {
  /** รหัสธนาคารผู้โอน 3 หลัก หรือ "TMW" (ทรูมันนี่ วอลเล็ท) */
  bankCode: string;
  transRef: string;
  /** วันที่โอน "YYYY-MM-DD" ถ้า QR มีวันที่ในตัว (ทรูมันนี่) */
  date?: string;
};

/**
 * อ่านข้อความจาก QR เล็กบนสลิป (มาตรฐาน slip verification ของธนาคารไทย)
 * ธนาคาร: 00 [00 "000001", 01 รหัสธนาคาร 3 หลัก, 02 เลขอ้างอิง] 51 TH 91 CRC
 * ทรูมันนี่: 00 [00 "01", 01 "01", 02 ประเภท, 03 เลขรายการ, 04 วันที่ DDMMYYYY] 51 TH 91 CRC (ตัวพิมพ์เล็ก)
 * บางแอปตัดเลข 0 หน้า CRC ทิ้ง (เช่น 9103ABC) — เติม 0 กลับแล้วตรวจใหม่
 * คืน null ถ้าไม่ใช่ QR สลิป (CRC ไม่ตรง / ไม่ใช่ TH / รูปแบบผิด)
 * (QR นี้ไม่มียอดเงิน ไม่มีผู้รับ)
 */
export function parseSlipQr(payload: string): SlipQr | null {
  const text = payload.trim();
  const top = parseTlv(text);
  if (!top) return null;
  const crc = top.get("91");
  const inner = top.get("00");
  if (!crc || !inner || !/^[0-9A-Fa-f]{1,4}$/.test(crc)) return null;
  // CRC ต้องเป็นช่องสุดท้าย คิดจากข้อมูลทั้งหมด + "9104"
  const crcPos = text.length - 4 - crc.length;
  if (text.slice(crcPos, crcPos + 2) !== "91") return null;
  if (crc16(text.slice(0, crcPos) + "9104") !== crc.toUpperCase().padStart(4, "0")) return null;
  if (top.get("51") !== "TH") return null;
  const sub = parseTlv(inner);
  if (!sub) return null;

  if (sub.get("00") === "000001") {
    const bankCode = sub.get("01");
    const transRef = sub.get("02");
    if (!bankCode || !/^\d{3}$/.test(bankCode)) return null;
    if (!transRef || !REF.test(transRef)) return null;
    return { bankCode, transRef };
  }
  if (sub.get("00") === "01" && sub.get("01") === "01") {
    const transRef = sub.get("03");
    const d = sub.get("04");
    if (!transRef || !REF.test(transRef) || !d || !/^\d{8}$/.test(d)) return null;
    const date = `${d.slice(4, 8)}-${d.slice(2, 4)}-${d.slice(0, 2)}`;
    return { bankCode: "TMW", transRef, ...(isYmd(date) ? { date } : {}) };
  }
  return null;
}

/** เลขอ้างอิง: ตัวอักษร/ตัวเลข (บางธนาคารมี - _ . /) 6–40 ตัว */
const REF = /^[A-Za-z0-9][A-Za-z0-9\-_./]{5,39}$/;

function isYmd(s: string): boolean {
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
