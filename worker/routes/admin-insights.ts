/** ตัวเลขของเว็บแอดมิน: คนออนไลน์ ผู้ใช้ ร้าน (หน้า "ผู้ใช้และร้าน") · เงินของแพลตฟอร์ม · สถิติโฆษณา
 *  ไม่มียอดขายหรือยอดเงินออเดอร์ของร้าน (PRODUCT-RULES) เงินในไฟล์นี้คือค่าบริการและ Token ที่ร้านจ่ายให้แพลตฟอร์มเท่านั้น */
import { NOT_SKIPPED, ids, skipUsers } from "../services/pick.ts";
import { Hono } from "hono";
import type { AppEnv, Env, Shop } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { onlineNow } from "../services/presence.ts";
import { holdState } from "../../shared/shop-hold.ts";
import { isShopOpen } from "../../shared/hours.ts";
import { addDays, bkkYmd } from "../../shared/closures.ts";
import { bkkMonth, monthStart, nextMonth, prevMonth } from "../lib/bkk-time.ts";
import { funnelDays } from "../services/funnel.ts";
import { imageUrl } from "../services/shops.ts";

const ins = new Hono<AppEnv>();
ins.use("*", requireUser, requireAdmin);

const OFF = 7 * 3600;
const startOf = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`) / 1000 - OFF;
const PAID = "o.status NOT IN ('cancelled','rejected','pending_payment','awaiting_slip')";
const REAL_ORDER = `FROM orders o JOIN shops s ON s.id = o.shop_id WHERE s.demo_only = 0 AND ${PAID}`;
const REAL_USER = "u.role = 'customer' AND u.is_demo = 0 AND u.deleted_at IS NULL";
export const RANGES = [1, 7, 30];

/** ผู้ใช้ ลูกค้าใหม่ คนที่สั่ง และออเดอร์ ของช่วงนี้เทียบกับช่วงก่อนหน้า พร้อมรายวัน */
export async function activity(env: Env, days: number, t = now()) {
  const today = bkkYmd(t);
  const from = addDays(today, -(days - 1));
  const before = addDays(from, -days);
  const [a, b, c] = [startOf(from), startOf(before), t];
  const dayOf = (col: string) => `date(${col} + ${OFF}, 'unixepoch')`;
  // ข้อมูลการเข้าใช้อยู่ฐานสถิติ ชื่อบัญชีอยู่ฐานหลัก → ส่งรายการบัญชีที่ไม่นับ (แอดมิน ทดลอง ลบแล้ว) ไปตัดออก
  const [skip, skipAdmins] = await Promise.all([skipUsers(env, REAL_USER), skipUsers(env, "u.role != 'admin'")]);
  const [used, sum, act, fresh, orders, via, again] = await env.DB.batch<Record<string, any>>([
    env.DB.prepare(
      `SELECT COUNT(DISTINCT CASE WHEN day >= ?1 THEN user_id END) AS active, COUNT(DISTINCT CASE WHEN day < ?1 THEN user_id END) AS active_before
       FROM usage_days WHERE day >= ?2 AND ${NOT_SKIPPED("user_id", "?3")}`
    ).bind(from, before, skip),
    env.DB.prepare(
      `SELECT
        (SELECT COUNT(*) FROM users u WHERE ${REAL_USER} AND u.created_at >= ?1) AS fresh,
        (SELECT COUNT(*) FROM users u WHERE ${REAL_USER} AND u.created_at >= ?2 AND u.created_at < ?1) AS fresh_before,
        (SELECT COUNT(DISTINCT o.customer_id) ${REAL_ORDER} AND o.created_at >= ?1) AS buyers,
        (SELECT COUNT(DISTINCT o.customer_id) ${REAL_ORDER} AND o.created_at >= ?2 AND o.created_at < ?1) AS buyers_before,
        (SELECT COUNT(*) ${REAL_ORDER} AND o.created_at >= ?1) AS orders,
        (SELECT COUNT(*) ${REAL_ORDER} AND o.created_at >= ?2 AND o.created_at < ?1) AS orders_before`
    ).bind(a, b),
    env.DB.prepare(`SELECT day, COUNT(*) AS n FROM usage_days WHERE day >= ?1 AND ${NOT_SKIPPED("user_id", "?2")} GROUP BY day`).bind(from, skip),
    env.DB.prepare(`SELECT ${dayOf("u.created_at")} AS day, COUNT(*) AS n FROM users u WHERE ${REAL_USER} AND u.created_at >= ? GROUP BY 1`).bind(a),
    env.DB.prepare(`SELECT ${dayOf("o.created_at")} AS day, COUNT(*) AS n ${REAL_ORDER} AND o.created_at >= ? GROUP BY 1`).bind(a),
    env.DB.prepare(`SELECT via, COUNT(DISTINCT user_id) AS n FROM presence_hours WHERE day >= ?1 AND ${NOT_SKIPPED("user_id", "?2")} GROUP BY via`).bind(
      from,
      skipAdmins
    ),
    // กลับมาสั่งซ้ำ: คนที่สั่งในช่วงนี้ เคยสั่งมาก่อนหรือสั่งเกิน 1 ครั้ง
    env.DB.prepare(
      `SELECT COUNT(*) AS buyers, SUM(n > 1) AS again FROM (SELECT o.customer_id, COUNT(*) AS n, MAX(o.created_at) AS last ${REAL_ORDER} GROUP BY o.customer_id HAVING last >= ?)`
    ).bind(a),
  ]);
  const at = (r: D1Result<Record<string, any>>, day: string) => (r.results.find((x) => x.day === day)?.n as number) ?? 0;
  const r = again.results[0] as { buyers: number; again: number | null };
  return {
    days,
    sum: { ...used.results[0], ...sum.results[0] } as Record<string, any>,
    series: Array.from({ length: days }, (_, i) => addDays(from, i)).map((day) => ({
      day,
      active: at(act, day),
      fresh: at(fresh, day),
      orders: at(orders, day),
    })),
    via: Object.fromEntries((via.results as { via: string; n: number }[]).map((x) => [x.via, x.n])),
    repeat: r.buyers ? Math.round(((r.again ?? 0) / r.buyers) * 100) : null,
    until: c,
  };
}

/** ร้านแยกตามสถานะตอนนี้ + ร้านที่ไม่มีออเดอร์ 7 วัน */
export async function shopsNow(env: Env, t = now()) {
  const { results } = await env.DB.prepare(
    `SELECT s.*, (SELECT MAX(o.created_at) FROM orders o WHERE o.shop_id = s.id AND o.paid_at IS NOT NULL) AS last_order_at
     FROM shops s WHERE s.demo_only = 0 AND s.status IN ('approved', 'pending')`
  ).all<Shop & { last_order_at: number | null }>();
  const live = results.filter((s) => s.status === "approved");
  const held = live.filter((s) => holdState(s, t));
  const open = live.filter((s) => !holdState(s, t) && isShopOpen(s, t));
  const quiet = live.filter((s) => (s.approved_at ?? 0) < t - 7 * 86400 && (s.last_order_at ?? 0) < t - 7 * 86400);
  return {
    total: results.length,
    open: open.length,
    closed: live.length - held.length - open.length,
    held: held.length,
    pending: results.length - live.length,
    quiet: quiet.map((s) => ({ id: s.id, name: s.name })),
  };
}

ins.get("/pulse", async (c) => {
  const [online, shops, today] = await Promise.all([onlineNow(c.env), shopsNow(c.env), funnelDays(c.env, now(), 1)]);
  const day = bkkYmd(now());
  const r = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM usage_days WHERE day = ?").bind(day).first<{ n: number }>();
  const f = today[0];
  return c.json({
    online,
    shops,
    funnel: { open: Math.max(r?.n ?? 0, f.view_shop), view_shop: f.view_shop, add_cart: f.add_cart, paid: f.slips },
    orders_today: f.orders,
  });
});

ins.get("/activity", async (c) => {
  const d = Number(c.req.query("days"));
  return c.json(await activity(c.env, RANGES.includes(d) ? d : 7));
});

// ---------- เงินของแพลตฟอร์ม ----------
/** เงินเข้า 6 เดือน (บาท): ค่าบริการที่จ่ายแล้ว และเติม Token · เงินออก: ส่วนลดจากโค้ดของแอป */
export async function moneyOverview(env: Env, t = now()) {
  const month = bkkMonth(t);
  const months = [month];
  while (months.length < 6) months.unshift(prevMonth(months[0]));
  const from = monthStart(months[0]);
  const m = (col: string) => `strftime('%Y-%m', ${col} + ${OFF}, 'unixepoch')`;
  const [fees, tokens, cut, gift, due] = await env.DB.batch<Record<string, any>>([
    env.DB.prepare(
      `SELECT ${m("f.paid_at")} AS m, SUM(f.fee) AS n FROM platform_fees f JOIN shops s ON s.id = f.shop_id WHERE f.status = 'paid' AND f.free = 0 AND f.paid_at >= ? AND s.demo_only = 0 GROUP BY 1`
    ).bind(from),
    env.DB.prepare(
      `SELECT ${m("p.decided_at")} AS m, SUM(COALESCE(p.pay, p.amount)) AS n FROM token_topups p JOIN shops s ON s.id = p.shop_id WHERE p.status = 'approved' AND p.decided_at >= ? AND s.demo_only = 0 GROUP BY 1`
    ).bind(from),
    env.DB.prepare(`SELECT COALESCE(SUM(o.platform_discount), 0) AS n ${REAL_ORDER} AND o.created_at >= ?`).bind(monthStart(month)),
    env.DB.prepare(
      `SELECT COALESCE(SUM(CASE WHEN l.kind != 'topup' THEN l.delta END), 0) + COALESCE((SELECT SUM(p.bonus) FROM token_topups p WHERE p.status = 'approved' AND p.decided_at >= ?1), 0) AS n
       FROM token_ledger l JOIN shops s ON s.id = l.shop_id WHERE s.demo_only = 0 AND l.created_at >= ?1 AND (l.kind IN ('referral', 'signup_code') OR (l.kind = 'admin_adjust' AND l.delta > 0))`
    ).bind(monthStart(month)),
    env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM platform_fees f JOIN shops s ON s.id = f.shop_id WHERE s.demo_only = 0 AND f.free = 0 AND f.status IN ('unpaid', 'overdue') AND COALESCE(f.slip_status, '') != 'pending') AS bills,
              (SELECT COALESCE(SUM(f.fee), 0) FROM platform_fees f JOIN shops s ON s.id = f.shop_id WHERE s.demo_only = 0 AND f.free = 0 AND f.status IN ('unpaid', 'overdue') AND COALESCE(f.slip_status, '') != 'pending') AS bills_baht,
              (SELECT COUNT(*) FROM platform_fees f JOIN shops s ON s.id = f.shop_id WHERE s.demo_only = 0 AND f.status IN ('unpaid', 'overdue') AND f.slip_status = 'pending') AS bill_slips,
              (SELECT COUNT(*) FROM token_topups p JOIN shops s ON s.id = p.shop_id WHERE s.demo_only = 0 AND p.status = 'pending') AS slips`
    ),
  ]);
  const at = (r: D1Result<Record<string, any>>, k: string) => (r.results.find((x) => x.m === k)?.n as number) ?? 0;
  return {
    month,
    until: monthStart(nextMonth(month)),
    months: months.map((k) => ({ month: k, fees: at(fees, k), tokens: at(tokens, k) })),
    discount: Math.round((cut.results[0].n as number) / 100),
    gift_tokens: gift.results[0].n as number,
    due: due.results[0],
  };
}
ins.get("/money", async (c) => c.json(await moneyOverview(c.env)));

