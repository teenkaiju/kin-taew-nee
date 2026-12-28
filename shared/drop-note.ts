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
