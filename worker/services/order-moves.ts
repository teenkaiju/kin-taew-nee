/**
 * เปลี่ยนสถานะออเดอร์ทุกทาง (ร้านรับ ไปขั้นต่อไป ปฏิเสธ · ลูกค้ายกเลิก แจ้งจ่าย ได้รับอาหาร) และเรื่องเงินที่ตามมา
 * routes ตรวจสิทธิ์และแจ้งเตือน ไฟล์นี้บันทึกอย่างเดียว · ทุกตัวบันทึกเฉพาะเมื่อออเดอร์ยังอยู่สถานะที่อ่านมา
 * false / moved: false = มีคนเปลี่ยนไปก่อน ไม่มีอะไรถูกบันทึก (ตอบ ORDER_MOVED)
 */
import type { Env, Order, Shop } from "../types.ts";
import { newId } from "./auth.ts";
import { chargeAdOrder } from "./ads.ts";
import { countCleanOrder, CUSTOMER_CAN_COMPLETE, orderStillIn, statusIn, unpaidCaseSql } from "./orders.ts";
import { bumpQueue, QUEUE_LAST } from "./queue.ts";
import { openRefund, refundDue } from "./refund-due.ts";
import { bkkDay } from "../lib/bkk-time.ts";

/** ร้านแจ้งผิดบ่อยเท่านี้ = ไม่ตั้งธงลูกค้าทันที รอแอดมินตรวจก่อน */
const FALSE_REPORTS_MAX = 3;

/** ร้านจบออเดอร์: นับออเดอร์สำเร็จและคิดค่าโฆษณา (ขั้นก่อนหน้านั้นอยู่ใน order-step.ts เพราะย้อนกลับได้) */
export async function completeByShop(env: Env, o: Order, t: number): Promise<boolean> {
  const r = await env.DB.prepare("UPDATE orders SET status = 'completed', updated_at = ? WHERE id = ? AND status = ?").bind(t, o.id, o.status).run();
  if (!r.meta.changes) return false;
  await countCleanOrder(env, o.customer_id).run();
  // ออเดอร์จากการ์ดโฆษณาสำเร็จ → คิดค่าโฆษณา
  if (o.from_ad) await chargeAdOrder(env, o.id);
  return true;
}

/** ทีมงานตรวจแล้วว่าเงินเข้าร้าน (orders ที่กำลังแก้) */
const moneyConfirmed = `COALESCE(${unpaidCaseSql("orders.id")}, '') = 'resolved_ok'`;
/** ทีมงานตัดสินแล้วว่าเงินเข้า = ร้านแจ้ง "ไม่พบเงินเข้า" ไม่ได้อีก */
export async function moneyWasConfirmed(env: Env, o: Order): Promise<boolean> {
  return Boolean(await env.DB.prepare(`SELECT 1 FROM orders WHERE id = ? AND ${moneyConfirmed}`).bind(o.id).first());
}

const caseStatement = (env: Env, shop: Shop, o: Order, note: string | null, t: number, still: string, bind: string[]) =>
  env.DB.prepare(
    `INSERT OR IGNORE INTO disputes (id, kind, order_id, shop_id, customer_id, note, created_at) SELECT ?, 'payment_not_received', ?, ?, ?, ?, ? WHERE ${still}`
  ).bind(newId(), o.id, shop.id, o.customer_id, note, t, ...bind);

/** ตั้งธงลูกค้าเฉพาะตอนเรื่องเงินไม่เข้าของออเดอร์นี้ยังเปิดอยู่ ไม่ตั้งซ้ำจากเรื่องที่ทีมงานปิดแล้ว · ร้านแจ้งผิดบ่อย = ไม่ตั้ง */
const flagStatements = (env: Env, shop: Shop, o: Order, still: string, bind: string[]) =>
  (shop.false_reports ?? 0) < FALSE_REPORTS_MAX
    ? [
        env.DB.prepare(`UPDATE users SET verify_mode = 1, clean_orders_since_flag = 0 WHERE id = ? AND ${unpaidCaseSql("?")} = 'open' AND ${still}`).bind(
          o.customer_id,
          o.id,
          ...bind
        ),
      ]
    : [];

/** ร้านแจ้งว่าเงินไม่เข้าหลังยืนยันไปแล้ว · opened = เปิดเรื่องใหม่ (กดซ้ำ = เรื่องเดิม) · closed = ทีมงานปิดเรื่องแล้ว ไม่มีอะไรเปลี่ยน */
export async function reportNotPaid(env: Env, shop: Shop, o: Order, note: string | null, t: number): Promise<{ opened: boolean; closed: boolean }> {
  const res = await env.DB.batch<{ status: string }>([
    caseStatement(env, shop, o, note, t, "1", []),
    ...flagStatements(env, shop, o, "1", []),
    // อ่านสถานะเรื่องในชุดเดียวกัน เผื่อทีมงานปิดพอดีตอนกด
    env.DB.prepare(`SELECT ${unpaidCaseSql("?")} AS status`).bind(o.id),
  ]);
  return { opened: res[0]!.meta.changes > 0, closed: res.at(-1)!.results[0]?.status !== "open" };
}