// ---------- โฆษณา ----------
const AD_DAYS = 30;
type AdRow = {
  id: string;
  kind: "banner" | "card";
  shop_id: string;
  shop_name: string;
  live: number;
  review: string | null;
  people: number;
  tapped: number;
  ordered: number;
  views: number;
  tokens: number;
  today: number;
  budget: number;
  billing: string;
  ends_at: number | null;
  image_url: string | null;
};

/** โฆษณาที่มีการเคลื่อนไหวใน 30 วัน + ที่ขึ้นอยู่หรือรอตรวจ · people = คนไม่ซ้ำ */
export async function adList(env: Env, t = now()): Promise<AdRow[]> {
  const from = addDays(bkkYmd(t), -(AD_DAYS - 1));
  const { results: seen } = await env.DB.prepare(
    `SELECT ad, COUNT(DISTINCT viewer) AS people, COUNT(DISTINCT CASE WHEN tapped THEN viewer END) AS tapped,
       COUNT(DISTINCT CASE WHEN ordered THEN viewer END) AS ordered, COUNT(*) AS views FROM ad_people WHERE day >= ? GROUP BY ad`
  )
    .bind(from)
    .all<{ ad: string; people: number; tapped: number; ordered: number; views: number }>();
  const of = new Map(seen.map((r) => [r.ad, r]));
  const seenShops = ids(seen.filter((r) => r.ad.startsWith("s:")).map((r) => r.ad.slice(2)));
  const [banners, cards] = await env.DB.batch<Omit<AdRow, "people" | "tapped"> & { image_key: string | null }>([
    env.DB.prepare(
      `SELECT b.id, 'banner' AS kind, b.shop_id, s.name AS shop_name, (b.status = 'active' AND b.review = 'approved' AND b.ends_at > ?2) AS live, b.review,
         COALESCE((SELECT SUM(x.views) FROM ad_banner_stats x WHERE x.banner_id = b.id AND x.day >= ?1), 0) AS views,
         COALESCE((SELECT SUM(x.cost) FROM ad_banner_stats x WHERE x.banner_id = b.id AND x.day >= ?1), 0) AS tokens,
         COALESCE((SELECT x.cost FROM ad_banner_stats x WHERE x.banner_id = b.id AND x.day = ?3), 0) AS today, b.daily_budget AS budget, b.billing, b.ends_at, b.image_key
       FROM ad_banners b JOIN shops s ON s.id = b.shop_id
       WHERE s.demo_only = 0 AND ((b.status = 'active' AND (b.review = 'pending' OR (b.review = 'approved' AND b.ends_at > ?2)))
         OR EXISTS (SELECT 1 FROM ad_banner_stats x WHERE x.banner_id = b.id AND x.day >= ?1)) ORDER BY live DESC, b.created_at DESC LIMIT 60`
    ).bind(from, t, bkkYmd(t)),
    env.DB.prepare(
      `SELECT s.id, 'card' AS kind, s.id AS shop_id, s.name AS shop_name, COALESCE(k.active, 0) AS live, 'approved' AS review,
         (SELECT COUNT(DISTINCT o.customer_id) FROM orders o WHERE o.shop_id = s.id AND o.from_ad = 1 AND o.paid_at IS NOT NULL AND o.created_at >= ?2) AS ordered,
         COALESCE((SELECT SUM(x.cost) FROM ad_orders x WHERE x.shop_id = s.id AND x.day >= ?1), 0) AS tokens,
         COALESCE((SELECT SUM(x.cost) FROM ad_orders x WHERE x.shop_id = s.id AND x.day = ?3), 0) AS today, k.daily_budget AS budget, 'per_order' AS billing, NULL AS ends_at, s.image_key
       FROM ad_search k JOIN shops s ON s.id = k.shop_id
       WHERE s.demo_only = 0 AND (k.active = 1 OR s.id IN (SELECT value FROM json_each(?4))) ORDER BY live DESC, s.name LIMIT 60`
    ).bind(from, startOf(from), bkkYmd(t), seenShops),
  ]);
  return [...banners.results, ...cards.results].map(({ image_key, ...a }) => {
    const n = of.get(`${a.kind === "card" ? "s" : "b"}:${a.id}`);
    return {
      ...a,
      people: n?.people ?? 0,
      tapped: n?.tapped ?? 0,
      // แบนเนอร์นับคนที่สั่งจากฐานสถิติ · การ์ดนับจากออเดอร์
      ordered: a.kind === "card" ? a.ordered : (n?.ordered ?? 0),
      views: a.kind === "card" ? (n?.views ?? 0) : a.views,
      image_url: imageUrl(image_key ?? null),
    };
  });
}

