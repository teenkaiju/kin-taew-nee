import { Hono } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { getSettings } from "../services/tokens.ts";
import { pushConfigured } from "../services/notify.ts";
import { supportUnreadForTeam } from "./support.ts";
import { cleanKinds, maskEmail, normalizeOrderCode, parsePrefs } from "../../shared/admin-alerts.ts";
import { bkkMonth, monthStart, nextMonth } from "../lib/bkk-time.ts";
import { PLATFORM_TIERS, feeForMonth } from "../lib/platform-fee.ts";

/**
 * แอดมิน: งานที่ต้องจัดการ + เช็กลิสต์ก่อนเปิดใช้จริง · ค้นหาออเดอร์ด้วยรหัส · ตั้งค่าแจ้งเตือนของตัวเอง
 * ไม่มีข้อมูลเงิน/สลิปในคำตอบ (PRODUCT-RULES: แอดมินเห็นแค่จำนวนและสถานะ)
 */
const ops = new Hono<AppEnv>();
ops.use("*", requireUser, requireAdmin);

/** สลิปที่ร้านค้างตรวจนานเกินนี้ (วินาที) ขึ้นในรายการต้องจัดการ */
export const STALE_SLIP_ADMIN = 15 * 60;

const DEMO_SHOPS = "SELECT id FROM shops WHERE demo_only = 1";

export type LaunchItem = { key: "google" | "payout" | "push" | "dev_login" | "shop" | "demo"; ok: boolean; optional?: boolean; n?: number };

/** เช็กลิสต์ก่อนเปิดใช้จริง — บอกแค่ตั้งแล้วหรือยัง ไม่ส่งค่าที่ตั้งไว้ */
export async function launchChecklist(env: Env): Promise<LaunchItem[]> {
  const s = await getSettings(env);
  const shops = await env.DB.prepare("SELECT COUNT(*) AS n FROM shops WHERE status = 'approved' AND demo_only = 0").first<{ n: number }>();
  return [
    { key: "google", ok: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) },
    { key: "payout", ok: Boolean(s.topup_promptpay_id && s.topup_promptpay_name) },
    { key: "push", ok: pushConfigured(env) },
    { key: "dev_login", ok: env.DEV_LOGIN !== "true" },
    { key: "shop", ok: (shops?.n ?? 0) > 0, n: shops?.n ?? 0 },
    // ผู้ใช้ขอให้เก็บโหมดทดลองไว้ก่อน → แสดงให้รู้ แต่ไม่นับว่าค้าง
    { key: "demo", ok: env.DEMO_LOGIN !== "true", optional: true },
  ];
}

