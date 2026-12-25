/**
 * ความปลอดภัยของแชท (ข้อกำหนด App Store 1.2 · เนื้อหาที่ผู้ใช้สร้าง)
 * - ลูกค้าแจ้งแชทไม่เหมาะสม: POST /orders/:id/report → แอดมินดูที่ /admin/chat-reports (หน้าเรื่องร้องเรียนและธง แท็บแชท)
 * - ลูกค้าบล็อกร้าน: POST/DELETE /shops/:id/block · GET /blocks (ผลของการบล็อกดู services/blocks.ts)
 */
import { openChatRows, sealChat } from "../lib/chat-crypt.ts";
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { newId, now, requireAdmin, requireUser } from "../services/auth.ts";
import { loadOrderFor } from "../services/orders.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { blockedShopIds } from "../services/blocks.ts";
import { imageUrl } from "../services/shops.ts";
import { notifyAdmins } from "../services/admin-alerts.ts";

export const safety = new Hono<AppEnv>();

/** ข้อความในแชทที่เก็บเป็นหลักฐานต่อเรื่อง: ข้อความที่ถูกแจ้ง หรือ 20 ข้อความล่าสุดถ้าไม่ระบุ */
const EXCERPT_MAX = 20;
type Excerpt = { id: string; sender: string; body: string; created_at: number };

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
  const reason = typeof b.reason === "string" ? b.reason.replace(/\s+/g, " ").trim().slice(0, 500) : "";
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
      "SELECT id, sender, body, created_at FROM order_messages WHERE order_id = ? ORDER BY created_at DESC, id DESC LIMIT ?"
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
    `SELECT r.id, r.order_id, o.code, r.shop_id, s.name AS shop_name, r.message_id, r.reason, r.excerpt, r.status, r.admin_note,
       r.created_at, r.resolved_at, u.name AS reporter_name,
       (SELECT COUNT(*) FROM chat_reports x WHERE x.shop_id = r.shop_id) AS shop_reports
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
