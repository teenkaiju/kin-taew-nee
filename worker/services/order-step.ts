/**
 * ร้านกดเลื่อนสถานะแล้วย้อนกลับได้ 10 วินาที (#214)
 * - กดแล้วยังไม่แตะ orders: เก็บไว้ใน order_steps · ลูกค้า ยอดขาย ใบเสร็จ และแจ้งเตือน จึงยังเป็นของเดิมทุกที่ · ร้านเห็นสถานะใหม่ (asShopSees)
 * - ครบเวลา: นาฬิกาอยู่ที่ห้องแชทของออเดอร์ (worker/do/chat-room.ts) ร้านปิดแอปไปก็ยังแจ้งลูกค้า · cron เก็บที่หลุด
 * - ย้อนกลับกับครบเวลาแย่งแถวเดียวกันใน order_steps: ใครได้ก่อนชนะคนเดียว
 * - แอปรุ่นเก่าไม่ส่ง undo = เปลี่ยนทันทีเหมือนเดิม
 */
import type { Env, Order } from "../types.ts";
import { newId, now } from "./auth.ts";
import { chatSignal } from "../lib/chat-signal.ts";
import { shopChanged } from "./live-room.ts";
import { syncLive } from "./live.ts";
import { notify, statusNote } from "./notify.ts";
import { orderStillIn } from "./orders.ts";
import { notifyNearQueue } from "./queue.ts";
import { learnPayee } from "./slip-memory.ts";

export const UNDO_MS = 10_000;
/** ย้อนได้เฉพาะ รับออเดอร์ พร้อมรับ ออกไปส่ง เสิร์ฟ · ส่งถึงและจบออเดอร์ย้อนไม่ได้ */
export const CAN_UNDO: readonly string[] = ["preparing", "ready", "delivering", "served"];

type Status = Order["status"];
export type Step = { order_id: string; id: string; from_status: Status; to_status: Status; pressed_at: number; due_at: number };

/** เวลาที่บันทึกไปกับสถานะใหม่: รับออเดอร์ = เงินเข้า · อย่างอื่น = อาหารเสร็จ (ใช้คำนวณนาทีต่อออเดอร์) */
const stamp = (to: Status) => (to === "preparing" ? "paid_at = ?" : "ready_at = COALESCE(ready_at, ?)");

/** ออเดอร์แบบที่ร้านเห็นระหว่างรอครบเวลา */
export const applyStep = <T extends Pick<Order, "status" | "paid_at" | "ready_at">>(
  o: T,
  s: Pick<Step, "from_status" | "to_status" | "pressed_at"> | null
): T =>
  !s || s.from_status !== o.status
    ? o
    : { ...o, status: s.to_status, ...(s.to_status === "preparing" ? { paid_at: s.pressed_at } : { ready_at: o.ready_at ?? s.pressed_at }) };

export const stepOf = (env: Env, orderId: string) => env.DB.prepare("SELECT * FROM order_steps WHERE order_id = ?").bind(orderId).first<Step>();
export const asShopSees = async (env: Env, o: Order) => applyStep(o, await stepOf(env, o.id));

/** เปลี่ยนสถานะทันที · false = มีคนเปลี่ยนไปก่อน */
export async function moveOrder(env: Env, o: Order, to: Status, t = now()) {
  // ส่งถึงไม่มีเวลาของตัวเอง (อาหารเสร็จนับตอนออกไปส่งแล้ว)
  const at = CAN_UNDO.includes(to);
  const r = await env.DB.prepare(`UPDATE orders SET status = ?, updated_at = ?${at ? `, ${stamp(to)}` : ""} WHERE id = ? AND status = ?`)
    .bind(...(at ? [to, t, t] : [to, t]), o.id, o.status)
    .run();
  return r.meta.changes > 0;
}

/** เรื่องที่ทำหลังสถานะเปลี่ยนจริงเท่านั้น */
export async function moved(env: Env, o: Order, to: Status) {
  const t = now();
  const note = statusNote(to, o.code, o.id);
  await Promise.all([
    note && notify(env, o.customer_id, note),
    syncLive(env, o.shop_id, t),
    // ธนาคารเทียบชื่อผู้รับไม่ได้ แต่ร้านยืนยันว่าเงินเข้า: จำไว้ใช้ครั้งหน้า · อย่างอื่น = คิวขยับ แจ้งคนที่ใกล้ถึงคิว
    to === "preparing" ? learnPayee(env, o.shop_id, JSON.parse(o.slip_check ?? "null"), o.customer_id) : notifyNearQueue(env, o.shop_id, t),
  ]);
}

/**
 * พักไว้ 10 วินาที · null = มีคนเปลี่ยนไปก่อน
 * ตั้งเวลาไม่ได้ (ไม่มีห้องแชท) = เปลี่ยนเลย ดีกว่าลูกค้าไม่ได้รับแจ้ง (undo เป็น null)
 */
