import { reviewRules } from "../services/review-rules.ts";
/**
 * ความปลอดภัยของแชท (ข้อกำหนด App Store 1.2 · เนื้อหาที่ผู้ใช้สร้าง)
 * - ลูกค้าแจ้งแชทไม่เหมาะสม: POST /orders/:id/report → แอดมินดูที่ /admin/chat-reports (หน้าเรื่องร้องเรียนและธง แท็บแชท)
 * - ร้านแจ้งลูกค้า: POST /shop/orders/:id/report-customer · ร้านบล็อกลูกค้า (เจ้าของร้าน): POST /shop/orders/:id/block-customer · GET /shop/blocked · DELETE /shop/blocked/:id
 * - แจ้งรีวิวหรือคำตอบของร้าน: POST /reviews/:id/report · แอดมินซ่อนรีวิว: POST /admin/reviews/:id/hide
 * - ลูกค้าบล็อกร้าน: POST/DELETE /shops/:id/block · GET /blocks (ผลของการบล็อกดู services/blocks.ts)
 */
import { openChatRows, sealChat } from "../lib/chat-crypt.ts";
import { Hono, type Context } from "hono";
import type { AppEnv } from "../types.ts";
import { newId, now, requireAdmin, requireUser } from "../services/auth.ts";
import { loadOrderFor } from "../services/orders.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { blockedShopIds } from "../services/blocks.ts";
import { imageUrl } from "../services/shops.ts";
import { staffContext } from "../services/staff.ts";
import { shortName } from "./engage.ts";
import { notifyAdmins } from "../services/admin-alerts.ts";

export const safety = new Hono<AppEnv>();

/** ข้อความในแชทที่เก็บเป็นหลักฐานต่อเรื่อง: ข้อความที่ถูกแจ้ง หรือ 20 ข้อความล่าสุดถ้าไม่ระบุ */
const EXCERPT_MAX = 20;
type Excerpt = { id: string; sender: string; body: string; created_at: number };

