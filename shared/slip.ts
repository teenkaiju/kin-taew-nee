/** ผลตรวจสลิปจาก QR เล็กบนสลิป — ฟังก์ชันล้วน ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ
 *
 * QR บนสลิปมีแค่ รหัสธนาคารผู้โอน + เลขอ้างอิงรายการ (ไม่มียอดเงิน ไม่มีชื่อผู้รับ ไม่มีเวลาโอน)
 * บางธนาคารฝังวันที่โอนไว้ในเลขอ้างอิง (ไทยพาณิชย์, กสิกรไทย) หรือมีช่องวันที่ (ทรูมันนี่)
 * ระบบจึงตรวจได้: QR สลิปจริง (CRC ถูก) + ธนาคารที่รู้จัก + เลขอ้างอิงไม่เคยใช้ + วันที่โอนตรงกับวันที่ทำรายการ (ถ้ารู้) + แนบทันเวลา
 * ยอดเงินและผู้รับ ร้าน/แอดมินต้องเช็กในแอปธนาคารเองก่อนยืนยัน
 */

/** รหัสธนาคาร 3 หลัก (ตามธนาคารแห่งประเทศไทย) → ชื่อย่อ, "TMW" = ทรูมันนี่ วอลเล็ท
 * อ้างอิงรายการรหัสของ 2C2P และ Thunder (ตรวจทาน ธ.ค. 2026) */
export const THAI_BANKS: Record<string, string> = {
  "002": "กรุงเทพ",
  "004": "กสิกรไทย",
  "006": "กรุงไทย",
  "008": "เจพีมอร์แกน",
  "009": "โอซีบีซี",
  "010": "MUFG",
  "011": "ทีทีบี",
  "014": "ไทยพาณิชย์",
  "017": "ซิตี้แบงก์",
  "018": "SMBC",
  "020": "สแตนดาร์ดชาร์เตอร์ด",
  "022": "ซีไอเอ็มบี",
  "023": "RHB",
  "024": "ยูโอบี",
  "025": "กรุงศรี",
  "026": "เมกะ สากลพาณิชย์",
  "027": "แบงก์ออฟอเมริกา",
  "029": "อินเดียนโอเวอร์ซีส์",
  "030": "ออมสิน",
  "031": "HSBC",
  "032": "ดอยซ์แบงก์",
  "033": "อาคารสงเคราะห์",
  "034": "ธ.ก.ส.",
  "035": "EXIM",
  "039": "มิซูโฮ",
  "045": "BNP Paribas",
  "052": "แบงก์ออฟไชน่า",
  "066": "อิสลาม",
  "067": "ทิสโก้",
  "069": "เกียรตินาคินภัทร",
  "070": "ไอซีบีซี",
  "071": "ไทยเครดิต",
  "073": "แลนด์ แอนด์ เฮ้าส์",
  "079": "ANZ",
  "080": "ซูมิโตโม มิตซุย ทรัสต์",
  "088": "CLICX",
  "098": "SME D Bank",
  TMW: "ทรูมันนี่ วอลเล็ท",
};

export const bankName = (code: string | null | undefined) => (code ? (THAI_BANKS[code] ?? null) : null);

/** "YYYY-MM-DD" ตามเวลาไทย (UTC+7) */
export const bkkDate = (unix: number) => new Date((unix + 7 * 3600) * 1000).toISOString().slice(0, 10);

/** "HH:MM" ตามเวลาไทย */
export const bkkTime = (unix: number) => new Date((unix + 7 * 3600) * 1000).toISOString().slice(11, 16);

