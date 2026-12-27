/** หน้าใหม่ของแอดมิน: งานที่รอทุกชนิดในรายการเดียว · เรื่องที่จบแล้ว · ค้นหารวม · รายละเอียดร้าน
 *  ไม่มียอดเงินออเดอร์ ยอดขาย หรือพร้อมเพย์ของร้านในคำตอบ (PRODUCT-RULES: แอดมินเห็นแค่จำนวนและสถานะ) */
import { names } from "../services/pick.ts";
import { Hono } from "hono";
import type { AppEnv, Env, Shop } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { guessNames } from "../services/admin-suggest.ts";
import { imageUrl } from "../services/shops.ts";
import { maskEmail, normalizeOrderCode } from "../../shared/admin-alerts.ts";
import { holdState } from "../../shared/shop-hold.ts";
import { AUTO_HIDDEN } from "../services/review-rules.ts";
import { isShopOpen, parseHours } from "../../shared/hours.ts";

const home = new Hono<AppEnv>();
home.use("*", requireUser, requireAdmin);

export type TaskKind = "refund" | "payment" | "overdue" | "silent" | "help" | "shop" | "topup" | "bill" | "banner" | "report" | "review";
/** at = รอมาตั้งแต่ · until = หมดเวลาเมื่อ (สิทธิ์ช่วยตั้งค่า) */
type Task = { kind: TaskKind; id: string; shop: string; note: string | null; at: number; until: number | null };
const URGENT: TaskKind[] = ["help", "overdue", "refund", "payment", "silent"];

const REAL = "s.demo_only = 0";

/** D1 รวม SELECT ด้วย UNION ได้ไม่เกิน 5 ชุดต่อคำสั่ง จึงส่งเป็นชุดคำสั่งแทน */
const WAITING = [
  `SELECT CASE d.kind WHEN 'refund_not_received' THEN 'refund' ELSE 'payment' END AS kind, d.id AS id, s.name AS shop, o.code AS note, d.created_at AS at, NULL AS until FROM disputes d JOIN shops s ON s.id = d.shop_id JOIN orders o ON o.id = d.order_id WHERE d.status = 'open' AND ${REAL}`,
  `SELECT 'overdue' AS kind, r.id AS id, s.name AS shop, o.code AS note, r.deadline_at AS at, NULL AS until FROM refunds r JOIN orders o ON o.id = r.order_id JOIN shops s ON s.id = o.shop_id WHERE r.status = 'awaiting_transfer' AND r.deadline_at < ? AND ${REAL}`,
  `SELECT 'silent' AS kind, p.id AS id, s.name AS shop, o.code AS note, p.created_at AS at, NULL AS until FROM order_problems p JOIN shops s ON s.id = p.shop_id JOIN orders o ON o.id = p.order_id WHERE p.status = 'escalated' AND ${REAL}`,
  `SELECT 'help' AS kind, g.shop_id AS id, s.name AS shop, NULL AS note, COALESCE(g.decided_at, g.requested_at) AS at, g.expires_at AS until FROM help_grants g JOIN shops s ON s.id = g.shop_id WHERE g.status = 'granted' AND g.expires_at > ?`,
  `SELECT 'shop' AS kind, s.id AS id, s.name AS shop, NULL AS note, s.created_at AS at, NULL AS until FROM shops s WHERE s.status = 'pending' AND ${REAL}`,
  `SELECT 'topup' AS kind, p.id AS id, s.name AS shop, CAST(p.amount AS TEXT) AS note, COALESCE(p.slip_uploaded_at, p.created_at) AS at, NULL AS until FROM token_topups p JOIN shops s ON s.id = p.shop_id WHERE p.status = 'pending' AND ${REAL}`,
  `SELECT 'bill' AS kind, f.id AS id, s.name AS shop, f.month AS note, COALESCE(f.slip_at, f.created_at) AS at, NULL AS until FROM platform_fees f JOIN shops s ON s.id = f.shop_id WHERE f.slip_status = 'pending' AND f.status IN ('unpaid', 'overdue') AND ${REAL}`,
  `SELECT 'banner' AS kind, b.id AS id, s.name AS shop, NULL AS note, b.created_at AS at, NULL AS until FROM ad_banners b JOIN shops s ON s.id = b.shop_id WHERE b.status = 'active' AND b.review = 'pending' AND ${REAL}`,
  `SELECT 'report' AS kind, c.id AS id, s.name AS shop, o.code AS note, c.created_at AS at, NULL AS until FROM chat_reports c JOIN shops s ON s.id = c.shop_id JOIN orders o ON o.id = c.order_id WHERE c.status = 'open' AND c.kind != 'review' AND ${REAL}`,
  // รีวิวที่ถูกรายงาน หรือระบบซ่อนไว้เพราะคำหยาบ: รีวิวละ 1 งาน (id = ออเดอร์)
  `SELECT 'review' AS kind, r.order_id AS id, s.name AS shop, o.code AS note, COALESCE((SELECT MIN(c.created_at) FROM chat_reports c WHERE c.kind = 'review' AND c.order_id = r.order_id AND c.status = 'open'), r.hidden_at) AS at, NULL AS until FROM reviews r JOIN shops s ON s.id = r.shop_id JOIN orders o ON o.id = r.order_id WHERE r.deleted_at IS NULL AND ${REAL} AND (r.hidden_note = '${AUTO_HIDDEN}' OR EXISTS (SELECT 1 FROM chat_reports c WHERE c.kind = 'review' AND c.order_id = r.order_id AND c.status = 'open'))`,
];