export async function holdStep(
  env: Env,
  o: Order,
  to: Status
): Promise<{ undo: { id: string; from: Status; to: Status; left_ms: number } | null; after?: Promise<unknown> } | null> {
  const step: Step = { order_id: o.id, id: newId(), from_status: o.status, to_status: to, pressed_at: now(), due_at: Date.now() + UNDO_MS };
  const [, put] = await env.DB.batch([
    // ของเก่าที่ออเดอร์เปลี่ยนไปทางอื่นแล้ว (ลูกค้ายกเลิกระหว่างรอ)
    env.DB.prepare("DELETE FROM order_steps WHERE order_id = ? AND from_status <> ?").bind(o.id, o.status),
    env.DB.prepare(
      `INSERT INTO order_steps (order_id, id, from_status, to_status, pressed_at, due_at) SELECT ?, ?, ?, ?, ?, ? WHERE ${orderStillIn(o.status)}
       ON CONFLICT(order_id) DO NOTHING`
    ).bind(step.order_id, step.id, step.from_status, step.to_status, step.pressed_at, step.due_at, o.id),
  ]);
  if (!put.meta.changes) return null;
  try {
    if (!env.CHAT) throw new Error("no room");
    await env.CHAT.get(env.CHAT.idFromName(o.id)).later(step);
  } catch (e) {
    console.log("order-step timer", String(e));
    const done = await finishStep(env, step);
    return done ? { undo: null, after: done.after } : null;
  }
  return { undo: { id: step.id, from: o.status, to, left_ms: UNDO_MS } };
}

/** ครบเวลา หรือร้านไปขั้นถัดไปก่อน: เปลี่ยนสถานะจริง · null = ถูกย้อนหรือออเดอร์เปลี่ยนไปทางอื่นแล้ว · เรียกซ้ำได้ */
export async function finishStep(env: Env, s: Pick<Step, "order_id" | "id">): Promise<{ order: Order; after: Promise<unknown> } | null> {
  const [step, order] = await Promise.all([stepOf(env, s.order_id), env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(s.order_id).first<Order>()]);
  if (!order || step?.id !== s.id) return null;
  const { from_status: from, to_status: to, pressed_at } = step;
  const [set] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE orders SET status = ?, updated_at = ?, ${stamp(to)} WHERE id = ? AND status = ? AND EXISTS (SELECT 1 FROM order_steps WHERE order_id = ? AND id = ?)`
    ).bind(to, now(), pressed_at, order.id, from, order.id, s.id),
    env.DB.prepare("DELETE FROM order_steps WHERE order_id = ? AND id = ?").bind(order.id, s.id),
  ]);
  if (!set.meta.changes) return null;
  return { order: applyStep(order, step), after: moved(env, order, to) };
}

/** ย้อนกลับ · false = แจ้งลูกค้าไปแล้ว */
export async function undoStep(env: Env, orderId: string, id: string) {
  const r = await env.DB.prepare("DELETE FROM order_steps WHERE order_id = ? AND id = ?").bind(orderId, id).run();
  return r.meta.changes > 0;
}

/** ร้านทำอย่างอื่นต่อก่อนครบเวลา: แจ้งขั้นแรกทันที แล้วคืนออเดอร์ที่เป็นปัจจุบัน */
export async function settleStep(env: Env, o: Order): Promise<{ order: Order; after?: Promise<unknown> }> {
  const step = await stepOf(env, o.id);
  const done = step && (await finishStep(env, step));
  if (done) return done;
  if (!step) return { order: o };
  // อีกเครื่องหรือนาฬิกาทำไปก่อน
  return { order: (await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(o.id).first<Order>()) ?? o };
}

/** นาฬิกาครบ (เรียกจากห้องแชทของออเดอร์): บอกทุกเครื่องของร้านด้วย · ห้องของออเดอร์บอกเอง */
export async function stepDue(env: Env, s: Pick<Step, "order_id" | "id">) {
  const done = await finishStep(env, s);
  if (!done) return false;
  await Promise.all([done.after, shopChanged(env, done.order.shop_id)]);
  return true;
}

/** cron: นาฬิกาหลุด (เช่น เพิ่งอัปเดตระบบ) ลูกค้ายังต้องได้รับแจ้ง */
export async function sweepSteps(env: Env, ms = Date.now()) {
  const { results } = await env.DB.prepare("SELECT order_id, id FROM order_steps WHERE due_at < ? LIMIT 100")
    .bind(ms - UNDO_MS)
    .all<Step>();
  for (const s of results) if (await stepDue(env, s)) await chatSignal(env, s.order_id, { t: "changed" });
  return results.length;
}
