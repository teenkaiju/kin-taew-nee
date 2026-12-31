import type { Env } from "../types.ts";
import type { BankCheck } from "../../shared/slip-bank.ts";
import { newId } from "./auth.ts";

/** เงินที่ร้านต้องคืนเมื่อออเดอร์ถูกยกเลิก = ยอดออเดอร์ + ส่วนที่จ่ายเพิ่มในแชท (เจ้าของสั่ง 30 ธ.ค. 2569)
 * ธนาคารบอกว่าโอนมาไม่ครบ = คืนเท่าที่เข้าจริง · ออเดอร์ฟรี = เฉพาะส่วนที่จ่ายเพิ่ม */
type Due = { id: string; total: number; slip_check?: string | null };
export const refundDue = async (env: Env, o: Due): Promise<number> => cameIn(o) + (await extrasPaid(env, o.id, PAID));
const PAID: PaidStatus[] = ["paid_review", "paid"];
type PaidStatus = "paid" | "paid_review";

/** เงินของออเดอร์ที่เข้าร้านจริง */
function cameIn(o: Due) {
  const b = (JSON.parse(o.slip_check ?? "{}") as { bank?: BankCheck }).bank;
  return b?.state === "bad" && b.amount && b.amount < o.total && b.payee === "match" ? b.amount : o.total;
}

/**
 * เปิดเรื่องคืนเงินตอนยกเลิกออเดอร์ · วางใน batch เดียวกับการเปลี่ยนสถานะ ก่อนคำสั่งเปลี่ยนสถานะ (still = ออเดอร์ยังอยู่สถานะที่อ่านมา)
 * ยอดส่วนเพิ่มนับตอนบันทึก ไม่ใช่ตอนอ่าน: ลูกค้าแนบสลิปหรือร้านยืนยันพร้อมกับที่ยกเลิก ยอดก็ไม่หาย
 * notPaid = เงินออเดอร์ไม่เข้า คืนเฉพาะส่วนเพิ่มที่ร้านยืนยันแล้ว
 */
export function openRefund(env: Env, o: Due, r: { reason: string; t: number; still: string; notPaid?: boolean }) {
  const counted = `status IN (${(r.notPaid ? ["paid"] : PAID).map((s) => `'${s}'`).join(",")})`;
  const sum = `(SELECT COALESCE(SUM(amount), 0) FROM order_extras WHERE order_id = ?2 AND ${counted})`;
  return [
    env.DB.prepare(
      `INSERT OR IGNORE INTO refunds (id, order_id, amount, reason, created_at, updated_at)
       SELECT ?1, ?2, ?3 + ${sum}, ?4, ?5, ?5 WHERE ?3 + ${sum} > 0 AND ${r.still.replace("?", "?2")}`
    ).bind(newId(), o.id, r.notPaid ? 0 : cameIn(o), r.reason, r.t),
    env.DB.prepare(`UPDATE order_extras SET in_refund = ${counted} WHERE order_id = ?1 AND ${r.still.replace("?", "?1")}`).bind(o.id),
  ];
}

/** ยอดส่วนเพิ่มที่ลูกค้าจ่ายแล้ว · paid = ร้านยืนยันว่าเงินเข้า · paid_review = แนบสลิปแล้ว รอร้านเช็ก */
export async function extrasPaid(env: Env, orderId: string, statuses: PaidStatus[]): Promise<number> {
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
/** ออเดอร์ถูกยกเลิกแล้ว และยอดนี้ยังไม่รวมในเรื่องคืนเงิน (ช่อง in_refund ว่าง = ยกเลิกก่อนมีช่องนี้ ดูจากเวลาแนบสลิป) */
export const notInRefund = (r: OpenRefund | null, e: { in_refund: number | null; slip_uploaded_at: number | null }) =>
  e.in_refund != null ? !e.in_refund : !r || (e.slip_uploaded_at ?? 0) > r.created_at;

/** เพิ่มส่วนเพิ่มที่ร้านยืนยันทีหลังเข้าเรื่องคืนเงิน (ไม่มีเรื่อง = เปิดใหม่) */
export function addToRefund(env: Env, orderId: string, amount: number, t: number) {
  return env.DB.prepare(
    `INSERT INTO refunds (id, order_id, amount, reason, created_at, updated_at) VALUES (?, ?, ?, 'จ่ายส่วนเพิ่มหลังออเดอร์ถูกยกเลิก', ?, ?)
     ON CONFLICT(order_id) DO UPDATE SET amount = amount + excluded.amount, updated_at = excluded.updated_at WHERE status IN ('awaiting_info','awaiting_transfer')`
  ).bind(newId(), orderId, amount, t, t);
}
