/**
 * แอดมินทดลอง (อีเมล 1234 รหัส 1234 ในหน้า /admin ช่วงทดสอบ)
 *
 * เห็นเฉพาะข้อมูลชุดทดลอง: ร้านทดลอง (shops.demo_only = 1) บัญชีทดลอง (users.is_demo = 1) และออเดอร์ของร้านทดลอง
 * ดูได้อย่างเดียว ทำรายการไม่ได้ · ไม่เห็นข้อมูลจริงของใคร
 *
 * กันพลาดสองชั้น:
 * 1) บัญชีแอดมินทดลองมี role = 'customer' เสมอ → route แอดมินจริงทุกตัวตอบ 403 (requireAdmin)
 * 2) ไฟล์นี้ตอบ GET ของหน้าแอดมินด้วยข้อมูลชุดทดลองแทน · ทางอื่นตอบ 403 ทั้งหมด
 *
 * ปิดพร้อมโหมดทดลอง: DEMO_LOGIN = "false"
 */
import { openChatRows } from "../lib/chat-crypt.ts";
import { Hono, type Context, type Next } from "hono";
import type { AppEnv } from "../types.ts";
import { now } from "../services/auth.ts";
import { DEMO_ADMIN_ID, demoEnabled } from "../services/demo.ts";
import { COUNTED_USE } from "../services/discounts.ts";
import { describeDiscount } from "../../shared/discount.ts";
import { getSettings } from "../services/tokens.ts";
import { imageUrl } from "../services/shops.ts";
import { BANNER_DAYS } from "../services/ads.ts";
import { scheduleOf } from "../lib/banner-slots.ts";
import { bkkMonth, monthStart, prevMonth } from "../lib/bkk-time.ts";
import { VERIFY_CLEAR } from "../services/orders.ts";
import { AUDIT_KINDS } from "./admin-audit.ts";
import { statusOf, type Row as CodeRow } from "./admin-codes.ts";
import { customerStats, launchChecklist, listShops, lookupOrder, monthOverview, todoData } from "./admin-ops.ts";
import { shopDetail } from "./admin-home.ts";
import { defaultPrefs } from "../../shared/admin-alerts.ts";
import { pushConfigured } from "../services/notify.ts";

export const DEMO_ADMIN_READONLY = "แอดมินทดลองดูได้อย่างเดียว และเห็นเฉพาะข้อมูลชุดทดลอง";

const isDemoAdmin = (c: Context<AppEnv>) => c.var.user?.id === DEMO_ADMIN_ID && c.var.user?.is_demo === 1 && demoEnabled(c.env);

const demo = new Hono<AppEnv>();

/** ใช้แค่กับแอดมินทดลอง · คนอื่นผ่านไป route แอดมินจริง */
const only = (h: (c: Context<AppEnv>) => Promise<Response> | Response) => async (c: Context<AppEnv>, next: Next) => {
  if (!isDemoAdmin(c)) return next();
  return h(c);
};

const DEMO_SHOPS = "SELECT id FROM shops WHERE demo_only = 1";