/** งานที่รอแอดมิน: เรื่องเงินลูกค้าและสิทธิ์ที่กำลังหมดเวลาขึ้นก่อน แล้วเรียงตามที่รอมานาน */
export async function waitingTasks(env: Env): Promise<(Task & { urgent: boolean })[]> {
  const t = now();
  const res = await env.DB.batch<Task>(WAITING.map((sql) => (sql.includes("?") ? env.DB.prepare(sql).bind(t) : env.DB.prepare(sql))));
  const results = res.flatMap((r) => r.results);
  return results.map((r) => ({ ...r, urgent: URGENT.includes(r.kind) })).sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.at - b.at);
}

home.get("/tasks", async (c) => c.json({ tasks: await waitingTasks(c.env), now: now() }));

const DONE = [
  `SELECT CASE d.kind WHEN 'refund_not_received' THEN 'refund' ELSE 'payment' END AS kind, d.id AS id, s.name AS shop, o.code AS note, d.status AS result, d.resolved_at AS at FROM disputes d JOIN shops s ON s.id = d.shop_id JOIN orders o ON o.id = d.order_id WHERE d.status != 'open' AND ${REAL} AND d.resolved_at > ? ORDER BY d.resolved_at DESC LIMIT 60`,
  `SELECT 'silent' AS kind, p.id AS id, s.name AS shop, o.code AS note, p.status AS result, p.closed_at AS at FROM order_problems p JOIN shops s ON s.id = p.shop_id JOIN orders o ON o.id = p.order_id WHERE p.status = 'closed' AND p.escalated_at IS NOT NULL AND ${REAL} AND p.closed_at > ? ORDER BY p.closed_at DESC LIMIT 60`,
  `SELECT 'shop' AS kind, s.id AS id, s.name AS shop, NULL AS note, s.status AS result, s.approved_at AS at FROM shops s WHERE s.status = 'approved' AND ${REAL} AND s.approved_at > ? ORDER BY s.approved_at DESC LIMIT 60`,
  `SELECT 'topup' AS kind, p.id AS id, s.name AS shop, CAST(p.amount AS TEXT) AS note, p.status AS result, p.decided_at AS at FROM token_topups p JOIN shops s ON s.id = p.shop_id WHERE p.status IN ('approved', 'rejected') AND ${REAL} AND p.decided_at > ? ORDER BY p.decided_at DESC LIMIT 60`,
  `SELECT 'bill' AS kind, f.id AS id, s.name AS shop, f.month AS note, f.status AS result, f.paid_at AS at FROM platform_fees f JOIN shops s ON s.id = f.shop_id WHERE f.status = 'paid' AND f.free = 0 AND ${REAL} AND f.paid_at > ? ORDER BY f.paid_at DESC LIMIT 60`,
  `SELECT 'banner' AS kind, b.id AS id, s.name AS shop, NULL AS note, b.review AS result, b.reviewed_at AS at FROM ad_banners b JOIN shops s ON s.id = b.shop_id WHERE b.review IN ('approved', 'rejected') AND ${REAL} AND b.reviewed_at > ? ORDER BY b.reviewed_at DESC LIMIT 60`,
  `SELECT 'report' AS kind, r.id AS id, s.name AS shop, o.code AS note, r.status AS result, r.resolved_at AS at FROM chat_reports r JOIN shops s ON s.id = r.shop_id JOIN orders o ON o.id = r.order_id WHERE r.status = 'closed' AND ${REAL} AND r.resolved_at > ? ORDER BY r.resolved_at DESC LIMIT 60`,
];

