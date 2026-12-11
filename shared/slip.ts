/** ผลตรวจสลิปจาก QR เล็กบนสลิป — ฟังก์ชันล้วน ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ
 *
 * QR บนสลิปมีแค่ รหัสธนาคารผู้โอน + เลขอ้างอิงรายการ (ไม่มียอดเงิน ไม่มีชื่อผู้รับ ไม่มีเวลาโอน)
 * ระบบจึงตรวจได้แค่: QR เป็นของสลิปธนาคารไทยจริง (CRC ถูก) + ธนาคารที่รู้จัก + เลขอ้างอิงไม่เคยใช้ + แนบทันเวลา
 * ยอดเงินและผู้รับ ร้าน/แอดมินต้องเช็กในแอปธนาคารเองก่อนยืนยัน
 */

/** รหัสธนาคารไทย 3 หลัก (ตามธนาคารแห่งประเทศไทย) → ชื่อย่อ */
export const THAI_BANKS: Record<string, string> = {
  "002": "กรุงเทพ",
  "004": "กสิกรไทย",
  "006": "กรุงไทย",
  "011": "ทีทีบี",
  "014": "ไทยพาณิชย์",
  "017": "ซิตี้แบงก์",
  "020": "สแตนดาร์ดชาร์เตอร์ด",
  "022": "ซีไอเอ็มบี",
  "024": "ยูโอบี",
  "025": "กรุงศรี",
  "030": "ออมสิน",
  "033": "อาคารสงเคราะห์",
  "034": "ธ.ก.ส.",
  "035": "EXIM",
  "066": "อิสลาม",
  "067": "ทิสโก้",
  "069": "เกียรตินาคินภัทร",
  "070": "ไอซีบีซี",
  "071": "ไทยเครดิต",
  "073": "แลนด์ แอนด์ เฮ้าส์",
  "098": "SME D Bank",
};

export const bankName = (code: string | null | undefined) => (code ? (THAI_BANKS[code] ?? null) : null);

/** เหตุที่ควรดูให้ละเอียด: ธนาคารที่ระบบไม่รู้จัก / แนบช้ากว่าเวลา QR */
export type SlipReason = "bank_unknown" | "late";

export type SlipCheck = {
  qr_read: true;
  bank_code: string;
  bank_name: string | null;
  /** 4 ตัวท้ายของเลขอ้างอิง ไว้เทียบกับรายการในแอปธนาคาร */
  ref_tail: string;
  verdict: "pass" | "warn";
  reasons: SlipReason[];
};

export function slipCheck(qr: { bankCode: string; transRef: string }, opts: { late: boolean }): SlipCheck {
  const name = bankName(qr.bankCode);
  const reasons: SlipReason[] = [];
  if (!name) reasons.push("bank_unknown");
  if (opts.late) reasons.push("late");
  return {
    qr_read: true,
    bank_code: qr.bankCode,
    bank_name: name,
    ref_tail: qr.transRef.slice(-4),
    verdict: reasons.length ? "warn" : "pass",
    reasons,
  };
}
