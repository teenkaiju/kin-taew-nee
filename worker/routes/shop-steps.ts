/** ร้านเลื่อนสถานะออเดอร์ และย้อนกลับภายใน 10 วินาที (#214) · สิทธิ์ตรวจใน staffGuard ของ /shop แล้ว */
import { Hono, type Context } from "hono";
import type { AppEnv, Order } from "../types.ts";
import { now } from "../services/auth.ts";
import { chargeAdOrder } from "../services/ads.ts";
import { onPlatformOrderCompleted } from "../services/invite.ts";
import { NEXT_STATUS, ORDER_MOVED, countCleanOrder } from "../services/orders.ts";
import { CAN_UNDO, asShopSees, holdStep, moveOrder, moved, settleStep, stepOf, undoStep } from "../services/order-step.ts";
import { shopOrder } from "./shop.ts";

export const shopSteps = new Hono<AppEnv>();

/** undo = แอปรองรับย้อนกลับ · from = สถานะที่ปุ่มบนจอนั้นใช้อยู่ (อีกเครื่องกดไปก่อนแล้วจะไม่ข้ามขั้น) */
export async function stepAsk(c: Context<AppEnv>) {
  const b = await c.req.json<{ undo?: unknown; from?: unknown }>().catch(() => null);
  return { undo: b?.undo === true, from: typeof b?.from === "string" ? b.from : null };
}

shopSteps.post("/orders/:id/confirm-payment", async (c) => {
  const f = await shopOrder(c);
  if (!f) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  if (f.o.status !== "slip_review") return c.json({ error: "ออเดอร์นี้ไม่ได้รอตรวจสลิป" }, 409);
  if ((await stepAsk(c)).undo) {
    const held = await holdStep(c.env, f.o, "preparing");
    if (!held) return c.json({ error: ORDER_MOVED }, 409);
    if (held.after) c.executionCtx.waitUntil(held.after);
    return c.json({ ok: true, status: "preparing", undo: held.undo });
  }
  // แอปรุ่นเก่ากดรับซ้ำระหว่างที่อีกเครื่องรอย้อนกลับ = รับไปแล้ว
  if ((await stepOf(c.env, f.o.id)) || !(await moveOrder(c.env, f.o, "preparing"))) return c.json({ error: ORDER_MOVED }, 409);
  c.executionCtx.waitUntil(moved(c.env, f.o, "preparing"));
  return c.json({ ok: true, status: "preparing" });
});

shopSteps.post("/orders/:id/advance", async (c) => {
  const f = await shopOrder(c);
  if (!f) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const ask = await stepAsk(c);
  if (ask.from && ask.from !== (await asShopSees(c.env, f.o)).status) return c.json({ error: ORDER_MOVED }, 409);
  // ขั้นก่อนหน้ายังรอครบเวลา: แจ้งลูกค้าขั้นนั้นทันทีแล้วไปต่อ
  const { order: o, after } = await settleStep(c.env, f.o);
  const told = Promise.resolve(after);
  c.executionCtx.waitUntil(told);
  const next = NEXT_STATUS[o.method][o.status];
  if (!next) return c.json({ error: "ไปขั้นต่อไปไม่ได้" }, 409);
  if (ask.undo && CAN_UNDO.includes(next)) {
    const held = await holdStep(c.env, o, next);
    if (!held) return c.json({ error: ORDER_MOVED }, 409);
    if (held.after) c.executionCtx.waitUntil(held.after);
    return c.json({ ok: true, status: next, undo: held.undo });
  }
  // มีคนกดไปก่อน: ตอบเหมือนเดิม แต่ไม่แจ้งซ้ำ
  if (await setNow(c, o, next)) c.executionCtx.waitUntil(told.then(() => moved(c.env, o, next)));
  return c.json({ ok: true, status: next });
});

/** เปลี่ยนสถานะทันที (แอปรุ่นเก่า ส่งถึง และจบออเดอร์) · false = มีคนเปลี่ยนไปก่อน */
async function setNow(c: Context<AppEnv>, o: Order, next: Order["status"]) {
  const t = now();
  if (CAN_UNDO.includes(next)) return moveOrder(c.env, o, next, t);
  const r = await c.env.DB.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = ?").bind(next, t, o.id, o.status).run();
  if (!r.meta.changes) return false;
  if (next === "completed") {
    await countCleanOrder(c.env, o.customer_id).run();
    // ออเดอร์จากการ์ดโฆษณาสำเร็จ → คิดค่าโฆษณา
    if (o.from_ad) await chargeAdOrder(c.env, o.id);
    // ชวนเพื่อน: ปิดโค้ดแพลตฟอร์มที่ใช้ + ออกรางวัลให้ผู้ชวน
    if (o.invited_by || o.platform_code_id) c.executionCtx.waitUntil(onPlatformOrderCompleted(c.env, o, t));
  }
  return true;
}

shopSteps.post("/orders/:id/undo", async (c) => {
  const f = await shopOrder(c);
  if (!f) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  return undoAnswer(c, f.o);
});

/** id = รหัสที่ได้ตอนกดเลื่อนสถานะ: ย้อนได้เฉพาะขั้นนั้น */
export async function undoAnswer(c: Context<AppEnv>, o: Order) {
  const b = await c.req.json<{ id?: unknown }>().catch(() => null);
  const id = typeof b?.id === "string" ? b.id : "";
  if (!id || !(await undoStep(c.env, o.id, id))) return c.json({ error: "แจ้งลูกค้าไปแล้ว ย้อนกลับไม่ได้", code: "too_late" }, 409);
  return c.json({ ok: true, status: o.status });
}