/** เรื่องที่จบใน 30 วัน (ใหม่ก่อน) · result = สถานะในตารางของเรื่องนั้น */
home.get("/tasks/done", async (c) => {
  const since = now() - 30 * 86400;
  const res = await c.env.DB.batch<{ at: number }>(DONE.map((sql) => c.env.DB.prepare(sql).bind(since)));
  const done = res.flatMap((r) => r.results).sort((a, b) => b.at - a.at);
  return c.json({ done: done.slice(0, 100) });
});

/** เดาคำในช่องค้นหา: ?q=&in=shop,user */
home.get("/suggest", async (c) => {
  const kinds = (c.req.query("in") ?? "shop,user").split(",").filter((k) => k === "shop" || k === "user");
  return c.json({ guesses: await guessNames(c.env, c.req.query("q") ?? "", kinds) });
});

/** ค้นหารวม: ร้าน (ชื่อ เบอร์ เจ้าของ) · ลูกค้า (ชื่อ อีเมล) · ออเดอร์ต้องพิมพ์รหัสครบ (หน้าออเดอร์เป็นที่ลงบันทึกการดู) */
home.get("/search", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return c.json({ shops: [], users: [], order: null });
  // instr ไม่ใช่ LIKE: D1 จำกัดคำค้นของ LIKE ไว้ 50 ไบต์ (ไทยราว 16 ตัว)
  const find = q.toLowerCase();
  const code = normalizeOrderCode(q);
  const [shops, users, order] = await Promise.all([
    c.env.DB.prepare(
      `SELECT s.id, s.name, s.cuisine, s.status FROM shops s LEFT JOIN users u ON u.id = s.owner_id
       WHERE ${REAL} AND (instr(lower(s.name), ?1) > 0 OR instr(s.phone, ?1) > 0 OR instr(lower(u.email), ?1) > 0 OR instr(lower(u.name), ?1) > 0) ORDER BY s.name LIMIT 8`
    )
      .bind(find)
      .all(),
    c.env.DB.prepare(
      `SELECT id, name, email, suspended_at IS NOT NULL AS suspended FROM users
       WHERE role = 'customer' AND is_demo = 0 AND deleted_at IS NULL AND (instr(lower(name), ?1) > 0 OR instr(lower(nickname), ?1) > 0 OR instr(lower(email), ?1) > 0)
       ORDER BY last_seen_at DESC LIMIT 8`
    )
      .bind(find)
      .all(),
    code.length >= 4
      ? c.env.DB.prepare(`SELECT o.code, s.name AS shop_name FROM orders o JOIN shops s ON s.id = o.shop_id WHERE o.code = ? AND ${REAL}`).bind(code).first()
      : null,
  ]);
  // ไม่เจอตรงตัว: เดาจากเสียงใกล้กัน พิมพ์ผิด หรือลืมเปลี่ยนแป้น
  if (!shops.results.length && !users.results.length && !order) {
    const g = await guessNames(c.env, q, ["shop", "user"]);
    const ids = (k: string) => JSON.stringify(g.filter((x) => x.kind === k).map((x) => x.id));
    const [s, u] = await Promise.all([
      c.env.DB.prepare("SELECT id, name, cuisine, status FROM shops WHERE id IN (SELECT value FROM json_each(?))").bind(ids("shop")).all(),
      c.env.DB.prepare("SELECT id, name, email, suspended_at IS NOT NULL AS suspended FROM users WHERE id IN (SELECT value FROM json_each(?))")
        .bind(ids("user"))
        .all(),
    ]);
    return c.json({ shops: s.results, users: u.results, order: null, guessed: g.length > 0 });
  }
  return c.json({ shops: shops.results, users: users.results, order: order ?? null });
});