demo.get(
  "/stats",
  only(async (c) => {
    const row = await c.env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM shops WHERE demo_only = 1 AND status = 'approved') AS shops_active,
         (SELECT COUNT(*) FROM shops WHERE demo_only = 1 AND status = 'pending') AS shops_pending,
         (SELECT COUNT(*) FROM orders WHERE shop_id IN (${DEMO_SHOPS}) AND status = 'completed') AS orders_completed,
         (SELECT COUNT(*) FROM orders WHERE shop_id IN (${DEMO_SHOPS}) AND status NOT IN ('cancelled','pending_payment','awaiting_slip')) AS orders_paid,
         (SELECT COUNT(*) FROM refunds r JOIN orders o ON o.id = r.order_id WHERE o.shop_id IN (${DEMO_SHOPS}) AND r.status != 'done') AS refunds_open,
         (SELECT COUNT(*) FROM disputes WHERE shop_id IN (${DEMO_SHOPS}) AND status = 'open') AS disputes_open,
         (SELECT COUNT(*) FROM users WHERE is_demo = 1 AND id != ?) AS users,
         0 AS topups_pending,
         0 AS bills_pending,
         0 AS banners_pending`
    )
      .bind(DEMO_ADMIN_ID)
      .first();
    return c.json({ stats: { ...row, support_unread: 0 }, month: await monthOverview(c.env, true), demo: true });
  })
);

demo.get(
  "/shops",
  only(async (c) => {
    const status = c.req.query("status") ?? "pending";
    const { results } = await c.env.DB.prepare(
      `SELECT s.id, s.name, s.description, s.phone, s.lat, s.lng, s.status, s.admin_note, s.cuisine, s.created_at, s.approved_at,
         s.accept_pickup, s.accept_delivery, s.accept_dinein, s.image_key, s.token_balance,
         u.email AS owner_email, u.name AS owner_name,
         (SELECT COUNT(*) FROM menu_items m WHERE m.shop_id = s.id AND m.deleted_at IS NULL) AS menu_count
       FROM shops s JOIN users u ON u.id = s.owner_id WHERE s.status = ? AND s.demo_only = 1 ORDER BY s.created_at`
    )
      .bind(status)
      .all<Record<string, unknown>>();
    return c.json({ shops: results.map(({ image_key, ...s }) => ({ ...s, image_url: imageUrl(image_key as string | null) })) });
  })
);

demo.get(
  "/disputes",
  only(async (c) => {
    const status = c.req.query("status") === "closed" ? "closed" : "open";
    const { results } = await c.env.DB.prepare(
      `SELECT d.id, d.kind, d.status, d.created_at, d.resolved_at, d.admin_note, d.order_id, d.shop_id, d.customer_id, o.code, o.paid_at,
         o.slip_uploaded_at, NULL AS shared_at, d.note,
         0 AS has_slip, 0 AS slip_shared, s.name AS shop_name, s.false_reports, u.name AS customer_name, u.email AS customer_email, u.verify_mode,
         (SELECT COUNT(*) FROM orders x WHERE x.customer_id = d.customer_id AND x.status = 'completed') AS customer_completed,
         (SELECT COUNT(*) FROM disputes y WHERE y.shop_id = d.shop_id AND y.kind = 'payment_not_received') AS shop_reports,
         0 AS has_refund_slip
       FROM disputes d JOIN orders o ON o.id = d.order_id JOIN shops s ON s.id = d.shop_id JOIN users u ON u.id = d.customer_id
       WHERE s.demo_only = 1 AND ${status === "open" ? "d.status = 'open'" : "d.status != 'open'"} ORDER BY d.created_at DESC LIMIT 50`
    ).all<Record<string, unknown>>();
    return c.json({ disputes: results.map((d) => ({ ...d, slip_check: null })) });
  })
);

demo.get(
  "/refunds/overdue",
  only(async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT r.id, r.deadline_at, o.code, s.name AS shop_name, s.phone AS shop_phone FROM refunds r
       JOIN orders o ON o.id = r.order_id JOIN shops s ON s.id = o.shop_id
       WHERE s.demo_only = 1 AND r.status = 'awaiting_transfer' AND r.deadline_at < ? ORDER BY r.deadline_at`
    )
      .bind(now())
      .all();
    return c.json({ refunds: results });
  })
);

demo.get(
  "/billing",
  only(async (c) => {
    const t = now();
    const settings = await getSettings(c.env);
    // บัญชีรับเงินจริงของแพลตฟอร์มไม่ส่งให้แอดมินทดลอง
    const safe = { ...settings, topup_promptpay_id: "", topup_promptpay_name: "", issuer_name: "", issuer_address: "", issuer_tax_id: "" };
    const { results: fees } = await c.env.DB.prepare(
      `SELECT f.*, s.name AS shop_name, s.token_balance FROM platform_fees f JOIN shops s ON s.id = f.shop_id
       WHERE s.demo_only = 1 ORDER BY f.month DESC LIMIT 20`
    ).all();
    const { results: banners } = await c.env.DB.prepare(
      `SELECT b.id, b.image_key, b.price, b.starts_at, b.ends_at, s.name AS shop_name FROM ad_banners b JOIN shops s ON s.id = b.shop_id
       WHERE s.demo_only = 1 AND b.status = 'active' AND b.review = 'approved' AND b.ends_at > ? ORDER BY b.ends_at`
    )
      .bind(t)
      .all<{ id: string; image_key: string; starts_at: number; ends_at: number; shop_name: string }>();
    return c.json({
      month: prevMonth(bkkMonth(t)),
      settings: safe,
      topups: [],
      fees,
      banners: banners.map((b) => ({ ...b, image_url: imageUrl(b.image_key) })),
      pending_banners: [],
      banner_slots: { used: banners.length, total: settings.banner_slots },
      banner_schedule: scheduleOf(banners, [], settings.banner_slots, t, BANNER_DAYS),
      search_ads_active: 0,
      demo: true,
    });
  })
);

