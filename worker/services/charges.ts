/**
 * ร้านเก็บเงินเพิ่มในแชทด้วย QR (#211) · ใช้แถว order_extras เดียวกับขอเพิ่มเมนู (asked_by = shop · items ว่าง)
 * ร้านขอ = accepted (รอลูกค้าจ่าย) → แนบสลิป paid_review → ร้านยืนยัน paid · ลูกค้าไม่จ่าย = rejected · ร้านยกเลิก = cancelled
 * QR สลิป และการยืนยันเงินใช้คำสั่งเดิมใน routes/chat-cards.ts · เงินเข้าพร้อมเพย์ของร้านโดยตรง
 */
import type { Context } from "hono";
import type { AppEnv, Env, Order, Shop } from "../types.ts";
import { EXTRA_OK, MAX_OPEN_EXTRAS, bahtText, chatInsert, type ExtraRow } from "../routes/chat-cards.ts";
import { newId, now } from "./auth.ts";
import { notify } from "./notify.ts";
import { orderStillIn } from "./orders.ts";
import { notifyShopTeam } from "./staff.ts";

/** เพดานต่อครั้ง (สตางค์) · เจ้าของเลือก 500฿ */
export const CHARGE_MAX = 50000;
export const CHARGE_MIN = 100;
/** ยอดเดิมจากอีกเครื่องหรือกดซ้ำภายในเวลานี้ (วินาที) = คำขอเดียวกัน */
const SAME_SEC = 10;

/** ร้านขอเก็บเพิ่มในออเดอร์นี้ได้ไหม · จ่ายที่ร้านหรือเป๋าตัง และร้านที่ไม่มีพร้อมเพย์ = ไม่ได้ */
export const canCharge = (order: Pick<Order, "status" | "pay_method">, shop: Pick<Shop, "promptpay_id">) =>
  EXTRA_OK.includes(order.status) && order.pay_method !== "payshop" && !!shop.promptpay_id;

export async function askCharge(env: Env, order: Order, x: { amount: number; note: string; by: string }) {
  const t = now();
  const id = newId();
  // ตรวจสถานะ จำนวนคำขอที่ค้าง และการกดซ้ำในคำสั่งเดียวกับที่บันทึก: สองเครื่องกดพร้อมกันได้คำขอเดียว
  const r = await env.DB.prepare(
    `INSERT INTO order_extras (id, order_id, items, note, amount, status, asked_by, created_at, updated_at)
     SELECT ?1, ?2, '[]', ?3, ?4, 'accepted', 'shop', ?5, ?5 WHERE ${orderStillIn(...EXTRA_OK).replace("?", "?2")}
       AND (SELECT COUNT(*) FROM order_extras WHERE order_id = ?2 AND status IN ('pending','accepted','paid_review')) < ${MAX_OPEN_EXTRAS}
       AND NOT EXISTS (SELECT 1 FROM order_extras WHERE order_id = ?2 AND asked_by = 'shop' AND amount = ?4 AND note = ?3 AND status = 'accepted' AND created_at > ?5 - ${SAME_SEC})`
  )
    .bind(id, order.id, x.note, x.amount, t)
    .run();
  if (!r.meta.changes) return null;
  // kind ใหม่: แอปที่ยังไม่รู้จักแสดง body เป็นข้อความอ่านรู้เรื่อง
  const body = `ขอเก็บเงินเพิ่ม ${bahtText(x.amount)}฿${x.note ? `: ${x.note}` : ""}`;
  await env.DB.batch([
    await chatInsert(env, order.id, "shop", "charge", body, { extra_id: id }, t, undefined, x.by),
    env.DB.prepare("UPDATE orders SET chat_seen_shop = ? WHERE id = ?").bind(t, order.id),
  ]);
  return { id, body };
}

/** ลูกค้าไม่จ่าย หรือร้านยกเลิก · แนบสลิปแล้วรอร้านเช็กอยู่ = ไม่ได้ทั้งคู่ */
export async function dropCharge(c: Context<AppEnv>, found: { order: Order; shop: Shop; role: string }, ex: ExtraRow) {
  const { order, shop } = found;
  const mine = found.role === "customer";
  const status = mine ? "rejected" : "cancelled";
  const t = now();
  const r = await c.env.DB.prepare("UPDATE order_extras SET status = ?, updated_at = ? WHERE id = ? AND status = 'accepted'").bind(status, t, ex.id).run();
  if (!r.meta.changes) return c.json({ error: ex.status === "paid_review" ? "ลูกค้าแนบสลิปแล้ว ยกเลิกไม่ได้" : "ยกเลิกคำขอนี้ไม่ได้แล้ว" }, 409);
  const money = bahtText(ex.amount);
  const text = mine ? `ไม่จ่ายเงินเพิ่ม ${money}฿` : `ร้านยกเลิกการเก็บเงินเพิ่ม ${money}฿`;
  await (
    await chatInsert(c.env, order.id, mine ? "customer" : "shop", "extra_update", text, { extra_id: ex.id, status }, t, undefined, mine ? null : c.var.user!.id)
  ).run();
  c.executionCtx.waitUntil(
    mine
      ? notifyShopTeam(c.env, shop, {
          kind: "chat",
          title: [`#${order.code} ลูกค้าไม่จ่ายเงินเพิ่ม`, `#${order.code} declined the extra payment`],
          body: [`${money}฿ ออเดอร์เดิมทำต่อตามปกติ`, `${money}฿ · the order itself goes on as usual`],
          url: `/shop?chat=${order.id}`,
        })
      : notify(c.env, order.customer_id, {
          kind: "chat",
          title: [shop.name, shop.name],
          body: [text, `The shop cancelled the extra ${money}฿ request. No need to pay`],
          url: `/o/${order.id}?chat=1`,
        })
  );
  return c.json({ ok: true, status });
}
