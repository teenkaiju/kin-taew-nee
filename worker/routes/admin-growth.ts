/**
 * แอดมิน: ชวนเพื่อน (เปิดปิด ตั้งยอด งบ) · โอนคืนร้าน (ทุกวัน 11:00) · ร้านไม่ตอบเรื่องแจ้งปัญหาเกิน 24 ชม.
 * ดีไซน์ AdminV2-Invite / AdminV2-Payback / AdminV2-Problems (16 ธ.ค. 2026)
 */
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { notify } from "../services/notify.ts";
import { unseal } from "../lib/vault.ts";
import { getInviteSettings, platformSpendThisMonth, saveInviteSettings } from "../services/invite.ts";
import { cleanCustomerCode, createCustomerCode, listCustomerCodes } from "../services/customer-codes.ts";
import { cleanTokenPromo, createTokenPromo, listTokenPromos } from "../services/token-promos.ts";
import { DUE_SQL, dueOrders, recordPayback, todayCutoff } from "../services/payback.ts";
import { bkkMonthStart, cleanInviteSettings, inviteLive } from "../../shared/invite.ts";
import { PROBLEM_CATEGORIES } from "../../shared/problems.ts";

const g = new Hono<AppEnv>();
g.use("*", requireUser, requireAdmin);

// ---------- ชวนเพื่อน ----------
g.get("/invite", async (c) => {
  const t = now();
  const s = await getInviteSettings(c.env);
  const spent = await platformSpendThisMonth(c.env, t);
  const m = bkkMonthStart(t);
  const row = await c.env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM orders o WHERE o.invited_by IS NOT NULL AND o.created_at >= ?1 AND o.status NOT IN ('cancelled','rejected') AND o.paid_at IS NOT NULL) AS friend_orders,
       (SELECT COUNT(*) FROM platform_codes WHERE kind = 'invite_reward' AND created_at >= ?1) AS rewards_issued,
       (SELECT COUNT(*) FROM platform_codes WHERE kind = 'invite_reward' AND used_at >= ?1) AS rewards_used,
       (SELECT COALESCE(SUM(o.platform_discount), 0) FROM orders o WHERE ${DUE_SQL}) AS payback_due`
  )
    .bind(m)
    .first<{ friend_orders: number; rewards_issued: number; rewards_used: number; payback_due: number }>();
  return c.json({ settings: s, live: inviteLive(s, spent), month: { spent, ...row } });
});

g.put("/invite", async (c) => {
  const patch = cleanInviteSettings(await c.req.json<Record<string, unknown>>().catch(() => ({})));
  if ("error" in patch) return c.json(patch, 400);
  await saveInviteSettings(c.env, patch);
  return c.json({ settings: await getInviteSettings(c.env) });
});

// ---------- โค้ดแจกลูกค้า (แพลตฟอร์มออกส่วนลด) ----------
g.get("/customer-codes", async (c) => c.json({ codes: await listCustomerCodes(c.env) }));

g.post("/customer-codes", async (c) => {
  const v = cleanCustomerCode(await c.req.json<Record<string, unknown>>().catch(() => ({})));
  if ("error" in v) return c.json(v, 400);
  const err = await createCustomerCode(c.env, v);
  if (err) return c.json(err, 409);
  c.set("audit", {
    detail: `ออกโค้ดแจกลูกค้า ${v.code}: ลด ${v.amount / 100} บาท ครบ ${v.min_order / 100} บาท ${v.max_uses} คน ${v.shop_ids ? `เฉพาะ ${v.shop_ids.length} ร้าน` : "ทุกร้าน"}`,
  });
  return c.json({ codes: await listCustomerCodes(c.env) });
});

/** เปิด/ปิดโค้ด: { active } · ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน */
g.post("/customer-codes/:id/active", async (c) => {
  const { active } = await c.req.json<{ active?: unknown }>().catch(() => ({}) as { active?: unknown });
  if (typeof active !== "boolean") return c.json({ error: "ระบุว่าจะเปิดหรือปิด" }, 400);
  const r = await c.env.DB.prepare("UPDATE platform_codes SET active = ? WHERE id = ? AND kind = 'admin' AND owner_user_id IS NULL RETURNING code")
    .bind(active ? 1 : 0, c.req.param("id"))
    .first<{ code: string }>();
  if (!r) return c.json({ error: "ไม่พบโค้ดนี้" }, 404);
  c.set("audit", { detail: `${active ? "เปิด" : "ปิด"}โค้ดแจกลูกค้า ${r.code}` });
  return c.json({ codes: await listCustomerCodes(c.env) });
});

// ---------- ส่วนลดเติม Token ----------
g.get("/token-promos", async (c) => c.json({ promos: await listTokenPromos(c.env), now: now() }));

g.post("/token-promos", async (c) => {
  const v = cleanTokenPromo(await c.req.json<Record<string, unknown>>().catch(() => ({})));
  if ("error" in v) return c.json(v, 400);
  const r = await createTokenPromo(c.env, v);
  if ("error" in r) return c.json(r, 409);
  const who = v.audience === "all" ? "ทุกร้าน" : v.audience === "first" ? "ร้านที่เติมครั้งแรก" : `${v.shop_ids.length} ร้าน`;
  c.set("audit", { detail: `สร้างส่วนลดเติม Token "${v.name}": ${v.kind === "pct" ? `ลด ${v.value}%` : `แถม ${v.value} Token`} ขั้นต่ำ ${v.min_amount} บาท ${who}` });
  return c.json({ promos: await listTokenPromos(c.env), now: now() });
});

/** เปิด/ปิด: { active } · QR ที่ร้านสร้างไปแล้วยังได้ราคาเดิม */
g.post("/token-promos/:id/active", async (c) => {
  const { active } = await c.req.json<{ active?: unknown }>().catch(() => ({}) as { active?: unknown });
  if (typeof active !== "boolean") return c.json({ error: "ระบุว่าจะเปิดหรือปิด" }, 400);
  const r = await c.env.DB.prepare("UPDATE token_promos SET active = ? WHERE id = ? RETURNING name")
    .bind(active ? 1 : 0, c.req.param("id"))
    .first<{ name: string }>();
  if (!r) return c.json({ error: "ไม่พบส่วนลดนี้" }, 404);
  c.set("audit", { detail: `${active ? "เปิด" : "ปิด"}ส่วนลดเติม Token "${r.name}"` });
  return c.json({ promos: await listTokenPromos(c.env), now: now() });
});

// ---------- โอนคืนร้าน ----------
g.get("/paybacks", async (c) => {
  const t = now();
  const cutoff = todayCutoff(t);
  const due = await dueOrders(c.env, cutoff);
  const shopIds = [...new Set(due.map((o) => o.shop_id))];
  const { results: shops } = shopIds.length
    ? await c.env.DB.prepare(`SELECT id, name, promptpay_id, promptpay_name FROM shops WHERE id IN (${shopIds.map(() => "?").join(",")})`)
        .bind(...shopIds)
        .all<{ id: string; name: string; promptpay_id: string; promptpay_name: string }>()
    : { results: [] };
  const rows = await Promise.all(
    shops.map(async (s) => {
      const orders = due.filter((o) => o.shop_id === s.id);
      return {
        shop_id: s.id,
        name: s.name,
        // พร้อมเพย์ร้าน: เปิดดูได้เฉพาะหน้านี้ (บันทึกทุกครั้ง) เพื่อโอนคืนส่วนลดจากโค้ดของแอป
        promptpay_id: (await unseal(c.env, s.promptpay_id)) ?? "",
        promptpay_name: s.promptpay_name,
        count: orders.length,
        amount: orders.reduce((x, o) => x + o.platform_discount, 0),
        orders: orders.map((o) => ({
          code: o.code,
          amount: o.platform_discount,
          discount_code: o.discount_code,
          is_invite: Boolean(o.is_invite),
          created_at: o.created_at,
        })),
      };
    })
  );
  rows.sort((a, b) => b.amount - a.amount);
  const { results: history } = await c.env.DB.prepare(
    `SELECT p.id, p.shop_id, s.name, p.amount, p.order_count, p.slip_ref, p.paid_at, u.name AS paid_by
     FROM paybacks p JOIN shops s ON s.id = p.shop_id JOIN users u ON u.id = p.paid_by ORDER BY p.paid_at DESC LIMIT 30`
  ).all();
  const paid = await c.env.DB.prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM paybacks WHERE paid_at >= ?").bind(bkkMonthStart(t)).first<{ s: number }>();
  return c.json({
    cutoff_at: cutoff,
    round_at: cutoff + 11 * 3600,
    due_total: rows.reduce((x, r) => x + r.amount, 0),
    paid_this_month: paid?.s ?? 0,
    shops: rows,
    history,
  });
});

g.post("/paybacks", async (c) => {
  const b = await c.req.json<{ shop_id?: unknown; slip_ref?: unknown }>().catch(() => ({}) as { shop_id?: unknown; slip_ref?: unknown });
  const shopId = typeof b.shop_id === "string" ? b.shop_id : "";
  const ref = typeof b.slip_ref === "string" ? b.slip_ref.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  if (!shopId) return c.json({ error: "เลือกร้านก่อน" }, 400);
  if (ref.length < 4) return c.json({ error: "ใส่เลขอ้างอิงจากสลิปโอนเงิน" }, 400);
  const r = await recordPayback(c.env, shopId, ref, c.var.user!.id);
  if ("error" in r) return c.json(r, 409);
  c.set("audit", { target_type: "shop", target_id: shopId, detail: `โอนคืน ${(r.amount / 100).toLocaleString("th-TH")}฿ ${r.order_count} ออเดอร์` });
  return c.json(r);
});

// ---------- ร้านไม่ตอบเรื่องแจ้งปัญหาเกิน 24 ชม. ----------
type PRow = {
  id: string;
  order_id: string;
  code: string;
  category: keyof typeof PROBLEM_CATEGORIES;
  body: string;
  status: string;
  created_at: number;
  shop_replied_at: number | null;
  reminded: number;
  shop_flagged: number;
  escalated_at: number | null;
  closed_at: number | null;
  admin_note: string | null;
  shop_id: string;
  shop_name: string;
  customer_id: string;
  customer_name: string | null;
};
const problemSelect = `SELECT p.*, o.code, s.name AS shop_name, u.nickname AS customer_name
  FROM order_problems p JOIN orders o ON o.id = p.order_id JOIN shops s ON s.id = p.shop_id JOIN users u ON u.id = p.customer_id`;
const view = (p: PRow) => ({
  ...p,
  body: p.body || "รายละเอียดถูกลบแล้ว",
  category_text: PROBLEM_CATEGORIES[p.category] ?? p.category,
  shop_flagged: Boolean(p.shop_flagged),
});

g.get("/problems", async (c) => {
  const tab = c.req.query("tab");
  const status = tab === "following" ? "following" : tab === "closed" ? "closed" : "escalated"; // waiting;
  const { results } = await c.env.DB.prepare(
    `${problemSelect} WHERE p.status = ? ORDER BY ${status === "closed" ? "p.closed_at DESC" : "p.created_at"} LIMIT 100`
  )
    .bind(status)
    .all<PRow>();
  const counts = await c.env.DB.prepare(
    "SELECT SUM(status = 'escalated') AS escalated, SUM(status = 'following') AS following, SUM(status = 'closed' AND closed_at >= ?) AS closed_30d FROM order_problems"
  )
    .bind(now() - 30 * 86400)
    .first();
  return c.json({ problems: results.map(view), counts });
});

g.get("/problems/:id", async (c) => {
  const p = await c.env.DB.prepare(`${problemSelect} WHERE p.id = ?`).bind(c.req.param("id")).first<PRow>();
  if (!p) return c.json({ error: "ไม่พบเรื่องนี้" }, 404);
  const t = now();
  const stats = await c.env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM order_problems WHERE shop_id = ?1 AND escalated_at >= ?2) AS shop_silent_30d,
       (SELECT COUNT(*) FROM order_problems WHERE shop_id = ?1 AND shop_flagged = 1) AS shop_flags,
       (SELECT COUNT(*) FROM order_problems WHERE customer_id = ?3 AND created_at >= ?2) AS customer_reports_30d`
  )
    .bind(p.shop_id, t - 30 * 86400, p.customer_id)
    .first();
  // สถานะการจ่าย (ไม่แสดงยอดเงิน: แอดมินไม่เห็นยอดเงินของร้าน)
  const o = await c.env.DB.prepare("SELECT method, status, pay_method, paid_at FROM orders WHERE id = ?")
    .bind(p.order_id)
    .first<{ method: string; status: string; pay_method: string; paid_at: number | null }>();
  const timeline = [
    { at: p.created_at, what: "reported" },
    ...(p.reminded >= 1 ? [{ at: p.created_at + 3600, what: "remind_1h" }] : []),
    ...(p.reminded >= 2 ? [{ at: p.created_at + 12 * 3600, what: "remind_12h" }] : []),
    ...(p.shop_replied_at ? [{ at: p.shop_replied_at, what: "shop_replied" }] : []),
    ...(p.escalated_at ? [{ at: p.escalated_at, what: "escalated" }] : []),
    ...(p.closed_at ? [{ at: p.closed_at, what: "closed" }] : []),
  ].sort((a, b) => a.at - b.at);
  return c.json({ problem: view(p), stats, order: o, timeline });
});

