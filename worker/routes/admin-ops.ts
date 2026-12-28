import { NOT_SKIPPED, skipUsers } from "../services/pick.ts";
import { campusPlaces, cleanPlace, PLACES_MAX, autoPlaces, forgetIndex } from "../services/campus-places.ts";
import { Hono } from "hono";
import type { AppEnv, Env, Shop } from "../types.ts";
import { newId, now, requireAdmin, requireUser } from "../services/auth.ts";
import { getSettings } from "../services/tokens.ts";
import { notify, pushConfigured } from "../services/notify.ts";
import { supportUnreadForTeam } from "./support.ts";
import { cleanKinds, maskEmail, normalizeOrderCode, parsePrefs } from "../../shared/admin-alerts.ts";
import { HOLD_DAYS, holdState, type HoldKind } from "../../shared/shop-hold.ts";
import { isShopOpen } from "../../shared/hours.ts";
import { addDays, bkkYmd } from "../../shared/closures.ts";
import { bkkMonth, monthStart, nextMonth } from "../lib/bkk-time.ts";
import { PLATFORM_TIERS, feeForMonth, isFreeMonth } from "../lib/platform-fee.ts";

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
       (SELECT COUNT(*) FROM platform_fees WHERE slip_status = 'pending' AND status IN ('unpaid', 'overdue') AND shop_id ${inShops}) AS bills_pending,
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
         (SELECT COALESCE(-SUM(delta), 0) FROM token_ledger WHERE kind IN ('ad_click','ad_order','ad_banner','ad_refund')
            AND created_at >= ?1 AND created_at < ?2 AND shop_id ${inShops}) AS ad_tokens_month`
    )
      .bind(start, end)
      .first<{ orders_month: number; ad_tokens_month: number }>(),
    env.DB.prepare(
      `SELECT s.approved_at, s.free_until,
         (SELECT COUNT(*) FROM orders o WHERE o.shop_id = s.id AND o.status = 'completed' AND o.created_at >= ?1 AND o.created_at < ?2) AS completed
       FROM shops s WHERE s.status = 'approved' AND s.demo_only = ?3`
    )
      .bind(start, end, demo ? 1 : 0)
      .all<{ approved_at: number | null; free_until: string | null; completed: number }>(),
  ]);
  const counts = PLATFORM_TIERS.map(() => 0);
  let firstMonth = 0;
  let fee = 0;
  let freeShops = 0;
  for (const s of shops.results) {
    if (isFreeMonth(month, s.free_until)) {
      freeShops++;
      continue;
    }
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
    free_shops: freeShops,
  };
}

/** ค้นหาออเดอร์ด้วยรหัส: สถานะ เวลา ร้าน ลูกค้า (อีเมลปิดบางส่วน) — ไม่มียอดเงิน รายการอาหาร หรือสลิป */
export async function lookupOrder(env: Env, rawCode: string, demo: boolean) {
  const code = normalizeOrderCode(rawCode);
  if (code.length < 4) return null;
  const o = await env.DB.prepare(
    `SELECT o.id, o.code, o.status, o.method, o.pay_method, o.queue_no, o.created_at, o.slip_uploaded_at, o.paid_claimed_at, o.paid_at,
       o.updated_at, o.pickup_at, o.reject_reason, o.cancel_reason,
       (SELECT p.code FROM platform_codes p WHERE p.id = o.platform_code_id) AS platform_code,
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

