import type { Env } from "../types.ts";

/** เงินที่ร้านต้องคืนเมื่อออเดอร์ถูกยกเลิก · ออเดอร์ฟรี = ไม่มี ยกเว้นลูกค้าจ่ายส่วนที่ขอเพิ่มในแชทไปแล้ว */
export async function refundDue(env: Env, o: { id: string; total: number }): Promise<number> {
  if (o.total > 0) return o.total;
  const r = await env.DB.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM order_extras WHERE order_id = ? AND status IN ('paid_review', 'paid')")
    .bind(o.id)
    .first<{ n: number }>();
  return r?.n ?? 0;
}
