/**
 * ตัวอักษรแรกสำหรับวงกลมแทนรูป: ข้ามสระหน้า (เ แ โ ใ ไ) เครื่องหมายและช่องว่าง ให้ได้พยัญชนะ เช่น "เจ" → "จ"
 * ชื่อที่ไม่มีตัวอักษรเลย = fallback
 */
export function initialOf(name: string | null | undefined, fallback = "?"): string {
  return /[ก-ฮA-Za-z0-9]/.exec(name ?? "")?.[0].toUpperCase() ?? fallback;
}