const reasonOf = (b: Record<string, unknown>) => (typeof b.reason === "string" ? b.reason.replace(/\s+/g, " ").trim().slice(0, 500) : "");
const bodyOf = async (c: Context<AppEnv>) => (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>;

/** บันทึกเรื่องที่แจ้ง แล้วบอกแอดมิน · แจ้งเรื่องเดิมซ้ำขณะยังเปิด = เรื่องเดิม */
async function fileReport(
  c: Context<AppEnv>,
  kind: "customer" | "review",
  o: { order_id: string; shop_id: string; code: string },
  target: string | null,
  reason: string,
  excerpt: Excerpt[],
  title: [string, string]
): Promise<string> {
  const me = c.var.user!.id;
  const dup = await c.env.DB.prepare("SELECT id FROM chat_reports WHERE kind = ? AND order_id = ? AND reporter_id = ? AND message_id IS ? AND status = 'open'")
    .bind(kind, o.order_id, me, target)
    .first<{ id: string }>();
  if (dup) return dup.id;
  const id = newId();
  await c.env.DB.prepare(
    "INSERT INTO chat_reports (id, order_id, shop_id, reporter_id, message_id, reason, excerpt, created_at, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(id, o.order_id, o.shop_id, me, target, reason, await sealChat(c.env, JSON.stringify(excerpt)), now(), kind)
    .run();
  if (kind !== "review" || (await reviewRules(c.env)).report_alert)
    c.executionCtx.waitUntil(
      notifyAdmins(
        c.env,
        "dispute",
        (shopName) => ({
          title,
          body: [`${shopName} #${o.code}`, `${shopName} #${o.code}`],
          url: kind === "review" ? "/admin/reviews?show=reported" : "/admin/disputes?tab=chat",
        }),
        {
          shopId: o.shop_id,
        }
      )
    );
  return id;
}

const recentChat = async (env: AppEnv["Bindings"], orderId: string): Promise<Excerpt[]> => {
  const { results } = await env.DB.prepare(
    "SELECT id, sender, body, created_at FROM order_messages WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?"
  )
    .bind(orderId, EXCERPT_MAX)
    .all<Excerpt>();
  return (await openChatRows(env, results, "body")).reverse();
};

// ---------- ร้านแจ้ง / บล็อกลูกค้า (อยู่หลัง staffGuard: แจ้ง = เจ้าของและหน้าร้าน · บล็อก = เจ้าของร้าน) ----------
export const shopSafety = new Hono<AppEnv>();

async function shopOrder(c: Context<AppEnv>) {
  const ctx = c.var.staff ?? (await staffContext(c.env, c.var.user!.id));
  if (!ctx) return null;
  return c.env.DB.prepare("SELECT id AS order_id, shop_id, code, customer_id FROM orders WHERE id = ? AND shop_id = ?")
    .bind(c.req.param("id") ?? "", ctx.shopId)
    .first<{ order_id: string; shop_id: string; code: string; customer_id: string }>();
}

shopSafety.post("/orders/:id/report-customer", rateLimit("report", 10, 3600), async (c) => {
  const o = await shopOrder(c);
  if (!o) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const reason = reasonOf(await bodyOf(c));
  if (!reason) return c.json({ error: "บอกเหตุผลที่แจ้งก่อน" }, 400);
  const id = await fileReport(c, "customer", o, null, reason, await recentChat(c.env, o.order_id), ["ร้านแจ้งลูกค้า", "A shop reported a customer"]);
  return c.json({ ok: true, id });
});

shopSafety.post("/orders/:id/block-customer", rateLimit("block", 30, 600), async (c) => {
  const o = await shopOrder(c);
  if (!o) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  await c.env.DB.prepare("INSERT OR IGNORE INTO customer_blocks (shop_id, user_id, created_at) VALUES (?, ?, ?)").bind(o.shop_id, o.customer_id, now()).run();
  return c.json({ ok: true });
});

shopSafety.get("/blocked", async (c) => {
  const ctx = c.var.staff ?? (await staffContext(c.env, c.var.user!.id));
  if (!ctx) return c.json({ customers: [] });
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.nickname, b.created_at FROM customer_blocks b JOIN users u ON u.id = b.user_id WHERE b.shop_id = ? ORDER BY b.created_at DESC LIMIT 200`
  )
    .bind(ctx.shopId)
    .all<{ id: string; name: string; nickname: string | null; created_at: number }>();
  return c.json({ customers: results.map((u) => ({ id: u.id, name: u.nickname?.trim() || shortName(u.name), created_at: u.created_at })) });
});

shopSafety.delete("/blocked/:id", async (c) => {
  const ctx = c.var.staff ?? (await staffContext(c.env, c.var.user!.id));
  if (ctx) await c.env.DB.prepare("DELETE FROM customer_blocks WHERE shop_id = ? AND user_id = ?").bind(ctx.shopId, c.req.param("id")).run();
  return c.json({ ok: true });
});

// ---------- แจ้งรีวิว (ลูกค้าคนไหนก็ได้ หรือร้าน) · part = review | reply ----------
safety.post("/reviews/:id/report", requireUser, rateLimit("report", 10, 3600), async (c) => {
  const b = await bodyOf(c);
  const reason = reasonOf(b);
  if (!reason) return c.json({ error: "บอกเหตุผลที่แจ้งก่อน" }, 400);
  const r = await c.env.DB.prepare(
    `SELECT r.order_id, r.shop_id, o.code, r.body, r.reply, r.created_at FROM reviews r JOIN orders o ON o.id = r.order_id WHERE r.order_id = ? AND r.hidden_at IS NULL`
  )
    .bind(c.req.param("id"))
    .first<{ order_id: string; shop_id: string; code: string; body: string; reply: string | null; created_at: number }>();
  if (!r) return c.json({ error: "ไม่พบรีวิวนี้" }, 404);
  const part = b.part === "reply" && r.reply ? "reply" : "review";
  const excerpt: Excerpt[] = [
    { id: "review", sender: "customer", body: r.body, created_at: r.created_at },
    ...(r.reply ? [{ id: "reply", sender: "shop", body: r.reply, created_at: r.created_at }] : []),
  ];
  return c.json({ ok: true, id: await fileReport(c, "review", r, part, reason, excerpt, ["แจ้งรีวิวไม่เหมาะสม", "Review reported"]) });
});

// ---------- บล็อกร้าน ----------
safety.get("/blocks", requireUser, async (c) => {
  const shopIds = await blockedShopIds(c.env, c.var.user!.id);
  // ชื่อ + รูปร้านสำหรับหน้า "ร้านที่บล็อกไว้" (เรียงตามเวลาที่บล็อก ล่าสุดก่อน เหมือน shop_ids)
  const { results } = await c.env.DB.prepare(
    "SELECT s.id, s.name, s.image_key FROM shop_blocks b JOIN shops s ON s.id = b.shop_id WHERE b.user_id = ? ORDER BY b.created_at DESC LIMIT 500"
  )
    .bind(c.var.user!.id)
    .all<{ id: string; name: string; image_key: string | null }>();
  return c.json({ shop_ids: shopIds, shops: results.map(({ image_key, ...s }) => ({ ...s, image_url: imageUrl(image_key) })) });
});

safety.post("/shops/:id/block", requireUser, rateLimit("block", 30, 600), async (c) => {
  const shop = await c.env.DB.prepare("SELECT id FROM shops WHERE id = ?").bind(c.req.param("id")).first<{ id: string }>();
  if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
  await c.env.DB.prepare("INSERT OR IGNORE INTO shop_blocks (user_id, shop_id, created_at) VALUES (?, ?, ?)").bind(c.var.user!.id, shop.id, now()).run();
  return c.json({ ok: true });
});

safety.delete("/shops/:id/block", requireUser, async (c) => {
  await c.env.DB.prepare("DELETE FROM shop_blocks WHERE user_id = ? AND shop_id = ?").bind(c.var.user!.id, c.req.param("id")).run();
  return c.json({ ok: true });
});

// ---------- แจ้งแชทไม่เหมาะสม ----------
safety.post("/orders/:id/report", requireUser, rateLimit("report", 10, 3600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order } = found;
  const b = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>;
  const reason = reasonOf(b);
  if (!reason) return c.json({ error: "บอกเหตุผลที่แจ้งก่อน" }, 400);
  const messageId = typeof b.message_id === "string" && b.message_id ? b.message_id.slice(0, 64) : null;

  let excerpt: Excerpt[];
  if (messageId) {
    const m = await c.env.DB.prepare("SELECT id, sender, body, created_at FROM order_messages WHERE id = ? AND order_id = ? AND sender = 'shop'")
      .bind(messageId, order.id)
      .first<Excerpt>();
    if (!m) return c.json({ error: "ไม่พบข้อความนี้" }, 404);
    // แจ้งข้อความเดิมซ้ำขณะเรื่องยังเปิด = นับเป็นเรื่องเดิม
    const dup = await c.env.DB.prepare("SELECT id FROM chat_reports WHERE order_id = ? AND message_id = ? AND status = 'open'")
      .bind(order.id, messageId)
      .first<{ id: string }>();
    if (dup) return c.json({ ok: true, id: dup.id });
    excerpt = await openChatRows(c.env, [m], "body");
  } else {
    const { results } = await c.env.DB.prepare(
      "SELECT id, sender, body, created_at FROM order_messages WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?"
    )
      .bind(order.id, EXCERPT_MAX)
      .all<Excerpt>();
    excerpt = (await openChatRows(c.env, results, "body")).reverse();
  }
  const id = newId();
  await c.env.DB.prepare(
    "INSERT INTO chat_reports (id, order_id, shop_id, reporter_id, message_id, reason, excerpt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(id, order.id, order.shop_id, c.var.user!.id, messageId, reason, await sealChat(c.env, JSON.stringify(excerpt)), now())
    .run();
  c.executionCtx.waitUntil(
    notifyAdmins(
      c.env,
      "dispute",
      (shopName) => ({
        title: ["แจ้งแชทไม่เหมาะสม", "Chat reported"],
        body: [`ลูกค้าแจ้งข้อความจาก ${shopName} #${order.code}`, `A customer reported messages from ${shopName} #${order.code}`],
        url: "/admin/disputes?tab=chat",
      }),
      { shopId: order.shop_id }
    )
  );
  return c.json({ ok: true, id });
});