ins.get("/ads", async (c) => {
  const ads = await adList(c.env);
  const from = addDays(bkkYmd(now()), -(AD_DAYS - 1));
  // รวมทุกโฆษณา: คนเดียวเห็นหลายตัวนับครั้งเดียว
  const sum = await c.env.DB.prepare(
    "SELECT COUNT(DISTINCT viewer) AS people, COUNT(DISTINCT CASE WHEN tapped THEN viewer END) AS tapped FROM ad_people WHERE day >= ?"
  )
    .bind(from)
    .first<{ people: number; tapped: number }>();
  const add = (k: "ordered" | "views" | "tokens") => ads.reduce((s, a) => s + a[k], 0);
  return c.json({ days: AD_DAYS, sum: { ...sum, ordered: add("ordered"), views: add("views"), tokens: add("tokens") }, ads });
});

ins.get("/ads/:kind/:id", async (c) => {
  const kind = c.req.param("kind") === "card" ? "card" : "banner";
  const id = c.req.param("id");
  const t = now();
  const row = (await adList(c.env, t)).find((a) => a.kind === kind && a.id === id);
  if (!row) return c.json({ error: "ไม่พบโฆษณานี้ใน 30 วันที่ผ่านมา" }, 404);
  const ad = `${kind === "card" ? "s" : "b"}:${id}`;
  const from = addDays(bkkYmd(t), -(AD_DAYS - 1));
  const [days, hours, via, more] = await c.env.DB.batch<Record<string, any>>([
    c.env.DB.prepare(
      "SELECT day, COUNT(*) AS people, SUM(tapped) AS tapped, SUM(ordered) AS ordered FROM ad_people WHERE ad = ? AND day >= ? GROUP BY day ORDER BY day"
    ).bind(ad, from),
    c.env.DB.prepare(
      "SELECT CASE WHEN hour < 11 THEN 0 WHEN hour < 13 THEN 1 ELSE 2 END AS part, COUNT(*) AS n FROM ad_people WHERE ad = ? AND day >= ? GROUP BY 1"
    ).bind(ad, from),
    c.env.DB.prepare("SELECT via, COUNT(DISTINCT viewer) AS n FROM ad_people WHERE ad = ? AND day >= ? GROUP BY via").bind(ad, from),
    kind === "banner"
      ? c.env.DB.prepare("SELECT image_key, starts_at, ends_at, daily_budget, billing FROM ad_banners WHERE id = ?").bind(id)
      : c.env.DB.prepare(
          "SELECT s.image_key, k.updated_at AS starts_at, NULL AS ends_at, k.daily_budget, 'per_order' AS billing FROM ad_search k JOIN shops s ON s.id = k.shop_id WHERE k.shop_id = ?"
        ).bind(id),
  ]);
  const { image_key, ...info } = (more.results[0] ?? {}) as Record<string, any>;
  // คนที่สั่งจากโฆษณานี้ และไม่เคยสั่งร้านนี้มาก่อนช่วงนี้
  const { results: buyers } =
    kind === "card"
      ? { results: [] }
      : await c.env.DB.prepare("SELECT DISTINCT viewer FROM ad_people WHERE ad = ? AND ordered = 1").bind(ad).all<{ viewer: string }>();
  const fresh = await c.env.DB.prepare(
    `SELECT COUNT(DISTINCT o.customer_id) AS n FROM orders o WHERE o.shop_id = ?1 AND o.paid_at IS NOT NULL AND o.created_at >= ?2
       AND (${kind === "card" ? "o.from_ad = 1 AND ?3 != ''" : "('u:' || o.customer_id) IN (SELECT value FROM json_each(?3))"})
       AND NOT EXISTS (SELECT 1 FROM orders b WHERE b.shop_id = o.shop_id AND b.customer_id = o.customer_id AND b.paid_at IS NOT NULL AND b.created_at < o.created_at)`
  )
    .bind(row.shop_id, startOf(from), ids(buyers.map((b) => b.viewer)))
    .first<{ n: number }>();
  return c.json({
    ad: { ...row, ...info, image_url: imageUrl(image_key ?? null) },
    days: days.results,
    hours: hours.results,
    via: via.results,
    new_customers: fresh?.n ?? 0,
    now: t,
  });
});

export default ins;
