/** วิดเจ็ตหน้าจอโฮมและหน้าจอล็อก (docs/WIDGETS.md)
 *  วิดเจ็ตดึงเองตอนแอปปิดอยู่ จึงมีกุญแจของตัวเองที่อ่านได้แค่ข้อมูลหน้านี้ ไม่ใช้ token หลักของแอป
 *  ห้ามส่งยอดเงิน ชื่อลูกค้า เบอร์โทร หรือที่อยู่ของลูกค้า (ยกเว้นจุดส่งให้คนส่งของงานนั้น) */
import { Hono } from "hono";
import type { AppEnv, Env, Order, Shop } from "../types.ts";
import { newId, now, requireUser, sessionHash } from "../services/auth.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { loadOrderItems } from "../services/orders.ts";
import { liveOf } from "../services/live.ts";
import { queueCounts } from "../services/queue.ts";
import { staffContext } from "../services/staff.ts";
import { isShopOpen, openState } from "../../shared/hours.ts";
import { listedSql } from "../../shared/shop-hold.ts";

export const widget = new Hono<AppEnv>();

type Site = "customer" | "shop";

/** แอปขอกุญแจให้วิดเจ็ต · ขอใหม่ = อันเก่าของเครื่องนี้ใช้ไม่ได้ */
widget.post("/widget/token", requireUser, rateLimit("widget-token", 20, 3600), async (c) => {
  const site = (await c.req.json<{ site?: unknown }>().catch(() => ({}) as { site?: unknown })).site;
  if (site !== "customer" && site !== "shop") return c.json({ error: "site ไม่ถูกต้อง" }, 400);
  if (!c.var.grantId) return c.json({ error: "ใช้ได้เฉพาะแอป" }, 403);
  const token = `w_${newId()}${newId()}`.replace(/-/g, "");
  await c.env.DB.prepare(
    `INSERT INTO widget_tokens (id, grant_id, site, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (grant_id, site) DO UPDATE SET id = excluded.id, created_at = excluded.created_at`
  )
    .bind(await sessionHash(token), c.var.grantId, site, now())
    .run();
  return c.json({ token });
});

widget.get("/widget", rateLimit("widget", 120, 3600), async (c) => {
  const token = c.req.header("X-Widget-Token") ?? "";
  const row = /^w_[0-9a-f]{64}$/.test(token)
    ? await c.env.DB.prepare(
        `SELECT w.site, u.id AS user_id FROM widget_tokens w JOIN app_grants g ON g.id = w.grant_id JOIN users u ON u.id = g.user_id
         WHERE w.id = ? AND g.expires_at > ? AND u.deleted_at IS NULL AND u.suspended_at IS NULL`
      )
        .bind(await sessionHash(token), now())
        .first<{ site: Site; user_id: string }>()
    : null;
  if (!row) return c.json({ error: "กุญแจวิดเจ็ตใช้ไม่ได้", code: "invalid_token" }, 401);
  c.header("Cache-Control", "private, no-store");
  return c.json(row.site === "shop" ? await shopWidget(c.env, row.user_id) : await customerWidget(c.env, row.user_id));
});

/** ออเดอร์ที่ใกล้ตัวที่สุดก่อน: ต้องไปรับหรือออกไปรับ → กำลังส่ง → กำลังทำ → รอร้าน */
const RANK = ["ready", "delivering", "preparing", "slip_review"];

async function customerWidget(env: Env, userId: string) {
  const t = now();
  const { results } = await env.DB.prepare(
    `SELECT * FROM orders WHERE customer_id = ? AND status IN (${RANK.map(() => "?").join(",")}) ORDER BY created_at LIMIT 10`
  )
    .bind(userId, ...RANK)
    .all<Order>();
  results.sort((a, b) => RANK.indexOf(a.status) - RANK.indexOf(b.status));
  for (const o of results) {
    const s = await env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(o.shop_id).first<Shop>();
    const live = s && (await liveOf(env, o, s, t));
    if (live) return { at: t, order: { id: o.id, code: o.code, shop: s.name, method: o.method, live }, more: results.length - 1, again: null, favs: [] };
  }
  const OK = `s.status = 'approved' AND s.fee_overdue = 0 AND ${listedSql("s")}`;
  const [last, favs, queues] = await Promise.all([
    env.DB.prepare(
      `SELECT o.id, s.name AS shop FROM orders o JOIN shops s ON s.id = o.shop_id WHERE o.customer_id = ? AND o.status = 'completed' AND ${OK} ORDER BY o.created_at DESC LIMIT 1`
    )
      .bind(userId)
      .first<{ id: string; shop: string }>(),
    env.DB.prepare(`SELECT s.* FROM favorites f JOIN shops s ON s.id = f.shop_id WHERE f.user_id = ? AND ${OK} ORDER BY f.created_at DESC LIMIT 20`)
      .bind(userId)
      .all<Shop>(),
    queueCounts(env, t),
  ]);
  const items = last
    ? ((await loadOrderItems(env, last.id)) as unknown as { name: string; qty: number; menu_item_id?: string | null }[]).filter((i) => i.menu_item_id)
    : [];
  return {
    at: t,
    order: null,
    more: 0,
    again: last && items.length ? { id: last.id, shop: last.shop, items: items.map((i) => `${i.name} ${i.qty}`).join(", ") } : null,
    favs: favs.results
      .filter((s) => isShopOpen(s, t))
      .slice(0, 3)
      .map((s) => ({ id: s.id, name: s.name, queue: queues.get(s.id) ?? 0 })),
  };
}

async function shopWidget(env: Env, userId: string) {
  const t = now();
  const ctx = await staffContext(env, userId);
  const s = ctx && (await env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(ctx.shopId).first<Shop>());
  if (!ctx || !s || s.status !== "approved") return { at: t, kind: "none" };
  if (ctx.role === "delivery") {
    const { results } = await env.DB.prepare(
      `SELECT id, code, status, delivery_note, distance_m FROM orders WHERE shop_id = ? AND courier_id = ? AND method = 'delivery' AND status IN ('preparing','delivering')
       ORDER BY status = 'preparing', queue_no LIMIT 20`
    )
      .bind(s.id, userId)
      .all<{ id: string; code: string; status: string; delivery_note: string | null; distance_m: number | null }>();
    return {
      at: t,
      kind: "jobs",
      shop: s.name,
      out: results.filter((o) => o.status === "delivering").length,
      total: results.length,
      jobs: results
        .slice(0, 2)
        .map((o) => ({ id: o.id, code: o.code, out: o.status === "delivering", place: o.delivery_note || "ส่งตามหมุดบนแผนที่", m: o.distance_m })),
    };
  }
  const n = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM orders WHERE shop_id = ?1 AND status = 'slip_review') AS wait,
            (SELECT COUNT(*) FROM orders WHERE shop_id = ?1 AND status = 'preparing') + (SELECT COUNT(*) FROM walkin_tickets WHERE shop_id = ?1 AND status = 'waiting') AS cooking,
            (SELECT COUNT(*) FROM orders WHERE shop_id = ?1 AND status = 'ready') + (SELECT COUNT(*) FROM walkin_tickets WHERE shop_id = ?1 AND status = 'ready') AS ready`
  )
    .bind(s.id)
    .first<{ wait: number; cooking: number; ready: number }>();
  return { at: t, kind: "board", shop: s.name, state: openState(s, t), wait: n?.wait ?? 0, cooking: n?.cooking ?? 0, ready: n?.ready ?? 0 };
}