// ---------- แอดมิน: รายการแจ้งแชท + ปิดเรื่อง ----------
export const adminChatReports = new Hono<AppEnv>();
adminChatReports.use("/chat-reports", requireUser, requireAdmin);
adminChatReports.use("/chat-reports/*", requireUser, requireAdmin);

adminChatReports.get("/chat-reports", async (c) => {
  const open = c.req.query("status") !== "closed";
  const { results: sealed } = await c.env.DB.prepare(
    `SELECT r.id, r.kind, r.order_id, o.code, r.shop_id, s.name AS shop_name, r.message_id, r.reason, r.excerpt, r.status, r.admin_note,
       r.created_at, r.resolved_at, u.name AS reporter_name,
       (SELECT COUNT(*) FROM chat_reports x WHERE x.shop_id = r.shop_id AND x.kind = 'chat') AS shop_reports,
       (SELECT v.hidden_at IS NOT NULL FROM reviews v WHERE v.order_id = r.order_id) AS review_hidden
     FROM chat_reports r JOIN orders o ON o.id = r.order_id JOIN shops s ON s.id = r.shop_id JOIN users u ON u.id = r.reporter_id
     WHERE ${open ? "r.status = 'open'" : "r.status != 'open'"} ORDER BY r.created_at DESC LIMIT 50`
  ).all<Record<string, unknown> & { excerpt: string }>();
  const results = await openChatRows(c.env, sealed, "excerpt");
  return c.json({
    reports: results.map((r) => {
      let excerpt: Excerpt[] = [];
      try {
        excerpt = JSON.parse(r.excerpt);
      } catch {}
      return { ...r, excerpt: excerpt.map((m) => ({ ...m, reported: m.id === r.message_id })) };
    }),
  });
});

