import { auditHistory } from "../services/pick.ts";
import { guessNames } from "../services/admin-suggest.ts";
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { notify } from "../services/notify.ts";
import { VERIFY_CLEAR } from "../services/orders.ts";

/** แอดมิน: ผู้ใช้และธง — เห็นแค่จำนวนออเดอร์ เรื่องที่ร้านแจ้ง และสถานะ (ไม่มีข้อมูลเงิน/สลิป) */
const admin = new Hono<AppEnv>();
admin.use("*", requireUser, requireAdmin);

const COUNTS = `
  (SELECT COUNT(*) FROM orders o WHERE o.customer_id = u.id AND o.status NOT IN ('pending_payment','awaiting_slip','cancelled')) AS orders,
  (SELECT COUNT(*) FROM orders o WHERE o.customer_id = u.id AND o.status = 'completed') AS completed,
  (SELECT COUNT(*) FROM disputes d WHERE d.customer_id = u.id AND d.kind = 'payment_not_received') AS reports,
  (SELECT COUNT(*) FROM disputes d WHERE d.customer_id = u.id AND d.kind = 'payment_not_received' AND d.status = 'open') AS reports_open,
  (SELECT MAX(o.created_at) FROM orders o WHERE o.customer_id = u.id) AS last_order_at`;

/** ลูกค้า และแอดมินที่เคยสั่งอาหาร (เจ้าของสั่ง 28 ธ.ค. 2569) · แอดมินดูได้อย่างเดียว ตั้งธงหรือระงับไม่ได้ */
const LISTED = "(u.role = 'customer' OR (u.role = 'admin' AND EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = u.id)))";

admin.get("/users", async (c) => {
  const filter = c.req.query("filter") ?? "all";
  const q = (c.req.query("q") ?? "").trim().slice(0, 60);
  const where = [LISTED];
  const vals: unknown[] = [];
  if (filter === "flagged") where.push("u.verify_mode = 1 AND u.suspended_at IS NULL");
  else if (filter === "suspended") where.push("u.suspended_at IS NOT NULL");
  else if (filter === "reported") where.push("EXISTS (SELECT 1 FROM disputes d WHERE d.customer_id = u.id AND d.kind = 'payment_not_received')");
  if (q) {
    // ชื่อที่เดาได้ (พิมพ์ผิด เสียงใกล้กัน ลืมเปลี่ยนแป้น) นับรวมด้วย
    const guess = q.length >= 2 ? (await guessNames(c.env, q, ["user"], 20)).map((g) => g.id) : [];
    where.push("(instr(lower(u.name), ?) > 0 OR instr(lower(u.nickname), ?) > 0 OR instr(lower(u.email), ?) > 0 OR u.id IN (SELECT value FROM json_each(?)))");
    const find = q.toLowerCase();
    vals.push(find, find, find, JSON.stringify(guess));
  }
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.role, u.is_demo, u.verify_mode, u.clean_orders_since_flag AS clean, u.suspended_at, u.created_at, ${COUNTS}
     FROM users u WHERE ${where.join(" AND ")} ORDER BY u.suspended_at IS NULL, u.verify_mode DESC, u.created_at DESC LIMIT 100`
  )
    .bind(...vals)
    .all();
  const counts = await c.env.DB.prepare(
    `SELECT COUNT(*) AS all_count,
       SUM(u.verify_mode = 1 AND u.suspended_at IS NULL) AS flagged,
       SUM(u.suspended_at IS NOT NULL) AS suspended
     FROM users u WHERE ${LISTED}`
  ).first();
  return c.json({ users: results, counts, need: VERIFY_CLEAR });
});

admin.get("/users/:id", async (c) => {
  const id = c.req.param("id");
  const user = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.role, u.is_demo, u.verify_mode, u.clean_orders_since_flag AS clean, u.suspended_at, u.created_at, ${COUNTS}
     FROM users u WHERE u.id = ? AND ${LISTED}`
  )
    .bind(id)
    .first<Record<string, unknown>>();
  if (!user) return c.json({ error: "ไม่พบผู้ใช้" }, 404);
  const { results: disputes } = await c.env.DB.prepare(
    `SELECT d.id, d.kind, d.status, d.created_at, d.resolved_at, o.id AS order_id, o.code, s.name AS shop_name
     FROM disputes d JOIN orders o ON o.id = d.order_id JOIN shops s ON s.id = d.shop_id
     WHERE d.customer_id = ? ORDER BY d.created_at DESC LIMIT 20`
  )
    .bind(id)
    .all();
  const history = await auditHistory(c.env, "target_type = 'user' AND target_id = ?", [id], 20);
  return c.json({ user, disputes, history, need: VERIFY_CLEAR });
});