demo.get(
  "/discount-codes",
  only(async (c) => {
    const t = now();
    const month = monthStart(bkkMonth(t));
    const { results } = await c.env.DB.prepare(
      `SELECT c.*, s.name AS shop_name,
         (SELECT COUNT(*) FROM orders o WHERE o.discount_code_id = c.id AND ${COUNTED_USE}) AS used,
         (SELECT COUNT(*) FROM orders o WHERE o.discount_code_id = c.id AND o.paid_at >= ? AND o.status NOT IN ('cancelled','rejected')) AS month_uses
       FROM discount_codes c JOIN shops s ON s.id = c.shop_id
       WHERE s.demo_only = 1 ORDER BY c.created_at DESC LIMIT 100`
    )
      .bind(t - 30 * 60, month)
      .all<CodeRow>();
    const codes = results.map((r) => ({
      id: r.id,
      shop_id: r.shop_id,
      shop_name: r.shop_name,
      code: r.code,
      description: describeDiscount(r),
      used: r.used,
      total_limit: r.total_limit,
      month_uses: r.month_uses,
      ends_at: r.ends_at,
      status: statusOf(r, t, false),
      abnormal_accounts: null,
      suspend_reason: r.admin_suspend_reason,
      suspended_at: r.admin_suspended_at,
    }));
    const totals = await c.env.DB.prepare(
      `SELECT COUNT(*) AS orders, SUM(CASE WHEN discount_code_id IS NOT NULL THEN 1 ELSE 0 END) AS with_code
       FROM orders WHERE shop_id IN (${DEMO_SHOPS}) AND paid_at >= ? AND status NOT IN ('cancelled','rejected')`
    )
      .bind(month)
      .first<{ orders: number; with_code: number | null }>();
    const live = codes.filter((x) => x.status === "active");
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
  })
);

// แอดมินทดลองไม่มีประวัติการกระทำ (ทำรายการไม่ได้) และไม่เห็นรายชื่อแอดมินจริง
demo.get(
  "/audit",
  only((c) => (c.req.query("format") === "csv" ? c.text(DEMO_ADMIN_READONLY, 403) : c.json({ rows: [], admins: [], kinds: AUDIT_KINDS })))
);

demo.get(
  "/support",
  only(async (c) => {
    const shops = await c.env.DB.prepare("SELECT id, name FROM shops WHERE demo_only = 1").all<{ id: string; name: string }>();
    const { results } = await c.env.DB.prepare(
      `SELECT th.shop_id, th.last_at,
         (SELECT body FROM support_messages m WHERE m.shop_id = th.shop_id ORDER BY created_at DESC LIMIT 1) AS last_body,
         0 AS unread, NULL AS grant_status, NULL AS grant_expires
       FROM support_threads th WHERE th.shop_id IN (SELECT value FROM json_each(?)) ORDER BY th.last_at DESC LIMIT 20`
    )
      .bind(JSON.stringify(shops.results.map((s) => s.id)))
      .all<{ shop_id: string; last_body: string | null }>();
    const rows = await openChatRows(c.env, results, "last_body");
    return c.json({ threads: rows.map((r) => ({ ...r, shop_name: shops.results.find((s) => s.id === r.shop_id)?.name })), now: now() });
  })
);

// แชทลูกค้ากับทีมงาน: แอดมินทดลองไม่เห็นข้อความของลูกค้าจริง
demo.get(
  "/team-chats",
  only((c) => c.json({ threads: [], now: now(), demo: true }))
);

demo.get(
  "/support/shops",
  only(async (c) => {
    const { results } = await c.env.DB.prepare("SELECT id, name, status FROM shops WHERE demo_only = 1 ORDER BY name LIMIT 20").all();
    return c.json({ shops: results });
  })
);

const demoShop = async (c: Context<AppEnv>, id: string) =>
  c.env.DB.prepare("SELECT id, name, status FROM shops WHERE id = ? AND demo_only = 1").bind(id).first<{ id: string; name: string; status: string }>();

demo.get(
  "/support/:shopId",
  only(async (c) => {
    const shop = await demoShop(c, c.req.param("shopId") ?? "");
    if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
    const { results } = await c.env.DB.prepare("SELECT id, sender, body, created_at FROM support_messages WHERE shop_id = ? ORDER BY created_at LIMIT 200")
      .bind(shop.id)
      .all<{ sender: string; body: string }>();
    return c.json({
      shop,
      messages: (await openChatRows(c.env, results, "body")).map((m) => ({ ...m, author_name: null, mine: m.sender === "team" })),
      grant: null,
      edits: [],
      now: now(),
    });
  })
);