/** ร้านปฏิเสธหรือยกเลิก · notPaid = ไม่พบเงินเข้า (ไม่คืนเงิน เปิดเรื่องให้แอดมิน) · soldOut = เมนูที่ปิดขายไปพร้อมกัน */
export async function rejectOrder(
  env: Env,
  shop: Shop,
  o: Order,
  { reason, notPaid, soldOut }: { reason: string; notPaid: boolean; soldOut: string[] },
  t: number
): Promise<{ moved: boolean; disputeOpened: boolean }> {
  // ทุกคำสั่งในชุดทำเมื่อออเดอร์ยังอยู่สถานะที่อ่านมาเท่านั้น · เปลี่ยนสถานะเป็นคำสั่งสุดท้าย
  // ไม่พบเงินเข้า: ทีมงานต้องยังไม่ได้ตัดสินว่าเงินเข้าด้วย
  const undecided = notPaid ? ` AND NOT ${moneyConfirmed}` : "";
  const still = `EXISTS (SELECT 1 FROM orders WHERE id = ? AND ${statusIn([o.status])}${undecided})`;
  const res = await env.DB.batch([
    ...(notPaid ? [caseStatement(env, shop, o, reason, t, still, [o.id]), ...flagStatements(env, shop, o, still, [o.id])] : []),
    // เปิดเรื่องคืนเงิน (ร้านโอนคืนเอง เริ่มนับ 24 ชม. เมื่อลูกค้าส่งบัญชี) · เงินออเดอร์ไม่เข้า = คืนเฉพาะส่วนเพิ่มที่ร้านยืนยันแล้ว
    ...openRefund(env, o, { reason, t, still, notPaid }),
    ...(soldOut.length
      ? [
          env.DB.prepare(`UPDATE menu_items SET available = 0 WHERE shop_id = ? AND id IN (${soldOut.map(() => "?").join(",")}) AND ${still}`).bind(
            shop.id,
            ...soldOut,
            o.id
          ),
        ]
      : []),
    env.DB.prepare(`UPDATE orders SET status = 'rejected', reject_reason = ?, updated_at = ? WHERE id = ? AND status = ?${undecided}`).bind(
      reason,
      t,
      o.id,
      o.status
    ),
  ]);
  return { moved: res.at(-1)!.meta.changes > 0, disputeOpened: notPaid && res[0]!.meta.changes > 0 };
}

const cancelStatement = (env: Env, o: Order, reason: string | null, t: number) =>
  env.DB.prepare("UPDATE orders SET status = 'cancelled', cancel_reason = ?, updated_at = ? WHERE id = ? AND status = ?").bind(reason, t, o.id, o.status);

/** ลูกค้ายกเลิกก่อนจ่าย */
export async function cancelUnpaid(env: Env, o: Order, reason: string | null, t: number): Promise<boolean> {
  return (await cancelStatement(env, o, reason, t).run()).meta.changes > 0;
}

/** ลูกค้ายกเลิกหลังแนบสลิป ก่อนร้านรับ: ร้านโอนคืนเต็ม · due = ยอดที่ต้องคืน (0 = ออเดอร์ฟรี) */
export async function cancelPaid(env: Env, o: Order, reason: string | null, t: number): Promise<{ moved: boolean; due: number }> {
  const why = `ลูกค้ายกเลิกก่อนร้านรับ${reason ? `: ${reason}` : ""}`;
  const res = await env.DB.batch([...openRefund(env, o, { reason: why, t, still: orderStillIn(o.status) }), cancelStatement(env, o, reason, t)]);
  const moved = res.at(-1)!.meta.changes > 0;
  return { moved, due: moved ? await refundDue(env, o) : 0 };
}

/** ลูกค้ากดได้รับอาหารแล้ว: จบออเดอร์ และคิดค่าโฆษณาเหมือนตอนร้านกดจบ */
export async function completeByCustomer(env: Env, o: Order, t: number): Promise<boolean> {
  const [, done] = await env.DB.batch([
    countCleanOrder(env, o.customer_id, { order: o.id, in: CUSTOMER_CAN_COMPLETE }),
    env.DB.prepare(`UPDATE orders SET status = 'completed', updated_at = ? WHERE id = ? AND ${statusIn(CUSTOMER_CAN_COMPLETE)}`).bind(t, o.id),
  ]);
  if (!done!.meta.changes) return false;
  if (o.from_ad) await chargeAdOrder(env, o.id);
  return true;
}

/** ลูกค้าแจ้งว่าจ่ายกับร้านโดยตรงแล้ว: เข้าคิว รอร้านเช็กยอดแล้วยืนยัน */
export async function claimPaidAtShop(env: Env, o: Order, t: number): Promise<boolean> {
  const check = { pay_method: "payshop", needs_shop_confirm: true, minutes_since_order: Math.round((t - o.created_at) / 60) };
  const res = await env.DB.batch([
    ...(o.queue_no == null ? [bumpQueue(env, o.shop_id, t, { order: o.id, in: ["pending_payment"] })] : []),
    env.DB.prepare(
      `UPDATE orders SET status = 'slip_review', paid_claimed_at = ?, slip_check = ?, updated_at = ?,
       queue_no = COALESCE(queue_no, ${QUEUE_LAST}) WHERE id = ? AND status = 'pending_payment'`
    ).bind(t, JSON.stringify(check), t, o.shop_id, bkkDay(t), o.id),
  ]);
  return res.at(-1)!.meta.changes > 0;
}