const ACTION_LABEL = { clear: "ล้างธง", flag: "ตั้งธง", suspend: "ระงับบัญชี", unsuspend: "ยกเลิกระงับ", ask_evidence: "ขอหลักฐาน" } as const;
type Action = keyof typeof ACTION_LABEL;

admin.post("/users/:id/action", async (c) => {
  const id = c.req.param("id");
  const b = await c.req.json<{ action?: string; note?: string }>().catch(() => ({}) as { action?: string; note?: string });
  const action = b.action as Action;
  if (!(action in ACTION_LABEL)) return c.json({ error: "action ไม่ถูกต้อง" }, 400);
  const note = (b.note ?? "").trim().slice(0, 200);
  if ((action === "suspend" || action === "flag") && !note) return c.json({ error: "กรุณาใส่เหตุผล" }, 400);
  const u = await c.env.DB.prepare("SELECT id, role, verify_mode, suspended_at FROM users WHERE id = ?")
    .bind(id)
    .first<{ id: string; role: string; verify_mode: number; suspended_at: number | null }>();
  if (!u || u.role !== "customer") return c.json({ error: "ไม่พบผู้ใช้" }, 404);
  const t = now();

  if (action === "clear") {
    await c.env.DB.prepare("UPDATE users SET verify_mode = 0, clean_orders_since_flag = 0 WHERE id = ?").bind(id).run();
    await notify(c.env, id, {
      kind: "flag_cleared",
      title: ["บัญชีกลับเป็นปกติแล้ว", "Your account is back to normal"],
      body: ["ร้านไม่ต้องยืนยันออเดอร์ของคุณก่อนทำแล้ว", "Shops no longer need to confirm your orders first"],
      url: "/",
    });
  } else if (action === "flag") {
    await c.env.DB.prepare("UPDATE users SET verify_mode = 1, clean_orders_since_flag = 0 WHERE id = ?").bind(id).run();
  } else if (action === "suspend") {
    if (u.suspended_at) return c.json({ error: "บัญชีนี้ถูกระงับอยู่แล้ว" }, 409);
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE users SET suspended_at = ?, suspend_note = ? WHERE id = ?").bind(t, note, id),
      c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
    ]);
  } else if (action === "unsuspend") {
    if (!u.suspended_at) return c.json({ error: "บัญชีนี้ไม่ได้ถูกระงับ" }, 409);
    await c.env.DB.prepare("UPDATE users SET suspended_at = NULL, suspend_note = NULL, verify_mode = 1, clean_orders_since_flag = 0 WHERE id = ?")
      .bind(id)
      .run();
  } else {
    // ขอหลักฐาน: ชวนลูกค้าเปิดให้ทีมงานดูสลิปของออเดอร์ที่ร้านแจ้ง (ลูกค้ากดยินยอมเอง)
    const d = await c.env.DB.prepare(
      "SELECT d.order_id, o.code FROM disputes d JOIN orders o ON o.id = d.order_id WHERE d.customer_id = ? AND d.kind = 'payment_not_received' AND d.status = 'open' ORDER BY d.created_at DESC LIMIT 1"
    )
      .bind(id)
      .first<{ order_id: string; code: string }>();
    if (!d) return c.json({ error: "ไม่มีเรื่องที่ร้านแจ้งค้างอยู่" }, 409);
    await notify(c.env, id, {
      kind: "evidence_request",
      title: ["ทีมงานขอดูหลักฐานการโอน", "Our team would like to see your transfer slip"],
      body: [`ออเดอร์ #${d.code} · กดยินยอมให้ทีมงานดูสลิปในหน้าออเดอร์`, `Order #${d.code} · allow our team to view the slip on the order page`],
      url: `/o/${d.order_id}`,
    });
  }
  c.set("audit", { detail: note ? `${ACTION_LABEL[action]}: ${note}` : ACTION_LABEL[action] });
  return c.json({ ok: true });
});

export default admin;