adminChatReports.post("/chat-reports/:id/close", async (c) => {
  const b = (await c.req.json<{ note?: unknown }>().catch(() => ({}))) as { note?: unknown };
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 300) || null : null;
  const r = await c.env.DB.prepare(
    "UPDATE chat_reports SET status = 'closed', admin_note = ?, resolved_at = ? WHERE id = ? AND status = 'open' RETURNING order_id"
  )
    .bind(note, now(), c.req.param("id"))
    .first<{ order_id: string }>();
  if (!r) return c.json({ error: "ไม่พบเรื่องที่เปิดอยู่" }, 404);
  c.set("audit", { kind: "dispute", target_type: "order", target_id: r.order_id, detail: note ? `ปิดเรื่องแจ้งแชท: ${note}` : "ปิดเรื่องแจ้งแชท" });
  return c.json({ ok: true });
});

// ซ่อน/แสดงรีวิว: ซ่อนแล้วไม่มีใครเห็นและไม่นับดาว · เจ้าของรีวิวยังเห็นของตัวเอง
adminChatReports.use("/reviews/*", requireUser, requireAdmin);
adminChatReports.post("/reviews/:id/hide", async (c) => {
  const input = (await c.req.json<{ hide?: unknown; note?: unknown }>().catch(() => ({}))) as { hide?: unknown; note?: unknown };
  const hide = input.hide !== false;
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 200) || null : null;
  const id = c.req.param("id");
  const r = await c.env.DB.prepare(
    `UPDATE reviews SET hidden_at = ?, hidden_note = ? WHERE order_id = ? AND deleted_at IS NULL AND hidden_at IS ${hide ? "NULL" : "NOT NULL"} RETURNING shop_id, rating`
  )
    .bind(hide ? now() : null, hide ? note : null, id)
    .first<{ shop_id: string; rating: number }>();
  if (!r) return c.json({ error: "ไม่พบรีวิวนี้" }, 404);
  const sign = hide ? -1 : 1;
  await c.env.DB.prepare("UPDATE shops SET rating_sum = MAX(0, rating_sum + ?), rating_count = MAX(0, rating_count + ?) WHERE id = ?")
    .bind(sign * r.rating, sign, r.shop_id)
    .run();
  c.set("audit", { kind: "dispute", target_type: "order", target_id: id, detail: hide ? `ซ่อนรีวิว${note ? `: ${note}` : ""}` : "แสดงรีวิวที่ซ่อน" });
  return c.json({ ok: true });
});
