/** ชวนร้านเพื่อนมาเปิด — รหัสชวน (ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ) */
/** ตัดตัวที่สับสนง่ายออก (0/O, 1/I/L) */
export const REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const REF_LEN = 6;

/** ทำให้รหัสที่พิมพ์มาเป็นรูปเดียวกัน: ตัวพิมพ์ใหญ่ ไม่มีช่องว่าง/ขีด · ผิดรูปแบบ = null */
export function normalizeRefCode(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.toUpperCase().replace(/[\s-]/g, "");
  if (s.length !== REF_LEN) return null;
  for (const ch of s) if (!REF_ALPHABET.includes(ch)) return null;
  return s;
}

/** สุ่มรหัสใหม่จากไบต์สุ่ม */
export function makeRefCode(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < REF_LEN; i++) s += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  return s;
}
