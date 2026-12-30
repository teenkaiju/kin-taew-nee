import type { Env } from "../types.ts";
import type { BankCheck } from "../../shared/slip-bank.ts";
import { newId } from "./auth.ts";

/** เงินที่ร้านต้องคืนเมื่อออเดอร์ถูกยกเลิก = ยอดออเดอร์ + ส่วนที่จ่ายเพิ่มในแชท (เจ้าของสั่ง 30 ธ.ค. 2569)
 * ธนาคารบอกว่าโอนมาไม่ครบ = คืนเท่าที่เข้าจริง · ออเดอร์ฟรี = เฉพาะส่วนที่จ่ายเพิ่ม */
export async function refundDue(env: Env, o: { id: string; total: number; slip_check?: string | null }): Promise<number> {
  const b = (JSON.parse(o.slip_check ?? "{}") as { bank?: BankCheck }).bank;
  const short = b?.state === "bad" && b.amount && b.amount < o.total && b.payee === "match";
  return (short ? b.amount! : o.total) + (await extrasPaid(env, o.id, ["paid_review", "paid"]));
}

/** ยอดส่วนเพิ่มที่ลูกค้าจ่ายแล้ว · paid = ร้านยืนยันว่าเงินเข้า · paid_review = แนบสลิปแล้ว รอร้านเช็ก */
export async function extrasPaid(env: Env, orderId: string, statuses: ("paid" | "paid_review")[]): Promise<number> {
  const r = await env.DB.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM order_extras WHERE order_id = ? AND status IN (SELECT value FROM json_each(?))")
    .bind(orderId, JSON.stringify(statuses))
    .first<{ n: number }>();
  return r?.n ?? 0;
}

type OpenRefund = { status: string; created_at: number };
export const refundOf = (env: Env, orderId: string) =>
  env.DB.prepare("SELECT status, created_at FROM refunds WHERE order_id = ?").bind(orderId).first<OpenRefund>();
/** ร้านยังไม่ได้โอนคืน = เพิ่มยอดในเรื่องเดิมได้ */
export const canAddToRefund = (r: OpenRefund | null) => !r || ["awaiting_info", "awaiting_transfer"].includes(r.status);
/** แนบสลิปส่วนเพิ่มหลังออเดอร์ถูกยกเลิก: ยอดนี้ยังไม่รวมในเรื่องคืนเงิน */
export const paidAfterCancel = (r: OpenRefund | null, slipAt: number | null) => !r || (slipAt ?? 0) > r.created_at;

/** เพิ่มส่วนเพิ่มที่ร้านยืนยันทีหลังเข้าเรื่องคืนเงิน (ไม่มีเรื่อง = เปิดใหม่) */
export function addToRefund(env: Env, orderId: string, amount: number, t: number) {
  return env.DB.prepare(
    `INSERT INTO refunds (id, order_id, amount, reason, created_at, updated_at) VALUES (?, ?, ?, 'จ่ายส่วนเพิ่มหลังออเดอร์ถูกยกเลิก', ?, ?)
     ON CONFLICT(order_id) DO UPDATE SET amount = amount + excluded.amount, updated_at = excluded.updated_at WHERE status IN ('awaiting_info','awaiting_transfer')`
  ).bind(newId(), orderId, amount, t, t);
}
