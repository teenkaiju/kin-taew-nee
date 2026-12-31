/** แป้นใส่จำนวนเงิน (ร้านเก็บเงินเพิ่ม #211) · เก็บเป็นตัวหนังสือที่เห็นบนจอ แปลงเป็นสตางค์ตอนส่ง */
export const PAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"] as const;
export type PadKey = (typeof PAD_KEYS)[number];

/** กดแป้น 1 ครั้ง: ทศนิยมไม่เกิน 2 ตำแหน่ง บาทไม่เกิน 4 หลัก */
export function press(text: string, key: PadKey): string {
  if (key === "back") return text.slice(0, -1);
  const [baht, satang] = text.split(".");
  if (key === ".") return satang === undefined ? `${baht || "0"}.` : text;
  if (satang !== undefined) return satang.length < 2 ? text + key : text;
  if (baht === "0") return key;
  return baht.length < 4 ? text + key : text;
}

/** สตางค์จำนวนเต็ม · คิดจากตัวหนังสือ ไม่คูณทศนิยม */
export function satangOf(text: string): number {
  const [baht, satang = ""] = text.split(".");
  return Number(baht || 0) * 100 + Number(satang.padEnd(2, "0"));
}