/** follow = ทักร้านในนามทีมงาน · message_customer = ส่งข้อความถึงลูกค้า · flag_shop = ใส่ธงร้าน · close = ปิดเรื่อง */
g.post("/problems/:id/action", async (c) => {
  const p = await c.env.DB.prepare(`${problemSelect} WHERE p.id = ?`).bind(c.req.param("id")).first<PRow>();
  if (!p) return c.json({ error: "ไม่พบเรื่องนี้" }, 404);
  const b = await c.req.json<{ action?: unknown; text?: unknown }>().catch(() => ({}) as { action?: unknown; text?: unknown });
  const text = typeof b.text === "string" ? b.text.trim().slice(0, 500) : "";
  const t = now();
  const owner = await c.env.DB.prepare("SELECT owner_id FROM shops WHERE id = ?").bind(p.shop_id).first<{ owner_id: string }>();
  const what = PROBLEM_CATEGORIES[p.category] ?? "ปัญหาออเดอร์";
  if (p.status === "closed" && b.action !== "message_customer") return c.json({ error: "เรื่องนี้ปิดแล้ว" }, 409);
  switch (b.action) {
    case "follow": {
      if (!text) return c.json({ error: "พิมพ์ข้อความถึงร้านก่อน" }, 400);
      await c.env.DB.prepare("UPDATE order_problems SET status = 'following' WHERE id = ? AND status != 'closed'").bind(p.id).run();
      if (owner)
        await notify(c.env, owner.owner_id, {
          kind: "problem_team",
          title: [`ทีมงานกินแถวนี้: เรื่องออเดอร์ #${p.code}`, `Kin Taew Nee team: order #${p.code}`],
          body: [`${what} · ${text}`, text],
          url: `/shop?chat=${p.order_id}`,
        });
      break;
    }
    case "message_customer": {
      if (!text) return c.json({ error: "พิมพ์ข้อความถึงลูกค้าก่อน" }, 400);
      await notify(c.env, p.customer_id, {
        kind: "problem_team",
        title: [`ทีมงานกินแถวนี้: เรื่องออเดอร์ #${p.code}`, `Kin Taew Nee team: order #${p.code}`],
        body: [text, text],
        url: `/o/${p.order_id}`,
      });
      break;
    }
    case "flag_shop": {
      await c.env.DB.prepare("UPDATE order_problems SET shop_flagged = 1, admin_note = COALESCE(?, admin_note) WHERE id = ?")
        .bind(text || null, p.id)
        .run();
      if (owner)
        await notify(c.env, owner.owner_id, {
          kind: "problem_flag",
          title: ["ทีมงานบันทึกธงร้าน", "Your shop was flagged"],
          body: [`ไม่ตอบลูกค้าเรื่อง #${p.code} เกิน 24 ชม.${text ? ` · ${text}` : ""}`, `No reply to #${p.code} within 24h`],
          url: `/shop?chat=${p.order_id}`,
        });
      break;
    }
    case "close": {
      await c.env.DB.prepare("UPDATE order_problems SET status = 'closed', closed_at = ?, closed_by = ?, admin_note = COALESCE(?, admin_note) WHERE id = ?")
        .bind(t, c.var.user!.id, text || null, p.id)
        .run();
      await notify(c.env, p.customer_id, {
        kind: "problem_team",
        title: [`ปิดเรื่องออเดอร์ #${p.code} แล้ว`, `Order #${p.code} case closed`],
        body: [text || "ทีมงานปิดเรื่องนี้แล้ว ถ้ายังมีปัญหา แจ้งใหม่ได้", text || "Our team closed this case"],
        url: `/o/${p.order_id}`,
      });
      break;
    }
    default:
      return c.json({ error: "ไม่รู้จักคำสั่งนี้" }, 400);
  }
  c.set("audit", { target_type: "problem", target_id: p.id, detail: String(b.action) });
  return c.json({ ok: true });
});

export default g;