/** งานค้างทุกประเภทในที่เดียว (demo = นับเฉพาะชุดทดลอง) */
export async function todoData(env: Env, demo: boolean) {
  const t = now();
  const inShops = demo ? `IN (${DEMO_SHOPS})` : `NOT IN (${DEMO_SHOPS})`;
  const row = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM shops WHERE status = 'pending' AND demo_only = ?1) AS shops_pending,
       (SELECT MIN(created_at) FROM shops WHERE status = 'pending' AND demo_only = ?1) AS shops_oldest,
       (SELECT COUNT(*) FROM disputes WHERE status = 'open' AND shop_id ${inShops}) AS disputes_open,
       (SELECT MIN(created_at) FROM disputes WHERE status = 'open' AND shop_id ${inShops}) AS disputes_oldest,
       (SELECT COUNT(*) FROM disputes WHERE status = 'open' AND kind = 'payment_not_received' AND shop_id ${inShops}) AS disputes_payment,
       (SELECT COUNT(*) FROM disputes WHERE status = 'open' AND kind = 'refund_not_received' AND shop_id ${inShops}) AS disputes_refund,
       (SELECT COUNT(*) FROM refunds r JOIN orders o ON o.id = r.order_id
          WHERE r.status = 'awaiting_transfer' AND r.deadline_at < ?2 AND o.shop_id ${inShops}) AS refunds_overdue,
       (SELECT COUNT(*) FROM token_topups WHERE status = 'pending' AND shop_id ${inShops}) AS topups_pending,
       (SELECT COUNT(*) FROM ad_banners WHERE status = 'active' AND review = 'pending' AND shop_id ${inShops}) AS banners_pending`
  )
    .bind(demo ? 1 : 0, t)
    .first<Record<string, number | null>>();
  const { results: stale } = await env.DB.prepare(
    `SELECT s.id, s.name, COUNT(*) AS n, MIN(COALESCE(o.slip_uploaded_at, o.paid_claimed_at, o.updated_at)) AS oldest
     FROM orders o JOIN shops s ON s.id = o.shop_id
     WHERE o.status = 'slip_review' AND COALESCE(o.slip_uploaded_at, o.paid_claimed_at, o.updated_at) < ? AND s.demo_only = ?
     GROUP BY s.id ORDER BY oldest LIMIT 5`
  )
    .bind(t - STALE_SLIP_ADMIN, demo ? 1 : 0)
    .all<{ id: string; name: string; n: number; oldest: number }>();
  return {
    now: t,
    todo: {
      ...row,
      support_unread: demo ? 0 : await supportUnreadForTeam(env),
      stale_slips: stale,
    },
  };
}

/**
 * ภาพรวมเดือนนี้ (เวลาไทย) สำหรับหน้าแรกแอดมิน: นับออเดอร์ · ค่าแพลตฟอร์มโดยประมาณ (รายได้ของแพลตฟอร์มเอง)
 * · Token ที่ร้านใช้กับโฆษณา (สุทธิหลังคืน) · จำนวนร้านในแต่ละขั้นค่าแพลตฟอร์ม
 * ไม่มียอดขายหรือยอดเงินของร้าน (SECURITY: แอดมินเห็นแค่จำนวนและสถานะ)
 */
export async function monthOverview(env: Env, demo: boolean) {
  const t = now();
  const month = bkkMonth(t);
  const start = monthStart(month);
  const end = monthStart(nextMonth(month));
  const inShops = demo ? `IN (${DEMO_SHOPS})` : `NOT IN (${DEMO_SHOPS})`;
  const [row, shops] = await Promise.all([
    env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM orders WHERE created_at >= ?1 AND created_at < ?2 AND shop_id ${inShops}
            AND status NOT IN ('cancelled','pending_payment','awaiting_slip')) AS orders_month,
         (SELECT COALESCE(-SUM(delta), 0) FROM token_ledger WHERE kind IN ('ad_click','ad_banner','ad_refund')
            AND created_at >= ?1 AND created_at < ?2 AND shop_id ${inShops}) AS ad_tokens_month`
    )
      .bind(start, end)
      .first<{ orders_month: number; ad_tokens_month: number }>(),
    env.DB.prepare(
      `SELECT s.approved_at,
         (SELECT COUNT(*) FROM orders o WHERE o.shop_id = s.id AND o.status = 'completed' AND o.created_at >= ?1 AND o.created_at < ?2) AS completed
       FROM shops s WHERE s.status = 'approved' AND s.demo_only = ?3`
    )
      .bind(start, end, demo ? 1 : 0)
      .all<{ approved_at: number | null; completed: number }>(),
  ]);
  const counts = PLATFORM_TIERS.map(() => 0);
  let firstMonth = 0;
  let fee = 0;
  for (const s of shops.results) {
    const f = feeForMonth(s.completed, (s.approved_at ?? 0) >= start);
    fee += f.fee;
    if (f.tier === 0) firstMonth++;
    else counts[f.tier - 1]++;
  }
  let min = 0;
  const tiers = PLATFORM_TIERS.map((x, i) => {
    const r = { tier: i + 1, min, max: Number.isFinite(x.max) ? x.max : null, fee: x.fee, shops: counts[i] };
    min = x.max + 1;
    return r;
  });
  return {
    month,
    orders_month: row?.orders_month ?? 0,
    fee_estimate: fee,
    ad_tokens_month: Math.max(0, row?.ad_tokens_month ?? 0),
    tiers,
    first_month: firstMonth,
  };
}