// ---------- ร้านทั้งหมดหลังอนุมัติ: ค้นหา · ซ่อน/ระงับ ----------
/** รายชื่อร้านจริงที่อนุมัติแล้ว: จำนวนออเดอร์/ร้องเรียน/ยกเลิกเดือนนี้ (ไม่มียอดเงิน) */
export async function listShops(env: Env, demo: boolean) {
  const t = now();
  const monthStart = t - 30 * 86400;
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.name, s.phone, s.cuisine, s.is_open, s.hours, s.closed_until, s.closures, s.approved_at, s.fee_overdue, s.free_until,
       s.admin_hold, s.admin_hold_until, s.admin_hold_reason, s.admin_hold_at, u.email AS owner_email,
       (SELECT COUNT(*) FROM orders o WHERE o.shop_id = s.id AND o.created_at > ?1 AND o.paid_at IS NOT NULL) AS orders_30d,
       (SELECT COUNT(*) FROM orders o WHERE o.shop_id = s.id AND o.created_at > ?1 AND o.status = 'rejected' AND o.paid_at IS NOT NULL) AS cancels_30d,
       (SELECT COUNT(*) FROM disputes d WHERE d.shop_id = s.id AND d.created_at > ?1) AS disputes_30d
     FROM shops s LEFT JOIN users u ON u.id = s.owner_id
     WHERE s.status = 'approved' AND s.demo_only = ?2
     ORDER BY s.name`
  )
    .bind(monthStart, demo ? 1 : 0)
    .all<Shop & { owner_email: string | null; orders_30d: number; cancels_30d: number; disputes_30d: number }>();
  return results.map((s) => ({
    id: s.id,
    name: s.name,
    phone: s.phone,
    cuisine: s.cuisine ?? null,
    owner_email: demo ? maskEmail(s.owner_email) : s.owner_email,
    is_open: isShopOpen(s, t),
    approved_at: s.approved_at,
    fee_overdue: Boolean(s.fee_overdue),
    free_until: s.free_until ?? null,
    hold: holdState(s, t) ? { kind: holdState(s, t), until: s.admin_hold_until ?? null, reason: s.admin_hold_reason ?? "", at: s.admin_hold_at ?? null } : null,
    orders_30d: s.orders_30d,
    cancels_30d: s.cancels_30d,
    disputes_30d: s.disputes_30d,
  }));
}

// ---------- ยอดการเข้าใช้งานของลูกค้า (นับอย่างเดียว ไม่มีชื่อ/ยอดเงิน) ----------
export const CUSTOMER_DAYS = 14;
/** นับคนที่เข้าใช้ (เปิดเว็บ/แอปขณะล็อกอิน) จาก usage_days · ไม่นับบัญชีทดลองและบัญชีที่ลบแล้ว (demo = นับเฉพาะบัญชีทดลอง) */
export async function customerStats(env: Env, demo: boolean) {
  const t = now();
  const today = bkkYmd(t);
  const from = addDays(today, -(CUSTOMER_DAYS - 1));
  const U = `u.role = 'customer' AND u.deleted_at IS NULL AND u.is_demo = ${demo ? 1 : 0}`;
  const skip = await skipUsers(env, U);
  const J = (arg: string) => `FROM usage_days d WHERE ${NOT_SKIPPED("d.user_id", arg)}`;
  const [row, daily] = await Promise.all([
    env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) ${J("?5")} AND d.day = ?1) AS active_today,
         (SELECT COUNT(*) ${J("?5")} AND d.day = ?4) AS active_yesterday,
         (SELECT COUNT(DISTINCT d.user_id) ${J("?5")} AND d.day >= ?2) AS active_7d,
         (SELECT COUNT(DISTINCT d.user_id) ${J("?5")} AND d.day >= ?3) AS active_30d`
    )
      .bind(today, addDays(today, -6), addDays(today, -29), addDays(today, -1), skip)
      .first<{ active_today: number; active_yesterday: number; active_7d: number; active_30d: number }>(),
    env.DB.prepare(`SELECT d.day, COUNT(*) AS n ${J("?2")} AND d.day >= ?1 GROUP BY d.day`)
      .bind(from, skip)
      .all<{ day: string; n: number }>(),
  ]);
  const days = Array.from({ length: CUSTOMER_DAYS }, (_, i) => {
    const day = addDays(from, i);
    return { day, active: daily.results.find((x) => x.day === day)?.n ?? 0 };
  });
  return {
    active_today: row?.active_today ?? 0,
    active_yesterday: row?.active_yesterday ?? 0,
    active_7d: row?.active_7d ?? 0,
    active_30d: row?.active_30d ?? 0,
    days,
  };
}

