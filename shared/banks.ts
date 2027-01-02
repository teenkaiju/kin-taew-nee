/**
 * รายชื่อธนาคารให้ร้านเลือกเป็นบัญชีรับเงิน (ธนาคารแห่งประเทศไทย 2 ม.ค. 2570)
 * listed = ขึ้นในรายการเลย · ที่เหลือเจอเมื่อค้นหา · ไม่รวม EXIM และ SME D Bank (ไม่รับเงินฝากทั่วไป) และธนาคารที่เลิกแล้ว
 * ชื่อและโลโก้แก้ได้ในเว็บแอดมิน (ตาราง bank_edits) · ชื่อสำหรับอ่านสลิปอยู่ที่ shared/slip.ts
 */
export type Bank = { code: string; name: string; listed: boolean };
const LISTED =
  "004 กสิกรไทย|014 ไทยพาณิชย์|002 กรุงเทพ|006 กรุงไทย|025 กรุงศรี|011 ทีทีบี|030 ออมสิน|034 ธ.ก.ส.|033 อาคารสงเคราะห์|024 ยูโอบี|022 ซีไอเอ็มบี ไทย|069 เกียรตินาคินภัทร|067 ทิสโก้|073 แลนด์ แอนด์ เฮ้าส์|071 ไทยเครดิต|066 อิสลาม|070 ไอซีบีซี (ไทย)|088 คลิกซ์";
const MORE =
  "020 สแตนดาร์ดชาร์เตอร์ด (ไทย)|026 เมกะ สากลพาณิชย์|052 แห่งประเทศจีน (ไทย)|080 ซูมิโตโม มิตซุย ทรัสต์ (ไทย)|008 เจพีมอร์แกน เชส|009 โอซีบีซี|017 ซิตี้แบงก์|018 ซูมิโตโม มิตซุย (SMBC)|023 อาร์ เอช บี|027 แห่งอเมริกา|029 อินเดียน โอเวอร์ซีส์|031 ฮ่องกงและเซี่ยงไฮ้ (HSBC)|032 ดอยซ์แบงก์|039 มิซูโฮ|045 บีเอ็นพี พารีบาส์";
const read = (s: string, listed: boolean) => s.split("|").map((x) => ({ code: x.slice(0, 3), name: x.slice(4), listed }));
export const BANKS: readonly Bank[] = [...read(LISTED, true), ...read(MORE, false)];

/** เครื่องหมายบนกรอบ QR ที่แอดมินอัปโหลดเอง (ไม่ใส่ใน repo) · ยังไม่มี = แสดงเป็นตัวหนังสือ */
export const PAY_MARKS = { thaiqr: "แถบ Thai QR Payment (ตัวขาว พื้นใส)", promptpay: "โลโก้พร้อมเพย์", qricon: "ไอคอนกลาง QR (สี่เหลี่ยมจัตุรัส)" } as const;
export type PayMark = keyof typeof PAY_MARKS;

export const isBank = (code: unknown): code is string => BANKS.some((b) => b.code === code);

// ---------- วิธีรับเงินของร้าน ----------
export const PAY_WAYS = ["qr", "number", "bank"] as const;
export type PayWay = (typeof PAY_WAYS)[number];
/** ค่าจากฐานข้อมูลหรือจากแอป → เรียงตามแบบมาตรฐาน ไม่ซ้ำ · อ่านไม่ได้เลย = [] */
export const readPayWays = (v: unknown): PayWay[] => {
  const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : [];
  return PAY_WAYS.filter((w) => list.includes(w));
};

/** เลขบัญชีธนาคารไทย 10 ถึง 15 หลัก · ไม่ใช่ = null */
export function bankAccountOf(v: unknown): string | null {
  const d = String(v ?? "").replace(/[\s-]/g, "");
  return /^\d{10,15}$/.test(d) ? d : null;
}
/** 1234567890 → 123-4-56789-0 (บัญชี 10 หลัก) · ยาวกว่านั้นแบ่งทีละ 4 */
export const showAccount = (d: string) => (d.length === 10 ? `${d.slice(0, 3)}-${d[3]}-${d.slice(4, 9)}-${d[9]}` : d.replace(/(\d{4})(?=\d)/g, "$1-"));
/** 0812345678 → 081-234-5678 · เลขบัตร 13 หลัก → 1-2345-67890-12-3 */
export const showPromptPay = (v: string) => {
  const d = v.replace(/\D/g, "");
  return d.length === 10
    ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`
    : d.length === 13
      ? `${d[0]}-${d.slice(1, 5)}-${d.slice(5, 10)}-${d.slice(10, 12)}-${d[12]}`
      : d;
};
