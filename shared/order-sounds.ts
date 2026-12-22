/** กฎว่าเหตุการณ์ไหนมีเสียง (เจ้าของเลือกชุดเสียง 22 ธ.ค. 2569) · แอป iOS/Android เขียนตามกฎเดียวกัน */

/** สลิปค้างตรวจเกินนี้ (วินาที) → เตือนซ้ำในแอปร้าน ตรงกับ Push (worker/services/queue.ts) */
export const WAITING_AFTER = 5 * 60;
export const WAITING_REPEAT = 10 * 60;

/** แอปลูกค้า: สถานะเปลี่ยนแล้วมีเสียงไหม · ร้านรับออเดอร์และกำลังไปส่ง = เงียบ */
export function statusSound(before: string | null | undefined, now: string): "paid" | "ready" | null {
  if (!before || before === now) return null;
  if (["pending_payment", "awaiting_slip"].includes(before)) return ["slip_review", "preparing"].includes(now) ? "paid" : null;
  return now === "ready" || now === "delivered" ? "ready" : null;
}

/** ออเดอร์รอตรวจสลิปที่ถึงเวลาเตือน (ครั้งแรกเมื่อครบ 5 นาที แล้วทุก 10 นาที) */
export function dueReminders(orders: { id: string; since: number }[], reminded: ReadonlyMap<string, number>, now: number): string[] {
  return orders.filter((o) => now - o.since >= WAITING_AFTER && now - (reminded.get(o.id) ?? 0) >= WAITING_REPEAT).map((o) => o.id);
}