ops.get("/customers/stats", async (c) => c.json({ customers: await customerStats(c.env, false) }));

ops.get("/shops/all", async (c) => c.json({ shops: await listShops(c.env, false), days: HOLD_DAYS }));

/** ซ่อน/ระงับ/ปลด: { kind: "hidden" | "suspended" | null, days: 1|7|30|null, reason } · แจ้งเจ้าของร้านพร้อมเหตุผล */
ops.post("/shops/:id/hold", async (c) => {
  const b = await c.req.json<{ kind?: unknown; days?: unknown; reason?: unknown }>().catch(() => ({}) as Record<string, unknown>);
  const kind: HoldKind | null = b.kind === "hidden" || b.kind === "suspended" ? b.kind : null;
  if (b.kind != null && !kind) return c.json({ error: "เลือกซ่อนหรือระงับ" }, 400);
  const reason = typeof b.reason === "string" ? b.reason.trim().slice(0, 200) : "";
  if (kind && reason.length < 5) return c.json({ error: "ใส่เหตุผลที่ร้านจะเห็น (อย่างน้อย 5 ตัวอักษร)" }, 400);
  const days = (HOLD_DAYS as readonly number[]).includes(Number(b.days)) ? Number(b.days) : null;
  const s = await c.env.DB.prepare("SELECT id, name, owner_id, status, demo_only FROM shops WHERE id = ?")
    .bind(c.req.param("id"))
    .first<{ id: string; name: string; owner_id: string; status: string; demo_only: number }>();
  if (!s || s.status !== "approved") return c.json({ error: "ไม่พบร้านที่อนุมัติแล้ว" }, 404);
  const t = now();
  const until = kind && days ? t + days * 86400 : null;
  await c.env.DB.prepare("UPDATE shops SET admin_hold = ?, admin_hold_until = ?, admin_hold_reason = ?, admin_hold_at = ? WHERE id = ?")
    .bind(kind, until, kind ? reason : null, kind ? t : null, s.id)
    .run();
  const when = until ? new Date((until + 7 * 3600) * 1000).toISOString().slice(0, 10) : null;
  const label = kind === "suspended" ? "ระงับร้าน" : kind === "hidden" ? "ซ่อนจากหน้าแรก" : "ปลดการซ่อน/ระงับ";
  c.set("audit", { target_type: "shop", target_id: s.id, detail: `${label}: ${s.name}${kind ? ` · ${days ? `${days} วัน` : "จนกว่าจะปลด"} · ${reason}` : ""}` });
  const note = !kind
    ? {
        title: ["ร้านกลับมาเปิดให้ลูกค้าเห็นตามปกติแล้ว", "Your shop is visible to customers again"] as [string, string],
        body: ["ทีมงานปลดการซ่อน/ระงับแล้ว", "The team lifted the restriction"] as [string, string],
      }
    : kind === "suspended"
      ? {
          title: ["ร้านถูกระงับชั่วคราว", "Your shop is suspended"] as [string, string],
          body: [
            `${reason}${when ? ` · ถึง ${when}` : ""} · ออเดอร์ที่ค้างยังต้องทำให้จบหรือคืนเงิน`,
            `${reason}${when ? ` · until ${when}` : ""} · finish or refund open orders`,
          ] as [string, string],
        }
      : {
          title: ["ร้านถูกซ่อนจากหน้าแรกชั่วคราว", "Your shop is hidden from the home page"] as [string, string],
          body: [
            `${reason}${when ? ` · ถึง ${when}` : ""} · ลูกค้าที่มีลิงก์ร้านยังสั่งได้`,
            `${reason}${when ? ` · until ${when}` : ""} · customers with your link can still order`,
          ] as [string, string],
        };
  if (!s.demo_only) c.executionCtx.waitUntil(notify(c.env, s.owner_id, { kind: "shop_hold", ...note, url: "/shop" }));
  return c.json({ ok: true });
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

// ---------- สถานที่รอบ มจพ. (ใช้ตอนลูกค้าค้นหาจุดส่ง) ----------
ops.get("/places", async (c) => {
  const [places, auto] = await Promise.all([campusPlaces(c.env), autoPlaces(c.env)]);
  return c.json({ places, auto });
});

/** auto_id = แอดมินยืนยันที่ที่ระบบเพิ่มเอง · ใช้ id เดิม หมุดที่ลูกค้าเคยปักจึงนับต่อ */
ops.post("/places", async (c) => {
  const b = await c.req.json<Record<string, unknown>>().catch(() => null);
  const p = cleanPlace(b);
  if (typeof p === "string") return c.json({ error: p }, 400);
  const auto = typeof b?.auto_id === "string" ? b.auto_id : null;
  if (auto && !(await c.env.DB.prepare("SELECT 1 FROM place_candidates WHERE id = ? AND state = 'new'").bind(auto).first()))
    return c.json({ error: "ที่นี่ถูกแก้ไปแล้ว โหลดหน้าใหม่" }, 409);
  const n = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM places").first<{ n: number }>();
  if ((n?.n ?? 0) >= PLACES_MAX) return c.json({ error: `ใส่ได้ไม่เกิน ${PLACES_MAX} ที่` }, 409);
  const id = auto ?? newId();
  const add = c.env.DB.prepare("INSERT INTO places (id, name, aliases, detail, lat, lng, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
  await c.env.DB.batch([
    add.bind(id, p.name, p.aliases.join("\n"), p.detail, p.lat, p.lng, now()),
    ...(auto ? [c.env.DB.prepare("DELETE FROM place_candidates WHERE id = ?").bind(auto)] : []),
  ]);
  forgetIndex();
  c.set("audit", { target_type: "place", target_id: id, detail: `${auto ? "ยืนยันสถานที่" : "เพิ่มสถานที่"}: ${p.name}` });
  return c.json({ id });
});

/** เอาที่ที่ระบบเพิ่มเองออก: จำไว้ ระบบไม่เพิ่มกลับมาอีก */
ops.post("/places/auto/:id/remove", async (c) => {
  const id = c.req.param("id");
  const old = await c.env.DB.prepare("UPDATE place_candidates SET state = 'skipped' WHERE id = ? AND state = 'new' RETURNING name")
    .bind(id)
    .first<{ name: string }>();
  if (!old) return c.json({ error: "ที่นี่ถูกแก้ไปแล้ว โหลดหน้าใหม่" }, 409);
  forgetIndex();
  c.set("audit", { target_type: "place", target_id: id, detail: `เอาสถานที่ออก: ${old.name}` });
  return c.json({ ok: true });
});

ops.put("/places/:id", async (c) => {
  const p = cleanPlace(await c.req.json<Record<string, unknown>>().catch(() => null));
  if (typeof p === "string") return c.json({ error: p }, 400);
  const id = c.req.param("id");
  const r = await c.env.DB.prepare("UPDATE places SET name = ?, aliases = ?, detail = ?, lat = ?, lng = ? WHERE id = ?")
    .bind(p.name, p.aliases.join("\n"), p.detail, p.lat, p.lng, id)
    .run();
  if (!r.meta.changes) return c.json({ error: "ไม่พบสถานที่" }, 404);
  forgetIndex();
  c.set("audit", { target_type: "place", target_id: id, detail: `แก้สถานที่: ${p.name}` });
  return c.json({ ok: true });
});

ops.delete("/places/:id", async (c) => {
  const id = c.req.param("id");
  const old = await c.env.DB.prepare("DELETE FROM places WHERE id = ? RETURNING name").bind(id).first<{ name: string }>();
  if (!old) return c.json({ error: "ไม่พบสถานที่" }, 404);
  forgetIndex();
  c.set("audit", { target_type: "place", target_id: id, detail: `ลบสถานที่: ${old.name}` });
  return c.json({ ok: true });
});

export default ops;
