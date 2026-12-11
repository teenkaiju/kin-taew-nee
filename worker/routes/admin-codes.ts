import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { COUNTED_USE, type DiscountCode } from "../services/discounts.ts";
import { describeDiscount } from "../../shared/discount.ts";
import { bkkMonth, monthStart } from "../lib/bkk-time.ts";
import { notify } from "../services/notify.ts";

/**
 * การใช้โค้ดส่วนลด (แอปเจ้าของเว็บ)
 * เห็นแค่จำนวนครั้งที่ใช้ ไม่เห็นยอดขายหรือยอดเงินของร้าน (ดู docs/PRODUCT-RULES.md)
 */
const adminCodes = new Hono<AppEnv>();
adminCodes.use("*", requireUser, requireAdmin);

/** เกณฑ์ใช้ผิดปกติ: บัญชีที่เพิ่งสมัคร (ไม่เกิน 3 วัน) ใช้โค้ดเดียวกันตั้งแต่ 5 บัญชีภายใน 1 ชั่วโมง ในรอบ 7 วัน */
const ABUSE_MIN_ACCOUNTS = 5;

export type Row = DiscountCode & { shop_name: string; used: number; month_uses: number };

export function statusOf(r: Row, t: number, abnormal: boolean) {
  if (r.admin_suspended_at) return "suspended";
  if (abnormal) return "abnormal";
  if (!r.active) return "off";
  if (r.ends_at != null && r.ends_at < t) return "expired";
  if (r.total_limit != null && r.used >= r.total_limit) return "used_up";
  if (r.starts_at > t) return "scheduled";
  return "active";
}

adminCodes.get("/discount-codes", async (c) => {
  const t = now();
  const month = monthStart(bkkMonth(t));
  const { results } = await c.env.DB.prepare(
    `SELECT c.*, s.name AS shop_name,
       (SELECT COUNT(*) FROM orders o WHERE o.discount_code_id = c.id AND ${COUNTED_USE}) AS used,
       (SELECT COUNT(*) FROM orders o WHERE o.discount_code_id = c.id AND o.paid_at >= ? AND o.status NOT IN ('cancelled','rejected')) AS month_uses
     FROM discount_codes c JOIN shops s ON s.id = c.shop_id
     ORDER BY c.admin_suspended_at IS NULL, c.active DESC, c.created_at DESC LIMIT 300`
  )
    .bind(t - 30 * 60, month)
    .all<Row>();

  const abuse = await c.env.DB.prepare(
    `SELECT o.discount_code_id AS id, o.created_at / 3600 AS hour, COUNT(DISTINCT o.customer_id) AS accounts
     FROM orders o JOIN users u ON u.id = o.customer_id
     WHERE o.discount_code_id IS NOT NULL AND o.created_at >= ? AND u.created_at >= o.created_at - 3 * 86400 AND ${COUNTED_USE}
     GROUP BY o.discount_code_id, o.created_at / 3600 HAVING COUNT(DISTINCT o.customer_id) >= ?`
  )
    .bind(t - 7 * 86400, t - 30 * 60, ABUSE_MIN_ACCOUNTS)
    .all<{ id: string; hour: number; accounts: number }>();
  const flagged = new Map<string, number>();
  for (const a of abuse.results) flagged.set(a.id, Math.max(flagged.get(a.id) ?? 0, a.accounts));

  const totals = await c.env.DB.prepare(
    `SELECT COUNT(*) AS orders, SUM(CASE WHEN discount_code_id IS NOT NULL THEN 1 ELSE 0 END) AS with_code
     FROM orders WHERE paid_at >= ? AND status NOT IN ('cancelled','rejected')`
  )
    .bind(month)
    .first<{ orders: number; with_code: number | null }>();

  const codes = results.map((r) => {
    const abnormal = flagged.get(r.id) ?? 0;
    return {
      id: r.id,
      shop_id: r.shop_id,
      shop_name: r.shop_name,
      code: r.code,
      description: describeDiscount(r),
      used: r.used,
      total_limit: r.total_limit,
      month_uses: r.month_uses,
      ends_at: r.ends_at,
      status: statusOf(r, t, abnormal > 0 && !r.admin_suspended_at),
      abnormal_accounts: abnormal || null,
      suspend_reason: r.admin_suspend_reason,
      suspended_at: r.admin_suspended_at,
    };
  });
  const live = codes.filter((x) => x.status === "active" || x.status === "abnormal");
  return c.json({
    codes,
    summary: {
      shops_with_codes: new Set(live.map((x) => x.shop_id)).size,
      active_codes: live.length,
      month_uses: codes.reduce((n, x) => n + x.month_uses, 0),
      month_orders: totals?.orders ?? 0,
      month_orders_with_code: totals?.with_code ?? 0,
    },
  });
});

adminCodes.post("/discount-codes/:id/suspend", async (c) => {
  const b = await c.req.json<{ reason?: string }>();
  const reason = (b.reason ?? "").trim().slice(0, 300);
  if (reason.length < 5) return c.json({ error: "ใส่เหตุผลที่ระงับโค้ด (ร้านจะเห็นข้อความนี้)" }, 400);
  const row = await c.env.DB.prepare(`SELECT c.code, c.shop_id, s.owner_id FROM discount_codes c JOIN shops s ON s.id = c.shop_id WHERE c.id = ?`)
    .bind(c.req.param("id"))
    .first<{ code: string; shop_id: string; owner_id: string }>();
  if (!row) return c.json({ error: "ไม่พบโค้ด" }, 404);
  const t = now();
  await c.env.DB.prepare("UPDATE discount_codes SET admin_suspended_at = ?, admin_suspend_reason = ?, active = 0, updated_at = ? WHERE id = ?")
    .bind(t, reason, t, c.req.param("id"))
    .run();
  await notify(c.env, row.owner_id, {
    kind: "code_suspended",
    title: [`โค้ด ${row.code} ถูกระงับ`, `Code ${row.code} was suspended`],
    body: [`เหตุผล: ${reason}`, `Reason: ${reason}`],
    url: "/shop/discounts",
  });
  return c.json({ ok: true });
});

adminCodes.post("/discount-codes/:id/unsuspend", async (c) => {
  const r = await c.env.DB.prepare(
    "UPDATE discount_codes SET admin_suspended_at = NULL, admin_suspend_reason = NULL, updated_at = ? WHERE id = ? AND admin_suspended_at IS NOT NULL"
  )
    .bind(now(), c.req.param("id"))
    .run();
  if (!r.meta.changes) return c.json({ error: "โค้ดนี้ไม่ได้ถูกระงับ" }, 404);
  return c.json({ ok: true });
});

export default adminCodes;
