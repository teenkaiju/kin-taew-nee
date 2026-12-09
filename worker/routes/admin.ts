import { Hono } from "hono";
import type { AppEnv, Shop } from "../types.ts";
import { now, requireAdmin, requireUser } from "../lib/auth.ts";

const admin = new Hono<AppEnv>();
admin.use("*", requireUser, requireAdmin);

admin.get("/stats", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM shops WHERE status = 'approved') AS shops_active,
       (SELECT COUNT(*) FROM shops WHERE status = 'pending') AS shops_pending,
       (SELECT COUNT(*) FROM orders WHERE status = 'completed') AS orders_completed,
       (SELECT COUNT(*) FROM orders WHERE status NOT IN ('cancelled','pending_payment','awaiting_slip')) AS orders_paid,
       (SELECT COUNT(*) FROM refunds WHERE status != 'done') AS refunds_open,
       (SELECT COUNT(*) FROM users) AS users`
  ).first();
  return c.json({ stats: row });
});

admin.get("/shops", async (c) => {
  const status = c.req.query("status") ?? "pending";
  const { results } = await c.env.DB.prepare(
    `SELECT s.*, u.email AS owner_email, u.name AS owner_name,
       (SELECT COUNT(*) FROM menu_items m WHERE m.shop_id = s.id AND m.deleted_at IS NULL) AS menu_count
     FROM shops s JOIN users u ON u.id = s.owner_id WHERE s.status = ? ORDER BY s.created_at`
  )
    .bind(status)
    .all<Shop & { owner_email: string; owner_name: string; menu_count: number }>();
  return c.json({ shops: results });
});

admin.post("/shops/:id/decision", async (c) => {
  const b = await c.req.json<{ decision?: string; note?: string }>();
  const map: Record<string, Shop["status"]> = { approve: "approved", changes: "changes_requested", reject: "rejected" };
  const status = map[b.decision ?? ""];
  if (!status) return c.json({ error: "decision ไม่ถูกต้อง" }, 400);
  const r = await c.env.DB.prepare("UPDATE shops SET status = ?, admin_note = ?, approved_at = ? WHERE id = ?")
    .bind(status, (b.note ?? "").slice(0, 300) || null, status === "approved" ? now() : null, c.req.param("id"))
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบร้าน" }, 404);
  return c.json({ ok: true });
});

export default admin;
