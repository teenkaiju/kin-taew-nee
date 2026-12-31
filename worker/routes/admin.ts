import { Hono } from "hono";
import { todayCutoff } from "../services/payback.ts";
import type { AppEnv, Shop } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { getSlip } from "../services/storage.ts";
import { encryptLegacy } from "../services/cleanup.ts";
import { supportUnreadForTeam } from "./support.ts";
import { monthOverview } from "./admin-ops.ts";
import { imageUrl } from "../services/shops.ts";
import { giveCodeTokens } from "../services/shop-codes.ts";
import { getSettings } from "../services/tokens.ts";
import { bkkMonth, monthStart } from "../lib/bkk-time.ts";
import { freeUntil } from "../lib/platform-fee.ts";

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
       (SELECT COUNT(*) FROM disputes WHERE status = 'open') + (SELECT COUNT(*) FROM chat_reports WHERE status = 'open')
         + (SELECT COUNT(*) FROM refunds WHERE status = 'awaiting_transfer' AND deadline_at < unixepoch()) AS cases_open,
       (SELECT COUNT(*) FROM users WHERE role = 'customer') AS users,
       (SELECT COUNT(*) FROM token_topups WHERE status = 'pending') AS topups_pending,
       (SELECT COUNT(DISTINCT order_id) FROM chat_reports WHERE kind = 'review' AND status = 'open') AS reviews_reported,
       (SELECT COUNT(*) FROM platform_fees WHERE slip_status = 'pending' AND status IN ('unpaid','overdue')) AS bills_pending,
       (SELECT COUNT(*) FROM ad_banners WHERE status = 'active' AND review = 'pending') AS banners_pending,
       (SELECT COUNT(*) FROM order_problems WHERE status = 'escalated') AS problems_waiting,
       (SELECT COUNT(DISTINCT o.shop_id) FROM orders o WHERE o.platform_discount > 0 AND o.payback_id IS NULL AND o.paid_at IS NOT NULL
          AND o.status NOT IN ('cancelled','rejected') AND o.created_at < ?) AS payback_shops`
  )
    .bind(todayCutoff())
    .first();
  return c.json({ stats: { ...row, support_unread: await supportUnreadForTeam(c.env) }, month: await monthOverview(c.env, false) });
});

admin.get("/shops", async (c) => {
  const status = c.req.query("status") ?? "pending";
  const { results } = await c.env.DB.prepare(
    `SELECT s.id, s.name, s.description, s.phone, s.lat, s.lng, s.status, s.admin_note, s.cuisine, s.created_at, s.approved_at,
       s.accept_pickup, s.accept_delivery, s.accept_dinein, s.image_key, s.signup_code, s.token_balance,
       (SELECT k.months FROM shop_codes k WHERE k.code = s.signup_code) AS code_months,
       (SELECT k.tokens FROM shop_codes k WHERE k.code = s.signup_code) AS code_tokens,
       u.email AS owner_email, u.name AS owner_name,
       (SELECT COUNT(*) FROM menu_items m WHERE m.shop_id = s.id AND m.deleted_at IS NULL) AS menu_count
     FROM shops s JOIN users u ON u.id = s.owner_id WHERE s.status = ? ORDER BY s.created_at`
  )
    .bind(status)
    .all<Record<string, unknown>>();
  const month = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM shops WHERE approved_at >= ? AND demo_only = 0")
    .bind(monthStart(bkkMonth(now())))
    .first<{ n: number }>();
  return c.json({ shops: results.map(({ image_key, ...s }) => ({ ...s, image_url: imageUrl(image_key as string | null) })), approved_month: month?.n ?? 0 });
});

admin.post("/shops/:id/decision", async (c) => {
  const b = await c.req.json<{ decision?: string; note?: string }>();
  const map: Record<string, Shop["status"]> = { approve: "approved", changes: "changes_requested", reject: "rejected" };
  const status = map[b.decision ?? ""];
  if (!status) return c.json({ error: "decision ไม่ถูกต้อง" }, 400);
  // ช่วงใช้ฟรีเริ่มตอนอนุมัติครั้งแรก · อนุมัติซ้ำไม่ได้ฟรีใหม่
  const t = now();
  const { free_months } = await getSettings(c.env);
  // โค้ดที่ร้านใส่ตอนสมัคร: ใช้จำนวนที่มากกว่า · ใส่ก่อนโค้ดหมดเขตแล้วยังได้ตามที่บอกไว้
  const code = await c.env.DB.prepare("SELECT k.code, k.months, k.tokens FROM shops s JOIN shop_codes k ON k.code = s.signup_code WHERE s.id = ?")
    .bind(c.req.param("id"))
    .first<{ code: string; months: number; tokens: number }>();
  const months = Math.max(free_months, code?.months ?? 0);
  const r = await c.env.DB.prepare(
    "UPDATE shops SET status = ?1, admin_note = ?2, approved_at = ?3, free_until = CASE WHEN ?1 = 'approved' THEN COALESCE(free_until, ?4) ELSE free_until END WHERE id = ?5 AND closed_at IS NULL"
  )
    .bind(
      status,
      (b.note ?? "").slice(0, 300) || null,
      status === "approved" ? t : null,
      status === "approved" ? freeUntil(bkkMonth(t), months) : null,
      c.req.param("id")
    )
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบร้าน หรือเจ้าของปิดร้านถาวรแล้ว" }, 404);
  if (status === "approved" && code) await giveCodeTokens(c.env, c.req.param("id"), code.code, code.tokens);
  const label = { approve: "อนุมัติ", changes: "ขอให้แก้ไข", reject: "ไม่อนุมัติ" }[b.decision as "approve"];
  c.set("audit", { detail: b.note ? `${label}: ${b.note.slice(0, 120)}` : label });
  return c.json({ ok: true });
});

// ---------- เรื่องร้องเรียนและธง ----------
admin.get("/disputes", async (c) => {
  const status = c.req.query("status") === "closed" ? "closed" : "open";
  const { results } = await c.env.DB.prepare(
    `SELECT d.*, o.code, o.slip_check, o.paid_at, o.slip_uploaded_at, o.slip_key IS NOT NULL AS has_slip, d.slip_shared_at IS NOT NULL AS slip_shared,
       s.name AS shop_name, s.false_reports, u.name AS customer_name, u.email AS customer_email, u.verify_mode,
       (SELECT COUNT(*) FROM orders x WHERE x.customer_id = d.customer_id AND x.status = 'completed') AS customer_completed,
       (SELECT COUNT(*) FROM disputes y WHERE y.shop_id = d.shop_id AND y.kind = 'payment_not_received') AS shop_reports,
       (SELECT r.slip_key IS NOT NULL FROM refunds r WHERE r.order_id = d.order_id) AS has_refund_slip
     FROM disputes d JOIN orders o ON o.id = d.order_id JOIN shops s ON s.id = d.shop_id JOIN users u ON u.id = d.customer_id
     WHERE ${status === "open" ? "d.status = 'open'" : "d.status != 'open'"} ORDER BY d.created_at DESC LIMIT 50`
  ).all<Record<string, any>>();
  return c.json({
    disputes: results.map(({ slip_shared_at, ...d }) => {
      const check = d.slip_check ? JSON.parse(d.slip_check) : null;
      // ส่งเฉพาะผลตรวจที่ไม่ใช่ข้อมูลเงิน
      return {
        ...d,
        shared_at: slip_shared_at ?? null,
        slip_check: check
          ? {
              qr_read: !!check.qr_read,
              uploaded_after_qr_expiry: !!check.uploaded_after_qr_expiry,
              verdict: check.verdict,
              reasons: check.reasons,
              bank_name: check.bank_name,
              bank_code: check.bank_code,
            }
          : null,
      };
    }),
  });
});

// ดูสลิปในข้อพิพาท: ได้เฉพาะเมื่อเจ้าของสลิปกดยินยอมแล้ว และเรื่องยังเปิดอยู่
admin.get("/disputes/:id/slip", async (c) => {
  const d = await c.env.DB.prepare(
    `SELECT d.kind, d.status, d.slip_shared_at, o.slip_key, (SELECT r.slip_key FROM refunds r WHERE r.order_id = d.order_id) AS refund_slip_key
     FROM disputes d JOIN orders o ON o.id = d.order_id WHERE d.id = ?`
  )
    .bind(c.req.param("id"))
    .first<{ kind: string; status: string; slip_shared_at: number | null; slip_key: string | null; refund_slip_key: string | null }>();
  if (!d || d.status !== "open" || !d.slip_shared_at) return c.text("ยังไม่ได้รับความยินยอมให้ดูสลิป", 403);
  const key = d.kind === "payment_not_received" ? d.slip_key : d.refund_slip_key;
  const obj = key ? await getSlip(c.env, key) : null;
  if (!obj) return c.text("not found", 404);
  return c.body(obj.body, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, no-store" });
});

admin.post("/disputes/:id/resolve", async (c) => {
  const b = await c.req.json<{ outcome?: string; note?: string }>();
  const d = await c.env.DB.prepare("SELECT * FROM disputes WHERE id = ? AND status = 'open'")
    .bind(c.req.param("id"))
    .first<{ id: string; kind: string; order_id: string; shop_id: string; customer_id: string }>();
  if (!d) return c.json({ error: "ไม่พบเรื่องที่เปิดอยู่" }, 404);
  const t = now();
  const note = (b.note ?? "").slice(0, 300) || null;
  // ทุกคำสั่งทำเฉพาะเมื่อเรื่องยังเปิดอยู่ และปิดเรื่องเป็นคำสั่งสุดท้าย: แอดมินสองคนตัดสินพร้อมกัน = นับคนแรกคนเดียว
  const db = c.env.DB;
  const open = "EXISTS (SELECT 1 FROM disputes WHERE id = ? AND status = 'open')";
  const effects: D1PreparedStatement[] = [];
  let closeAs: "resolved_ok" | "resolved_fake" | "closed_unclear";
  if (b.outcome === "ok") closeAs = "resolved_ok";
  else if (b.outcome === "fake") closeAs = "resolved_fake";
  else if (b.outcome === "unclear") closeAs = "closed_unclear";
  else return c.json({ error: "outcome ไม่ถูกต้อง" }, 400);

  if (d.kind === "payment_not_received") {
    if (b.outcome === "ok") {
      // เงินเข้าจริง ร้านแจ้งผิด → ปลดธงลูกค้า นับสถิติร้าน
      effects.push(
        db.prepare(`UPDATE users SET verify_mode = 0 WHERE id = ? AND ${open}`).bind(d.customer_id, d.id),
        db.prepare(`UPDATE shops SET false_reports = false_reports + 1 WHERE id = ? AND ${open}`).bind(d.shop_id, d.id)
      );
    } else if (b.outcome === "fake") {
      // สลิปปลอม → ระงับบัญชีลูกค้า และตัด session ทั้งหมด
      effects.push(
        db.prepare(`UPDATE users SET suspended_at = ? WHERE id = ? AND ${open}`).bind(t, d.customer_id, d.id),
        db.prepare(`DELETE FROM sessions WHERE user_id = ? AND ${open}`).bind(d.customer_id, d.id)
      );
    } else effects.push(db.prepare(`UPDATE users SET verify_mode = 1 WHERE id = ? AND ${open}`).bind(d.customer_id, d.id));
  } else if (b.outcome === "ok") {
    // ลูกค้าแจ้งยังไม่ได้เงินคืน · ตรวจแล้วร้านโอนจริง → ปิดเรื่องคืนเงิน ลบเลขบัญชี
    effects.push(
      db
        .prepare(
          `UPDATE refunds SET status = 'done', account_no = NULL, account_name = NULL, bank = NULL, updated_at = ? WHERE order_id = ? AND status = 'disputed' AND ${open}`
        )
        .bind(t, d.order_id, d.id)
    );
  } else {
    // ร้านยังไม่ได้โอนจริง → ให้ร้านโอนใหม่ภายใน 24 ชม.
    effects.push(
      db
        .prepare(
          `UPDATE refunds SET status = 'awaiting_transfer', slip_key = NULL, deadline_at = ?, updated_at = ? WHERE order_id = ? AND status = 'disputed' AND ${open}`
        )
        .bind(t + 24 * 3600, t, d.order_id, d.id)
    );
  }
  const res = await db.batch([
    ...effects,
    db.prepare("UPDATE disputes SET status = ?, admin_note = ?, resolved_at = ? WHERE id = ? AND status = 'open'").bind(closeAs, note, t, d.id),
  ]);
  if (!res.at(-1)!.meta.changes) return c.json({ error: "เรื่องนี้มีคนตัดสินไปแล้ว รีเฟรชดูอีกครั้ง" }, 409);
  const outcome = { ok: "ตรวจแล้วถูกต้อง", fake: "สลิปปลอม/ไม่ได้โอนจริง", unclear: "หลักฐานไม่ชัด" }[b.outcome as "ok"];
  c.set("audit", { target_type: "order", target_id: d.order_id, detail: `ตัดสิน: ${outcome}` });
  return c.json({ ok: true });
});

admin.get("/refunds/overdue", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT r.id, r.deadline_at, o.code, s.id AS shop_id, s.name AS shop_name, s.phone AS shop_phone FROM refunds r
     JOIN orders o ON o.id = r.order_id JOIN shops s ON s.id = o.shop_id
     WHERE r.status = 'awaiting_transfer' AND r.deadline_at < ? ORDER BY r.deadline_at`
  )
    .bind(now())
    .all();
  return c.json({ refunds: results });
});

// เข้ารหัสข้อมูลเก่าทันที (ปกติ cron ทำทุกคืน) — ผลลัพธ์เป็นแค่จำนวนแถว ไม่มีข้อมูลเงิน
admin.post("/maintenance/encrypt", async (c) => c.json(await encryptLegacy(c.env)));

export default admin;
