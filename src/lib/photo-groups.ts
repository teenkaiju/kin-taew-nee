/** รูปติดกันของคนเดียวกันในแชท = แถวเดียว (docs/CHAT-UI.md ข้อ 7) · แอปรุ่นเก่าส่งทีละรูปก็รวมให้เหมือนกัน */
type Row = { mine: boolean; kind?: string; created_at: number };

/** ห่างจากรูปก่อนหน้าไม่เกินนี้ถือว่าส่งมาด้วยกัน (วินาที) */
export const PHOTO_GAP = 60;

/** จำนวนรูปตั้งแต่ตำแหน่ง i ที่อยู่แถวเดียวกัน (ไม่ใช่รูป = 0) */
export function photoRun<T extends Row>(list: readonly (T | undefined)[], i: number, who: (m: T) => string = () => ""): number {
  const first = list[i];
  if (first?.kind !== "image") return 0;
  let n = i + 1;
  for (; n < list.length; n++) {
    const [a, b] = [list[n - 1]!, list[n]];
    if (b?.kind !== "image" || b.mine !== a.mine || who(b) !== who(a) || b.created_at - a.created_at > PHOTO_GAP) break;
    if (new Date(a.created_at * 1000).toDateString() !== new Date(b.created_at * 1000).toDateString()) break;
  }
  return n - i;
}

/** ย่อให้พอดีกรอบโดยไม่ตัดรูปและไม่ขยายเกินจริง */
export function fitBox(w: number, h: number, maxW = 180, maxH = 160) {
  const k = Math.min(1, maxW / w, maxH / h);
  return { w: Math.max(44, Math.round(w * k)), h: Math.max(44, Math.round(h * k)) };
}
