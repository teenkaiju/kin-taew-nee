/** ร้านใส่หมายเหตุในออเดอร์จากแชท (#213) — mount ที่ / · เจ้าของร้านและพนักงานหน้าร้าน/ครัว (คนส่งไม่ได้) · กติกาอยู่ที่ services/order-notes.ts */
import { Hono, type Context } from "hono";
import { now, requireUser } from "../services/auth.ts";
import { loadOrderFor } from "../services/orders.ts";
import { NOTE_MAX, NOTE_OK, NOTES_PER_ORDER, addNote, dropNote, editNote, shopNotes } from "../services/order-notes.ts";
import { rateLimit } from "../services/ratelimit.ts";
import type { AppEnv, Order } from "../types.ts";

const orderNotes = new Hono<AppEnv>();
type Ctx = Context<AppEnv>;

const NOT_FOUND = { error: "ไม่พบออเดอร์" };
const LATE = { error: "อาหารเสร็จแล้ว ใส่ในออเดอร์ไม่ได้ ตอบลูกค้าในแชทแทน", code: "food_ready" };
const CLOSED = { error: "ออเดอร์นี้จบแล้ว ใส่ในออเดอร์ไม่ได้", code: "food_ready" };
const ENDED: Order["status"][] = ["completed", "cancelled", "rejected"];
const late = (o: Order) => (ENDED.includes(o.status) ? CLOSED : LATE);

const shopOrder = (c: Ctx) => loadOrderFor(c, c.req.param("id")!, { staff: true }).then((f) => (f?.role === "shop" ? f.order : null));
/** ข้อความหมายเหตุ: บรรทัดเดียว อ่านในบัตรครัวได้ */
async function input(c: Ctx) {
  const b = await c.req.json<{ item_id?: unknown; body?: unknown }>().catch(() => ({}) as { item_id?: unknown; body?: unknown });
  const body = typeof b.body === "string" ? b.body.replace(/\s+/g, " ").trim() : "";
  const error = !body ? "พิมพ์หมายเหตุก่อน" : body.length > NOTE_MAX ? `หมายเหตุยาวได้ไม่เกิน ${NOTE_MAX} ตัวอักษร` : null;
  return { body, error, item: b.item_id == null || b.item_id === "" ? null : String(b.item_id) };
}

/** หน้าใส่หมายเหตุ: รายการในออเดอร์ และหมายเหตุที่ใส่ไว้ · open = ยังใส่ได้ */
orderNotes.get("/orders/:id/notes", requireUser, async (c) => {
  const order = await shopOrder(c);
  if (!order) return c.json(NOT_FOUND, 404);
  const [items, notes] = await Promise.all([
    c.env.DB.prepare("SELECT id, name, qty, options_text, note FROM order_items WHERE order_id = ? ORDER BY rowid")
      .bind(order.id)
      .all<{ id: string; name: string; qty: number; options_text: string | null; note: string | null }>()
      .then((r) => r.results),
    shopNotes(c.env, order),
  ]);
  return c.json({ code: order.code, open: NOTE_OK.includes(order.status), items, notes: notes.map(({ id, item_id, body }) => ({ id, item_id, body })) });
});

orderNotes.post("/orders/:id/notes", requireUser, rateLimit("order-note", 30, 600), async (c) => {
  const order = await shopOrder(c);
  if (!order) return c.json(NOT_FOUND, 404);
  const { body, error, item } = await input(c);
  if (error) return c.json({ error }, 400);
  if (!NOTE_OK.includes(order.status)) return c.json(late(order), 409);
  if (item && !(await c.env.DB.prepare("SELECT 1 FROM order_items WHERE id = ? AND order_id = ?").bind(item, order.id).first()))
    return c.json({ error: "ไม่พบรายการนี้ในออเดอร์" }, 404);
  const id = await addNote(c.env, order.id, { item, body, by: c.var.user!.id, at: now() });
  if (id) return c.json({ id });
  const notes = await shopNotes(c.env, order);
  return notes.length >= NOTES_PER_ORDER ? c.json({ error: `ใส่ได้ไม่เกิน ${NOTES_PER_ORDER} หมายเหตุต่อออเดอร์` }, 409) : c.json(LATE, 409);
});

orderNotes.patch("/orders/:id/notes/:nid", requireUser, rateLimit("order-note", 30, 600), async (c) => {
  const order = await shopOrder(c);
  if (!order) return c.json(NOT_FOUND, 404);
  const { body, error } = await input(c);
  if (error) return c.json({ error }, 400);
  const nid = c.req.param("nid");
  if (!(await shopNotes(c.env, order)).some((n) => n.id === nid)) return c.json({ error: "ไม่พบหมายเหตุนี้ อาจถูกลบไปแล้ว" }, 404);
  return (await editNote(c.env, order.id, nid, body)) ? c.json({ ok: true }) : c.json(late(order), 409);
});

orderNotes.delete("/orders/:id/notes/:nid", requireUser, async (c) => {
  const order = await shopOrder(c);
  if (!order) return c.json(NOT_FOUND, 404);
  const nid = c.req.param("nid");
  if (!(await shopNotes(c.env, order)).some((n) => n.id === nid)) return c.json({ error: "ไม่พบหมายเหตุนี้ อาจถูกลบไปแล้ว" }, 404);
  return (await dropNote(c.env, order.id, nid)) ? c.json({ ok: true }) : c.json(late(order), 409);
});

export default orderNotes;
