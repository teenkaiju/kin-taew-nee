/** ร้านขอเก็บเงินเพิ่มในแชทออเดอร์ (#211) — mount ที่ / · เจ้าของร้านและหน้าร้าน (คนส่งไม่ได้) · กติกาอยู่ที่ services/charges.ts */
import { Hono } from "hono";
import { now, requireUser } from "../services/auth.ts";
import { isShopBlocked } from "../services/blocks.ts";
import { CHARGE_MAX, CHARGE_MIN, askCharge, canCharge } from "../services/charges.ts";
import { notify } from "../services/notify.ts";
import { loadOrderFor } from "../services/orders.ts";
import { rateLimit } from "../services/ratelimit.ts";
import type { AppEnv } from "../types.ts";
import { EXTRA_OK } from "./chat-cards.ts";

const chatCharge = new Hono<AppEnv>();

chatCharge.post("/orders/:id/charges", requireUser, rateLimit("charge", 30, 600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  if (!found || found.role !== "shop") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  const b = await c.req.json<{ amount?: unknown; note?: unknown }>().catch(() => ({}) as { amount?: unknown; note?: unknown });
  // สตางค์ จำนวนเต็มเท่านั้น
  const amount = typeof b.amount === "number" && Number.isInteger(b.amount) ? b.amount : 0;
  if (amount < CHARGE_MIN) return c.json({ error: "ใส่จำนวนเงินอย่างน้อย 1฿" }, 400);
  if (amount > CHARGE_MAX) return c.json({ error: `เก็บได้ไม่เกิน ${CHARGE_MAX / 100}฿ ต่อครั้ง`, code: "too_much" }, 400);
  if (order.pay_method === "payshop") return c.json({ error: "ออเดอร์ที่จ่ายตรงกับร้านเก็บเงินเพิ่มในแชทไม่ได้" }, 409);
  if (!shop.promptpay_id) return c.json({ error: "ร้านยังไม่ได้ตั้งพร้อมเพย์" }, 409);
  if (!canCharge(order, shop)) return c.json({ error: "เก็บเงินเพิ่มได้หลังลูกค้าจ่าย และก่อนออเดอร์จบ" }, 409);
  if (await isShopBlocked(c.env, order.customer_id, shop.id)) return c.json({ error: "ลูกค้าบล็อกร้านนี้ ส่งข้อความหาลูกค้าไม่ได้", code: "blocked" }, 403);
  const note = typeof b.note === "string" ? b.note.replace(/\s+/g, " ").trim().slice(0, 140) : "";
  const asked = await askCharge(c.env, order, { amount, note, by: c.var.user!.id });
  if (!asked) {
    const cur = await c.env.DB.prepare(
      "SELECT o.status, (SELECT MAX(e.created_at) FROM order_extras e WHERE e.order_id = o.id AND e.asked_by = 'shop' AND e.amount = ? AND e.note = ? AND e.status = 'accepted') AS same FROM orders o WHERE o.id = ?"
    )
      .bind(amount, note, order.id)
      .first<{ status: (typeof EXTRA_OK)[number]; same: number | null }>();
    if (!cur || !EXTRA_OK.includes(cur.status)) return c.json({ error: "ออเดอร์นี้จบแล้ว เก็บเงินเพิ่มไม่ได้" }, 409);
    if ((cur.same ?? 0) > now() - 15) return c.json({ error: "ส่งคำขอยอดนี้ไปแล้ว รอลูกค้าจ่าย", code: "already_sent" }, 409);
    return c.json({ error: "มีคำขอที่ยังไม่จบหลายรายการแล้ว รอลูกค้าก่อน" }, 409);
  }
  c.executionCtx.waitUntil(
    notify(c.env, order.customer_id, {
      kind: "chat",
      title: [shop.name, shop.name],
      body: [`${asked.body} สแกนจ่ายในแชท`, `Asks for ${(amount / 100).toLocaleString("en-US")}฿ more · scan the QR in chat`],
      url: `/o/${order.id}?chat=1`,
    })
  );
  return c.json({ id: asked.id, amount, status: "accepted" });
});

export default chatCharge;