type ShopRow = Shop & {
  owner_name: string | null;
  owner_email: string | null;
  owner_phone: string | null;
  menus: number;
  photos: number;
  people: number;
  last_order_at: number | null;
  payout_changed_at: number | null;
  signup_code: string | null;
  free_until: string | null;
};

/** ตัวเลข 30 วันของร้านนี้ และค่าเฉลี่ยต่อร้านของร้านที่มีออเดอร์ */
async function shopNumbers(env: Env, shopId: string) {
  const { results } = await env.DB.prepare(
    `SELECT o.shop_id = ?1 AS mine, COUNT(DISTINCT o.shop_id) AS shops, SUM(o.paid_at IS NOT NULL) AS orders,
       SUM(o.status = 'rejected' AND o.paid_at IS NOT NULL) AS cancels,
       AVG(CASE WHEN o.paid_at >= o.slip_uploaded_at THEN o.paid_at - o.slip_uploaded_at END) AS accept_sec
     FROM orders o JOIN shops s ON s.id = o.shop_id WHERE o.created_at > ?2 AND (${REAL} OR o.shop_id = ?1) GROUP BY mine`
  )
    .bind(shopId, now() - 30 * 86400)
    .all<{ mine: number; shops: number; orders: number; cancels: number; accept_sec: number | null }>();
  const mine = results.find((r) => r.mine);
  const rest = results.find((r) => !r.mine);
  const per = (n: number) => (rest?.shops ? Math.round(n / rest.shops) : null);
  return {
    orders: mine?.orders ?? 0,
    cancels: mine?.cancels ?? 0,
    accept_sec: mine?.accept_sec == null ? null : Math.round(mine.accept_sec),
    others: rest ? { orders: per(rest.orders), cancels: per(rest.cancels), accept_sec: rest.accept_sec == null ? null : Math.round(rest.accept_sec) } : null,
  };
}

/** ประวัติของร้าน: ทีมงานทำอะไร และใครเปลี่ยนพร้อมเพย์เมื่อไร (ไม่มีเลขหรือชื่อบัญชี) */
async function shopLog(env: Env, id: string) {
  type Log = { id: string; kind: string; detail: string | null; created_at: number; by: string | null; side: "team" | "shop" };
  const [team, payout] = await env.DB.batch<Log>([
    env.DB.prepare(
      "SELECT id, kind, detail, created_at, admin_id AS by, 'team' AS side FROM admin_audit WHERE target_type = 'shop' AND target_id = ? AND detail IS NOT NULL ORDER BY created_at DESC LIMIT 40"
    ).bind(id),
    env.DB.prepare(
      "SELECT id, 'payout' AS kind, NULL AS detail, created_at, user_id AS by, 'shop' AS side FROM payout_changes WHERE shop_id = ? ORDER BY created_at DESC LIMIT 40"
    ).bind(id),
  ]);
  const rows = [...team.results, ...payout.results].sort((a, b) => b.created_at - a.created_at).slice(0, 40);
  const who = await names(
    env,
    "users",
    rows.map((r) => r.by)
  );
  return rows.map(({ by, ...r }) => ({ ...r, who: who.get(by ?? "") ?? null }));
}

