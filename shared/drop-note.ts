/** รายละเอียดจุดส่งเก็บเป็นข้อความเดียว "ชื่อหอ · ชั้น ห้อง หรือจุดสังเกต" (ทุกแอปใช้รูปแบบเดียวกัน) */
const SEP = " · ";
export function splitNote(note: string): { place: string; more: string } {
  const i = note.indexOf(SEP);
  return i < 0 ? { place: note, more: "" } : { place: note.slice(0, i), more: note.slice(i + SEP.length) };
}
/** ระหว่างพิมพ์: เก็บช่องว่างท้ายคำไว้ ไม่งั้นเคาะเว้นวรรคไม่ได้ */
export const joinNote = (place: string, more: string) => (more ? place + SEP + more : place);
/** ก่อนส่งหรือแสดง */
export const tidyNote = (note: string) =>
  note
    .split(SEP)
    .map((x) => x.trim())
    .filter(Boolean)
    .join(SEP);

/** ที่อยู่ที่บันทึก: label = ชื่อเรียกที่เจ้าของเห็นคนเดียว · place = ชื่อที่ร้านเห็น (ไม่มี = แถวเดิม ใช้ label) */
type SavedNames = { label: string; place?: string | null; note?: string | null };
/** ข้อความที่ส่งให้ร้าน ไม่มีชื่อเรียกส่วนตัว */
export const savedNote = (a: SavedNames) => tidyNote(joinNote(a.place || a.label, a.note ?? ""));
/** ค่าในฟอร์ม: ไม่ได้ตั้งชื่อเรียก = ช่องว่าง */
export const savedFields = (a: SavedNames) => ({ nick: a.place && a.place !== a.label ? a.label : "", place: a.place || a.label });
/** ค่าที่บันทึก: ไม่ตั้งชื่อเรียก = ใช้ชื่อสถานที่ */
export const savedBody = (nick: string, place: string) => ({ label: (nick.trim() || place.trim()).slice(0, 40), place: place.trim() });