function ymd(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** ธนาคารที่อ่านวันที่โอนจาก QR ได้ (รูปแบบยืนยันแล้ว) */
export const DATE_FROM_QR: Record<string, string> = {
  "014": "เลขอ้างอิงขึ้นต้นด้วย ปีเดือนวัน (เอกสาร SCB)",
  "004": "เลขอ้างอิงขึ้นต้น 01 + เลขท้ายปี + วันที่ของปี",
  TMW: "QR มีช่องวันที่",
};

/**
 * วันที่โอน "YYYY-MM-DD" จาก QR สลิป เฉพาะรูปแบบที่ยืนยันแล้ว (คืน null = ไม่รู้ ให้ร้านดูในแอปธนาคาร)
 * - ไทยพาณิชย์ 014: เลขอ้างอิง = YYYYMMDD + ... (เอกสาร Extracting data from mini QR ของ SCB)
 * - กสิกรไทย 004: เลขอ้างอิง = "01" + เลขท้ายปี ค.ศ. 1 หลัก + วันที่ของปี 3 หลัก + ... (ตรงกับสลิปจริงและตัวอย่างสาธารณะทุกใบ)
 * - ทรูมันนี่: วันที่อยู่ในช่อง 04 ของ QR
 * nearUnix = เวลาที่ทำรายการ ใช้เดาปีเต็มของกสิกร (ปีที่ใกล้ที่สุดที่ลงท้ายด้วยเลขนั้น)
 */
export function slipDate(qr: { bankCode: string; transRef: string; date?: string }, nearUnix: number): string | null {
  if (qr.date) return qr.date;
  const ref = qr.transRef;
  if (qr.bankCode === "014") {
    const m = /^(20\d{2})(\d{2})(\d{2})/.exec(ref);
    return m ? ymd(+m[1], +m[2], +m[3]) : null;
  }
  if (qr.bankCode === "004") {
    const m = /^01(\d)(\d{3})/.exec(ref);
    if (!m || ref.length < 18) return null;
    const near = +bkkDate(nearUnix).slice(0, 4);
    let year = near - ((((near - +m[1]) % 10) + 10) % 10); // ปีล่าสุดที่ลงท้ายด้วยเลขนั้น (ไม่เกินปีนี้)
    if (year + 10 - near <= 1) year += 10; // เผื่อข้ามปีใหม่
    const doy = +m[2];
    if (doy < 1 || doy > 366) return null;
    const d = new Date(Date.UTC(year, 0, doy));
    return d.getUTCFullYear() === year ? d.toISOString().slice(0, 10) : null;
  }
  return null;
}

/** วันที่โอนบนสลิปต้องอยู่ระหว่างวันที่ทำรายการ ถึงวันที่ของเวลาจ่ายช้าสุด (ตามเวลาไทย)
 * ปกติคือวันเดียวกัน ยกเว้นรายการช่วงดึกที่จ่ายเลยเที่ยงคืน */
export function slipDateMatches(date: string, fromUnix: number, toUnix: number): boolean {
  return date >= bkkDate(fromUnix) && date <= bkkDate(toUnix);
}

/** เหตุที่ควรดูให้ละเอียด: ธนาคารที่ระบบไม่รู้จัก / แนบช้ากว่าเวลา QR / ธนาคารนี้ไม่มีวันที่ใน QR */
export type SlipReason = "bank_unknown" | "late" | "date_unknown";

export type SlipCheck = {
  qr_read: true;
  bank_code: string;
  bank_name: string | null;
  /** 4 ตัวท้ายของเลขอ้างอิง ไว้เทียบกับรายการในแอปธนาคาร */
  ref_tail: string;
  /** วันที่โอนที่อ่านจาก QR (ตรงกับวันที่ทำรายการแล้ว) หรือ null ถ้าธนาคารนี้ไม่มีวันที่ใน QR */
  slip_date: string | null;
  verdict: "pass" | "warn";
  reasons: SlipReason[];
};

export function slipCheck(qr: { bankCode: string; transRef: string }, opts: { late: boolean; date: string | null }): SlipCheck {
  const name = bankName(qr.bankCode);
  const reasons: SlipReason[] = [];
  if (!name) reasons.push("bank_unknown");
  if (!opts.date) reasons.push("date_unknown");
  if (opts.late) reasons.push("late");
  return {
    qr_read: true,
    bank_code: qr.bankCode,
    bank_name: name,
    ref_tail: qr.transRef.slice(-4),
    slip_date: opts.date,
    verdict: reasons.length ? "warn" : "pass",
    reasons,
  };
}
