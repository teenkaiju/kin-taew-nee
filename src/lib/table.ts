/** กินที่ร้านเป็นรอบ: จำโต๊ะที่นั่งอยู่ในเครื่อง (4 ชม.) ให้ออเดอร์รอบถัดไปรวมเป็นโต๊ะเดียวกัน · "ออกจากโต๊ะ" ล้างทิ้ง */
export type TableSession = { sid: string; label: string; since: number };

const KEY = (shopId: string) => `ktn.table.${shopId}`;
const TTL = 4 * 3600 * 1000;

export function getTable(shopId: string): TableSession | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY(shopId)) ?? "null") as TableSession | null;
    if (!v || Date.now() - v.since > TTL) return null;
    return v;
  } catch {
    return null;
  }
}

/** ใช้รอบโต๊ะเดิมถ้ามี (อัปเดตเลขโต๊ะ) ไม่มีก็เริ่มใหม่ */
export function seatTable(shopId: string, label: string): TableSession {
  const cur = getTable(shopId);
  const next = cur ? { ...cur, label } : { sid: crypto.randomUUID(), label, since: Date.now() };
  try {
    localStorage.setItem(KEY(shopId), JSON.stringify(next));
  } catch {
    /* โหมดส่วนตัว: สั่งได้ปกติ แค่ไม่รวมรอบ */
  }
  return next;
}

export function leaveTable(shopId: string) {
  try {
    localStorage.removeItem(KEY(shopId));
  } catch {
    /* ไม่มีอะไรต้องทำ */
  }
}

/** สแกน QR ติดโต๊ะ: โต๊ะเดิม = ใช้รอบเดิม (สั่งเพิ่ม) · โต๊ะใหม่ = เริ่มรอบใหม่ ไม่ปนกับโต๊ะก่อน */
export function scanTable(shopId: string, label: string): TableSession {
  const cur = getTable(shopId);
  if (cur && cur.label !== label) leaveTable(shopId);
  return seatTable(shopId, label);
}
