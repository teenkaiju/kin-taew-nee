import type { Env } from "../types.ts";
import type { BankCheck } from "../../shared/slip-bank.ts";

/** เงินที่ร้านต้องคืนเมื่อออเดอร์ถูกยกเลิก · ธนาคารบอกว่าโอนมาไม่ครบ = คืนเท่าที่เข้าจริง
 * ออเดอร์ฟรี = ไม่มี ยกเว้นลูกค้าจ่ายส่วนที่ขอเพิ่มในแชทไปแล้ว */
export async function refundDue(env: Env, o: { id: string; total: number; slip_check?: string | null }): Promise<number> {
  if (o.total > 0) {
    const b = (JSON.parse(o.slip_check ?? "{}") as { bank?: BankCheck }).bank;
    const short = b?.state === "bad" && b.amount && b.amount < o.total && b.payee === "match";
    return short ? b.amount! : o.total;
  }
  const r = await env.DB.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM order_extras WHERE order_id = ? AND status IN ('paid_review', 'paid')")
    .bind(o.id)
    .first<{ n: number }>();
  return r?.n ?? 0;
}