/** รายละเอียดร้าน · demo = แอดมินทดลอง เห็นเฉพาะร้านทดลอง */
export async function shopDetail(env: Env, id: string, demo: boolean) {
  const s = await env.DB.prepare(
    `SELECT s.*, u.name AS owner_name, u.email AS owner_email,
       (SELECT COUNT(*) FROM menu_items m WHERE m.shop_id = s.id AND m.deleted_at IS NULL) AS menus,
       (SELECT COUNT(*) FROM menu_items m WHERE m.shop_id = s.id AND m.deleted_at IS NULL AND m.image_key IS NOT NULL) AS photos,
       (SELECT COUNT(*) FROM shop_staff f WHERE f.shop_id = s.id AND f.removed_at IS NULL) + 1 AS people,
       (SELECT MAX(o.created_at) FROM orders o WHERE o.shop_id = s.id AND o.paid_at IS NOT NULL) AS last_order_at,
       (SELECT MAX(p.created_at) FROM payout_changes p WHERE p.shop_id = s.id) AS payout_changed_at
     FROM shops s LEFT JOIN users u ON u.id = s.owner_id WHERE s.id = ? AND (? = 0 OR s.demo_only = 1)`
  )
    .bind(id, demo ? 1 : 0)
    .first<ShopRow>();
  if (!s) return null;
  const t = now();
  const all = <T>(sql: string) => env.DB.prepare(sql).bind(id).all<T>();
  const [numbers, cases, fees, ledger, log] = await Promise.all([
    shopNumbers(env, id),
    all(
      `SELECT d.id, d.kind, d.status, d.created_at, o.code FROM disputes d JOIN orders o ON o.id = d.order_id WHERE d.shop_id = ? ORDER BY d.created_at DESC LIMIT 30`
    ),
    all(`SELECT id, month, fee, status, free, due_at FROM platform_fees WHERE shop_id = ? ORDER BY month DESC LIMIT 12`),
    all(`SELECT id, delta, kind, note, created_at FROM token_ledger WHERE shop_id = ? ORDER BY created_at DESC LIMIT 20`),
    // เห็นว่าเปลี่ยนพร้อมเพย์เมื่อไรและใครเปลี่ยน ไม่ส่งเลขหรือชื่อบัญชี
    shopLog(env, id),
  ]);
  const hold = holdState(s, t);
  return {
    shop: {
      id: s.id,
      name: s.name,
      status: s.status,
      phone: s.phone,
      cuisine: s.cuisine ?? null,
      image_url: imageUrl(s.image_key),
      is_open: isShopOpen(s, t),
      approved_at: s.approved_at ?? null,
      created_at: s.created_at,
      last_order_at: s.last_order_at,
      owner_name: s.owner_name,
      owner_email: demo && s.owner_email ? maskEmail(s.owner_email) : s.owner_email,
      methods: { pickup: !!s.accept_pickup, delivery: !!s.accept_delivery, dinein: !!s.accept_dinein },
      hours: parseHours(s.hours ?? null),
      menus: s.menus,
      photos: s.photos,
      people: s.people,
      rating: s.rating_count ? Math.round(((s.rating_sum ?? 0) / s.rating_count) * 10) / 10 : null,
      rating_count: s.rating_count ?? 0,
      signup_code: s.signup_code ?? null,
      payout_changed_at: s.payout_changed_at,
      tokens: s.token_balance ?? 0,
      fee_overdue: Boolean(s.fee_overdue),
      free_until: s.free_until ?? null,
      hold: hold ? { kind: hold, until: s.admin_hold_until ?? null, reason: s.admin_hold_reason ?? "", at: s.admin_hold_at ?? null } : null,
    },
    // แอดมินทดลองไม่เห็นค่าเฉลี่ยของร้านจริง
    numbers: demo ? { ...numbers, others: null } : numbers,
    cases: cases.results,
    fees: fees.results,
    ledger: ledger.results,
    log: log,
    now: t,
  };
}

home.get("/shop/:id", async (c) => {
  const r = await shopDetail(c.env, c.req.param("id"), false);
  return r ? c.json(r) : c.json({ error: "ไม่พบร้าน" }, 404);
});

export default home;