demo.get(
  "/help/:shopId",
  only(async (c) => {
    const shop = await demoShop(c, c.req.param("shopId") ?? "");
    if (!shop) return c.json({ error: "ไม่พบร้าน" }, 404);
    return c.json({ shop: { id: shop.id, name: shop.name }, grant: null, now: now() });
  })
);

const COUNTS = `
  (SELECT COUNT(*) FROM orders o WHERE o.customer_id = u.id AND o.status NOT IN ('pending_payment','awaiting_slip','cancelled')) AS orders,
  (SELECT COUNT(*) FROM orders o WHERE o.customer_id = u.id AND o.status = 'completed') AS completed,
  (SELECT COUNT(*) FROM disputes d WHERE d.customer_id = u.id AND d.kind = 'payment_not_received') AS reports,
  (SELECT COUNT(*) FROM disputes d WHERE d.customer_id = u.id AND d.kind = 'payment_not_received' AND d.status = 'open') AS reports_open,
  (SELECT MAX(o.created_at) FROM orders o WHERE o.customer_id = u.id) AS last_order_at`;

demo.get(
  "/users",
  only(async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT u.id, u.name, u.email, u.verify_mode, u.clean_orders_since_flag AS clean, u.suspended_at, u.created_at, ${COUNTS}
       FROM users u WHERE u.is_demo = 1 AND u.id != ? ORDER BY u.created_at DESC LIMIT 20`
    )
      .bind(DEMO_ADMIN_ID)
      .all();
    return c.json({ users: results, counts: { all_count: results.length, flagged: 0, suspended: 0 }, need: VERIFY_CLEAR });
  })
);

demo.get(
  "/users/:id",
  only(async (c) => {
    const user = await c.env.DB.prepare(
      `SELECT u.id, u.name, u.email, 'customer' AS role, u.verify_mode, u.clean_orders_since_flag AS clean, u.suspended_at, u.created_at, ${COUNTS}
       FROM users u WHERE u.id = ? AND u.is_demo = 1 AND u.id != ?`
    )
      .bind(c.req.param("id") ?? "", DEMO_ADMIN_ID)
      .first();
    if (!user) return c.json({ error: "ไม่พบผู้ใช้" }, 404);
    return c.json({ user, disputes: [], history: [], need: VERIFY_CLEAR });
  })
);

// ---------- งานที่ต้องจัดการ / ค้นหาออเดอร์ / ตั้งค่าแจ้งเตือน (ชุดทดลอง ดูอย่างเดียว) ----------
demo.get(
  "/todo",
  only(async (c) => c.json({ ...(await todoData(c.env, true)), launch: await launchChecklist(c.env), demo: true }))
);

demo.get(
  "/orders/by-code/:code",
  only(async (c) => {
    const order = await lookupOrder(c.env, c.req.param("code") ?? "", true);
    return order ? c.json({ order, demo: true }) : c.json({ error: "ไม่พบออเดอร์รหัสนี้ในชุดทดลอง" }, 404);
  })
);

demo.get(
  "/customers/stats",
  only(async (c) => c.json({ customers: await customerStats(c.env, true), demo: true }))
);

demo.get(
  "/shops/all",
  only(async (c) => c.json({ shops: await listShops(c.env, true), days: [1, 7, 30], demo: true }))
);

demo.get(
  "/alerts",
  only((c) => c.json({ prefs: defaultPrefs(), push_ready: pushConfigured(c.env), demo: true }))
);

/** หน้าวันนี้และค้นหารวม: ชุดทดลองไม่มีงานรอตรวจ */
demo.get(
  "/tasks",
  only((c) => c.json({ tasks: [], now: now(), demo: true }))
);
demo.get(
  "/tasks/done",
  only((c) => c.json({ done: [], demo: true }))
);
demo.get(
  "/customer-codes",
  only((c) => c.json({ codes: [], demo: true }))
);
demo.get(
  "/search",
  only((c) => c.json({ shops: [], users: [], order: null, demo: true }))
);

demo.get(
  "/shop/:id",
  only(async (c) => {
    const r = await shopDetail(c.env, c.req.param("id") ?? "", true);
    return r ? c.json({ ...r, demo: true }) : c.json({ error: "ไม่พบร้าน" }, 404);
  })
);

/** ทางอื่นทั้งหมดของแอดมินทดลอง (ทำรายการ ดูสลิป ส่งออก) ตอบ 403 */
demo.all(
  "*",
  only((c) => c.json({ error: DEMO_ADMIN_READONLY, demo: true }, 403))
);

export default demo;
// ใช้ใน /me ให้หน้าแอดมินรู้ว่าเป็นแอดมินทดลอง
export { isDemoAdmin };
