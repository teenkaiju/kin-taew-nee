import type { Receipt } from "../../shared/receipt.ts";
import type { Env, Order } from "../types.ts";
import { placedAt } from "../lib/chat-extras.ts";
import { ids } from "./pick.ts";
import type { Refund } from "./refunds.ts";

type OrderFields = Pick<Order, "id" | "status" | "total" | "paid_at" | "slip_uploaded_at" | "created_at" | "reject_reason"> &
  Partial<Pick<Order, "paid_claimed_at" | "cancel_reason">>;
export type ReceiptExtra = {
  items: string;
  amount: number;
  status: string;
  slip_uploaded_at: number | null;
  /** ร้านเก็บเงินเพิ่มด้วย QR: ไม่มีรายการเมนู มีแต่เรื่องที่ร้านเขียน (ไม่บังคับ) */
  note?: string | null;
  asked_by?: string;
  /** 1 = อยู่ในยอดคืนแล้ว · 0 = ไม่อยู่ · ว่าง = ยกเลิกก่อนมีช่องนี้ */
  in_refund?: number | null;
};
export type ReceiptRefund = Pick<Refund, "amount" | "status" | "created_at" | "updated_at">;

const CANCELLED = ["cancelled", "rejected"];
const sum = (list: ReceiptExtra[]) => list.reduce((n, e) => n + e.amount, 0);

/** null = ยังไม่มีใบเสร็จ (ร้านยังไม่ยืนยันเงิน หรือเงินไม่เข้า) */
export function receiptOf(o: OrderFields, extras: ReceiptExtra[], refund: ReceiptRefund | null): Receipt | null {
  const sure = extras.filter((e) => e.status === "paid");
  const base = { paid_at: placedAt(o as Order) ?? o.paid_at ?? o.created_at, cancelled_by: null, reason: null, refund_amount: null, refunded_at: null };
  if (!CANCELLED.includes(o.status)) {
    if (o.paid_at == null) return null;
    const paid = o.total + sum(sure);
    return { ...base, state: paid ? "paid" : "free", paid, order_paid: o.total, ...linesOf(sure) };
  }
  if (!refund) return null; // ยกเลิกโดยไม่มีเงินให้คืน = ไม่เคยได้รับเงิน
  // ลูกค้ายกเลิกก่อนร้านเช็กเงิน: ยังไม่รู้ว่าเงินเข้าจริง จนกว่าร้านจะโอนคืน
  if (o.status === "cancelled" && o.paid_at == null && ["awaiting_info", "awaiting_transfer"].includes(refund.status)) return null;
  // ร้านไม่พบเงินออเดอร์: ยอดคืนมีแค่ส่วนเพิ่มที่ร้านยืนยันว่าเข้าแล้ว
  const onlyExtras = o.total > 0 && refund.amount !== o.total && refund.amount <= sum(sure);
  const counted = onlyExtras
    ? sure
    : extras.filter(
        (e) => e.status === "paid" || (e.status === "paid_review" && (e.in_refund != null ? e.in_refund === 1 : (e.slip_uploaded_at ?? 0) <= refund.created_at))
      );
  // เรื่องคืนเงินเก่าคืนแค่ยอดออเดอร์ ไม่รวมส่วนเพิ่ม · น้อยกว่ายอดออเดอร์ = ธนาคารยืนยันว่าโอนมาไม่ครบ
  const order_paid = onlyExtras
    ? 0
    : refund.amount === o.total
      ? o.total
      : Math.max(0, Math.min(o.total, refund.amount - sum(counted.filter((e) => e.in_refund !== 0))));
  const lines = linesOf(counted);
  const done = refund.status === "done";
  return {
    ...base,
    state: done ? "refunded" : "refunding",
    paid: order_paid + lines.extras_paid,
    order_paid,
    ...lines,
    refund_amount: refund.amount,
    refunded_at: done ? refund.updated_at : null,
    cancelled_by: o.status === "rejected" ? "shop" : "customer",
    reason: (o.status === "rejected" ? o.reject_reason : o.cancel_reason) || null,
  };
}

const linesOf = (list: ReceiptExtra[]) => ({
  extras: list.flatMap((e) =>
    e.asked_by === "shop"
      ? [{ name: e.note || "เก็บเงินเพิ่ม", qty: 1, price: e.amount }]
      : (JSON.parse(e.items) as Receipt["extras"]).map(({ name, qty, price }) => ({ name, qty, price }))
  ),
  extras_paid: sum(list),
});

/** ส่วนเพิ่มของหลายออเดอร์ ทั้งที่อยู่ฐานหลักและในคลัง · คลังล่ม = down (ยอดยังไม่ครบ) */
export async function extrasOf(env: Env, orders: { id: string; archived_at?: number | null }[]) {
  const by = new Map<string, ReceiptExtra[]>();
  const old = orders.filter((o) => o.archived_at).map((o) => o.id);
  const live = orders.filter((o) => !o.archived_at).map((o) => o.id);
  const IN = "IN (SELECT value FROM json_each(?))";
  const [rows, kept] = await Promise.all([
    live.length
      ? env.DB.prepare(
          `SELECT order_id, items, amount, status, slip_uploaded_at, note, asked_by, in_refund FROM order_extras WHERE order_id ${IN} ORDER BY created_at, rowid`
        )
          .bind(ids(live))
          .all<ReceiptExtra & { order_id: string }>()
          .then((r) => r.results)
      : [],
    old.length
      ? env.DB.prepare(`SELECT order_id, json_extract(detail, '$.extras') AS extras FROM order_archive WHERE order_id ${IN}`)
          .bind(ids(old))
          .all<{ order_id: string; extras: string }>()
          .then((r) => r.results)
          .catch((e) => (console.error("archive db failed", e), null))
      : [],
  ]);
  for (const { order_id, ...e } of rows) by.set(order_id, [...(by.get(order_id) ?? []), e]);
  for (const r of kept ?? []) by.set(r.order_id, JSON.parse(r.extras ?? "[]") as ReceiptExtra[]);
  return { by, down: kept === null };
}
