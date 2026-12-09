import { Hono } from "hono";
import type { AppEnv, Shop } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";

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
       (SELECT COUNT(*) FROM disputes WHERE status = 'open') AS disputes_open,
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM token_topups WHERE status = 'pending') AS topups_pending`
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

// ---------- เรื่องร้องเรียนและธง ----------
admin.get("/disputes", async (c) => {
  const status = c.req.query("status") === "closed" ? "closed" : "open";
  const { results } = await c.env.DB.prepare(
    `SELECT d.*, o.code, o.total, o.slip_trans_ref, o.slip_check, o.paid_at, o.slip_key IS NOT NULL AS has_slip,
       s.name AS shop_name, s.false_reports, u.name AS customer_name, u.email AS customer_email, u.verify_mode,
       (SELECT COUNT(*) FROM orders x WHERE x.customer_id = d.customer_id AND x.status = 'completed') AS customer_completed,
       (SELECT COUNT(*) FROM disputes y WHERE y.shop_id = d.shop_id AND y.kind = 'payment_not_received') AS shop_reports,
       (SELECT r.slip_key IS NOT NULL FROM refunds r WHERE r.order_id = d.order_id) AS has_refund_slip
     FROM disputes d JOIN orders o ON o.id = d.order_id JOIN shops s ON s.id = d.shop_id JOIN users u ON u.id = d.customer_id
     WHERE ${status === "open" ? "d.status = 'open'" : "d.status != 'open'"} ORDER BY d.created_at DESC LIMIT 50`
  ).all<Record<string, any>>();
  return c.json({
    disputes: results.map((d) => ({ ...d, slip_check: d.slip_check ? JSON.parse(d.slip_check) : null })),
  });
});

admin.post("/disputes/:id/resolve", async (c) => {
  const b = await c.req.json<{ outcome?: string; note?: string }>();
  const d = await c.env.DB.prepare("SELECT * FROM disputes WHERE id = ? AND status = 'open'")
    .bind(c.req.param("id"))
    .first<{ id: string; kind: string; order_id: string; shop_id: string; customer_id: string }>();
  if (!d) return c.json({ error: "ไม่พบเรื่องที่เปิดอยู่" }, 404);
  const t = now();
  const note = (b.note ?? "").slice(0, 300) || null;
  const stmts: D1PreparedStatement[] = [];
  const close = (status: string) =>
    c.env.DB.prepare("UPDATE disputes SET status = ?, admin_note = ?, resolved_at = ? WHERE id = ?").bind(status, note, t, d.id);

  if (d.kind === "payment_not_received") {
    if (b.outcome === "ok") {
      // เงินเข้าจริง ร้านแจ้งผิด → ปลดธงลูกค้า นับสถิติร้าน
      stmts.push(close("resolved_ok"));
      stmts.push(c.env.DB.prepare("UPDATE users SET verify_mode = 0 WHERE id = ?").bind(d.customer_id));
      stmts.push(c.env.DB.prepare("UPDATE shops SET false_reports = false_reports + 1 WHERE id = ?").bind(d.shop_id));
    } else if (b.outcome === "fake") {
      // สลิปปลอม → ระงับบัญชีลูกค้า และตัด session ทั้งหมด
      stmts.push(close("resolved_fake"));
      stmts.push(c.env.DB.prepare("UPDATE users SET suspended_at = ? WHERE id = ?").bind(t, d.customer_id));
      stmts.push(c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(d.customer_id));
    } else if (b.outcome === "unclear") {
      stmts.push(close("closed_unclear"));
      stmts.push(c.env.DB.prepare("UPDATE users SET verify_mode = 1 WHERE id = ?").bind(d.customer_id));
    } else return c.json({ error: "outcome ไม่ถูกต้อง" }, 400);
  } else {
    // ลูกค้าแจ้งยังไม่ได้เงินคืน
    if (b.outcome === "ok") {
      // ตรวจแล้วร้านโอนจริง → ปิดเรื่องคืนเงิน ลบเลขบัญชี
      stmts.push(close("resolved_ok"));
      stmts.push(
        c.env.DB.prepare("UPDATE refunds SET status = 'done', account_no = NULL, account_name = NULL, bank = NULL, updated_at = ? WHERE order_id = ?").bind(
          t,
          d.order_id
        )
      );
    } else if (b.outcome === "fake" || b.outcome === "unclear") {
      // ร้านยังไม่ได้โอนจริง → ให้ร้านโอนใหม่ภายใน 24 ชม.
      stmts.push(close(b.outcome === "fake" ? "resolved_fake" : "closed_unclear"));
      stmts.push(
        c.env.DB.prepare("UPDATE refunds SET status = 'awaiting_transfer', slip_key = NULL, deadline_at = ?, updated_at = ? WHERE order_id = ?").bind(
          t + 24 * 3600,
          t,
          d.order_id
        )
      );
    } else return c.json({ error: "outcome ไม่ถูกต้อง" }, 400);
  }
  await c.env.DB.batch(stmts);
  return c.json({ ok: true });
});

admin.get("/refunds/overdue", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT r.id, r.amount, r.deadline_at, o.code, s.name AS shop_name, s.phone AS shop_phone FROM refunds r
     JOIN orders o ON o.id = r.order_id JOIN shops s ON s.id = o.shop_id
     WHERE r.status = 'awaiting_transfer' AND r.deadline_at < ? ORDER BY r.deadline_at`
  )
    .bind(now())
    .all();
  return c.json({ refunds: results });
});

export default admin;
