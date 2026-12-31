/** ยกเลิกข้อความในแชทออเดอร์ (#229) — mount ที่ / · กติกาอยู่ที่ services/unsend.ts · ห้องถามก่อนสั่งอยู่ใน ask.ts */
import { Hono } from "hono";
import { openChat, openMeta } from "../lib/chat-crypt.ts";
import { requireUser } from "../services/auth.ts";
import { authorViews } from "../services/chat-live.ts";
import { photoFile } from "../services/chat-photo.ts";
import { loadOrderFor } from "../services/orders.ts";
import { deleteImage } from "../services/storage.ts";
import { dropChatNotes, mayUnsend, unsendRow } from "../services/unsend.ts";
import type { AppEnv, Env, Order } from "../types.ts";

const chatUnsend = new Hono<AppEnv>();
const preview = (b: string) => (b.length > 80 ? `${b.slice(0, 80)}…` : b);

/** คนที่ได้แจ้งเตือนข้อความนี้ (ตรงกับ notifyChat ใน engage.ts) */
async function told(env: Env, order: Order, owner: string, sender: string) {
  if (sender === "shop") return { users: [order.customer_id], url: `/o/${order.id}?chat=1` };
  const { results } = await env.DB.prepare("SELECT user_id FROM shop_staff WHERE shop_id = ?").bind(order.shop_id).all<{ user_id: string }>();
  return { users: [owner, ...results.map((r) => r.user_id), ...(order.courier_id ? [order.courier_id] : [])], url: `/shop?chat=${order.id}` };
}

chatUnsend.delete("/orders/:id/messages/:mid", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true, courier: true });
  if (!found || found.role === "admin") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop, role } = found;
  const side = role === "shop" ? "shop" : "customer";
  const row = await c.env.DB.prepare("SELECT id, sender, body, kind, meta, author_id, created_at FROM order_messages WHERE id = ? AND order_id = ?")
    .bind(c.req.param("mid"), order.id)
    .first<{ id: string; sender: string; body: string; kind: string; meta: string | null; author_id: string | null; created_at: number }>();
  if (!row) return c.json({ error: "ไม่พบข้อความนี้" }, 404);
  const me = c.var.user!.id;
  const meta = await openMeta(c.env, row.meta);
  const authors = await authorViews(c.env, order, shop.owner_id, [row], { shopSide: true, me });
  const allowed = mayUnsend({ ...row, meta }, authors.get(row.author_id ?? ""), { side, owner: role === "shop" && shop.owner_id === me });
  if (row.sender !== side) return c.json({ error: "ยกเลิกได้เฉพาะข้อความที่คุณส่ง" }, 403);
  const r = await unsendRow(c.env, "order_messages", row, allowed);
  if ("error" in r) return c.json({ error: r.error, code: r.code }, r.status);
  if (row.kind === "unsent") return c.json({ ok: true });
  const file = row.kind === "image" ? photoFile(meta) : null;
  // รูปต้องหายจากที่เก็บก่อนตอบ: ตอบว่ายกเลิกแล้วแปลว่าไม่เหลือจริง
  if (file) await deleteImage(c.env, `chat/${order.id}/${file}`);
  c.executionCtx.waitUntil(
    Promise.all([told(c.env, order, shop.owner_id, row.sender), openChat(c.env, row.body)]).then(([to, body]) =>
      dropChatNotes(c.env, to.users, to.url, row.created_at, preview(body))
    )
  );
  return c.json({ ok: true });
});

export default chatUnsend;