/** ค้นหาออเดอร์ด้วยรหัส: สถานะ เวลา ร้าน ลูกค้า (อีเมลปิดบางส่วน) — ไม่มียอดเงิน รายการอาหาร หรือสลิป */
export async function lookupOrder(env: Env, rawCode: string, demo: boolean) {
  const code = normalizeOrderCode(rawCode);
  if (code.length < 4) return null;
  const o = await env.DB.prepare(
    `SELECT o.id, o.code, o.status, o.method, o.pay_method, o.queue_no, o.created_at, o.slip_uploaded_at, o.paid_claimed_at, o.paid_at,
       o.updated_at, o.pickup_at, o.reject_reason, o.cancel_reason,
       s.id AS shop_id, s.name AS shop_name, s.phone AS shop_phone, s.demo_only,
       u.id AS customer_id, u.name AS customer_name, u.email AS customer_email, u.verify_mode, u.suspended_at,
       (SELECT COUNT(*) FROM orders x WHERE x.customer_id = o.customer_id AND x.created_at <= o.created_at) AS customer_nth,
       (SELECT r.status FROM refunds r WHERE r.order_id = o.id) AS refund_status
     FROM orders o JOIN shops s ON s.id = o.shop_id JOIN users u ON u.id = o.customer_id
     WHERE o.code = ? AND s.demo_only = ?`
  )
    .bind(code, demo ? 1 : 0)
    .first<Record<string, any>>();
  if (!o) return null;
  const { results: disputes } = await env.DB.prepare("SELECT id, kind, status, created_at FROM disputes WHERE order_id = ? ORDER BY created_at")
    .bind(o.id)
    .all();
  const { customer_email, demo_only: _d, ...rest } = o;
  return { ...(rest as Record<string, unknown>), id: String(o.id), code: String(o.code), customer_email: maskEmail(customer_email), disputes };
}

ops.get("/todo", async (c) => c.json({ ...(await todoData(c.env, false)), launch: await launchChecklist(c.env) }));

ops.get("/orders/by-code/:code", async (c) => {
  const order = await lookupOrder(c.env, c.req.param("code"), false);
  if (!order) return c.json({ error: "ไม่พบออเดอร์รหัสนี้" }, 404);
  c.set("audit", { target_type: "order", target_id: order.id, detail: `ค้นหาออเดอร์ #${order.code}` });
  return c.json({ order });
});

// ---------- ตั้งค่าแจ้งเตือนของแอดมินคนนี้ ----------
ops.get("/alerts", async (c) => {
  const row = await c.env.DB.prepare("SELECT kinds, quiet FROM admin_alert_prefs WHERE user_id = ?")
    .bind(c.var.user!.id)
    .first<{ kinds: string; quiet: number }>();
  return c.json({ prefs: parsePrefs(row ?? null), push_ready: pushConfigured(c.env) });
});

ops.put("/alerts", async (c) => {
  const b = await c.req.json<{ kinds?: unknown; quiet?: unknown }>().catch(() => ({}) as { kinds?: unknown; quiet?: unknown });
  const kinds = cleanKinds(b.kinds);
  const quiet = b.quiet === false ? 0 : 1;
  await c.env.DB.prepare(
    `INSERT INTO admin_alert_prefs (user_id, kinds, quiet, updated_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(user_id) DO UPDATE SET kinds = ?2, quiet = ?3, updated_at = ?4`
  )
    .bind(c.var.user!.id, JSON.stringify(kinds), quiet, now())
    .run();
  return c.json({ prefs: { kinds, quiet: quiet === 1 } });
});

export default ops;
