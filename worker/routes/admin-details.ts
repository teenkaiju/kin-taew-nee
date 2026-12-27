/** รายละเอียดของแอดมิน: เมนูและคนในร้าน · โค้ดแจกลูกค้ารายตัว · บิลรายใบ และการเตือนร้าน */
import { pick } from "../services/pick.ts";
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { COUNTED_USE } from "../services/discounts.ts";
import { changeCustomerCode, listCustomerCodes } from "../services/customer-codes.ts";
import { billUrl, refreshOverdue } from "../services/billing.ts";
import { notify } from "../services/notify.ts";
import { imageUrl } from "../services/shops.ts";
import { postSupport } from "./support.ts";
import { shortName } from "./engage.ts";

const d = new Hono<AppEnv>();
d.use("*", requireUser, requireAdmin);

d.get("/shop/:id/menu", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, name, price, available, image_key FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL ORDER BY available DESC, name LIMIT 300"
  )
    .bind(c.req.param("id"))
    .all<{ image_key: string | null }>();
  return c.json({ items: results.map(({ image_key, ...m }) => ({ ...m, image_url: imageUrl(image_key) })) });
});

/** คนในร้าน: ชื่อ หน้าที่ เข้าใช้ล่าสุด และรับงานอยู่ไหม · ไม่มีเบอร์หรืออีเมล */
d.get("/shop/:id/people", async (c) => {
  const id = c.req.param("id");
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.nickname, 'owner' AS role, NULL AS on_duty, u.last_seen_at FROM shops s JOIN users u ON u.id = s.owner_id WHERE s.id = ?1
     UNION ALL
     SELECT u.id, u.name, u.nickname, f.role, f.on_duty, u.last_seen_at FROM shop_staff f JOIN users u ON u.id = f.user_id WHERE f.shop_id = ?1 AND f.removed_at IS NULL`
  )
    .bind(id)
    .all<{ id: string; name: string; nickname: string | null; role: string; on_duty: number | null; last_seen_at: number | null }>();
  const seen = await pick<{ seen_at: number }>(
    c.env,
    "SELECT user_id AS id, seen_at FROM presence WHERE user_id IN (SELECT value FROM json_each(?))",
    results.map((u) => u.id)
  );
  const { results: jobs } = await c.env.DB.prepare(
    "SELECT DISTINCT courier_id AS id FROM orders WHERE shop_id = ? AND status = 'delivering' AND courier_id IS NOT NULL"
  )
    .bind(id)
    .all<{ id: string }>();
  return c.json({
    people: results.map((u) => ({
      id: u.id,
      name: u.nickname?.trim() || shortName(u.name),
      role: u.role,
      on_duty: u.on_duty == null ? null : !!u.on_duty,
      delivering: jobs.some((j) => j.id === u.id),
      seen_at: seen.get(u.id)?.seen_at ?? u.last_seen_at,
    })),
    now: now(),
  });
});

// ---------- โค้ดแจกลูกค้ารายตัว ----------
d.get("/customer-codes/:id", async (c) => {
  const id = c.req.param("id");
  const t = now();
  const code = (await listCustomerCodes(c.env, t)).find((k) => k.id === id);
  if (!code) return c.json({ error: "ไม่พบโค้ดนี้" }, 404);
  const hold = t - 30 * 60;
  const [by, fresh] = await c.env.DB.batch<Record<string, any>>([
    c.env.DB.prepare(
      `SELECT s.id, s.name, COUNT(*) AS n FROM orders o JOIN shops s ON s.id = o.shop_id WHERE o.platform_code_id = ? AND ${COUNTED_USE} GROUP BY s.id ORDER BY n DESC LIMIT 20`
    ).bind(id, hold),
    // สั่งครั้งแรกในแอปด้วยโค้ดนี้
    c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM orders o WHERE o.platform_code_id = ? AND ${COUNTED_USE}
         AND NOT EXISTS (SELECT 1 FROM orders b WHERE b.customer_id = o.customer_id AND b.created_at < o.created_at AND b.paid_at IS NOT NULL)`
    ).bind(id, hold),
  ]);
  return c.json({ code, by_shop: by.results, new_customers: fresh.results[0]?.n ?? 0, now: t });
});

/** แก้จำนวนคน วันหมดเขต และร้านที่ใช้ได้ · ลดจำนวนต่ำกว่าที่ใช้ไปแล้วไม่ได้ · ส่วนลดและยอดขั้นต่ำแก้ไม่ได้ (ลูกค้าเห็นไปแล้ว) */
d.put("/customer-codes/:id", async (c) => {
  const id = c.req.param("id");
  const r = await changeCustomerCode(c.env, id, await c.req.json<Record<string, unknown>>().catch(() => ({})));
  if ("error" in r) return c.json({ error: r.error }, r.status);
  c.set("audit", { kind: "codes", detail: `แก้โค้ดแจกลูกค้า ${r.code}: ${r.what}` });
  return c.json({ ok: true });
});

// ---------- บิลรายใบ ----------
const billOf = (env: AppEnv["Bindings"], id: string) =>
  env.DB.prepare(
    `SELECT f.id, f.shop_id, f.month, f.completed_orders, f.tier, f.fee, f.status, f.free, f.due_at, f.paid_at, f.created_at, f.slip_status, f.slip_at, f.slip_key, f.check_result, f.admin_note, f.bill_no, f.pay_token,
       s.name AS shop_name, s.owner_id FROM platform_fees f JOIN shops s ON s.id = f.shop_id WHERE f.id = ?`
  )
    .bind(id)
    .first<Record<string, any>>();

d.get("/fees/:id", async (c) => {
  const f = await billOf(c.env, c.req.param("id"));
  if (!f) return c.json({ error: "ไม่พบบิลนี้" }, 404);
  const { results } = await c.env.DB.prepare(
    "SELECT id, month, completed_orders, fee, status, free FROM platform_fees WHERE shop_id = ? AND id != ? ORDER BY month DESC LIMIT 12"
  )
    .bind(f.shop_id, f.id)
    .all();
  const { slip_key, pay_token, check_result, owner_id: _o, ...bill } = f;
  return c.json({
    bill: { ...bill, has_slip: !!slip_key, check: check_result ? JSON.parse(check_result) : null, pay_url: pay_token ? billUrl(pay_token) : null },
    past: results,
    now: now(),
  });
});

const monthTH = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("th-TH", { month: "long", year: "numeric", timeZone: "UTC" });
const dayTH = (sec: number) => new Date(sec * 1000).toLocaleDateString("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

/** เตือนร้าน: ข้อความในแชทแอดมินและแจ้งเตือน · บอกแค่สถานะ ไม่มีลิงก์จ่าย (ข้อความนี้ขึ้นในแอปร้านบนมือถือด้วย) */
async function tellShop(env: AppEnv["Bindings"], f: Record<string, any>, adminId: string | null) {
  const late = f.status === "overdue";
  const text = `บิลค่าบริการเดือน${monthTH(f.month)} ${Number(f.fee).toLocaleString("th-TH")} บาท ${late ? "เลยกำหนดแล้ว" : `ครบกำหนด ${dayTH(f.due_at - 1)}`} ดูรายละเอียดได้ในอีเมลใบแจ้งค่าบริการหรือบนเว็บร้านค้า`;
  await postSupport(env, f.shop_id, "team", adminId, text);
  await notify(env, f.owner_id, {
    kind: "bill",
    title: [late ? "บิลค่าบริการเลยกำหนดแล้ว" : "เตือนบิลค่าบริการ", late ? "Service fee bill is overdue" : "Service fee bill reminder"],
    body: [`เดือน${monthTH(f.month)} ${f.fee} บาท`, `${f.month} · ${f.fee} baht`],
    url: "/shop/support",
  });
}

d.post("/fees/:id/tell", async (c) => {
  const f = await billOf(c.env, c.req.param("id"));
  if (!f || f.free || !["unpaid", "overdue"].includes(f.status)) return c.json({ error: "บิลนี้ไม่ได้ค้างอยู่" }, 409);
  await tellShop(c.env, f, c.var.user!.id);
  c.set("audit", { target_type: "shop", target_id: f.shop_id, detail: `ส่งบิล ${f.month} ในแชทร้าน` });
  return c.json({ ok: true });
});

/** เลื่อนกำหนดจ่าย 7 วัน นับจากกำหนดเดิมหรือวันนี้ (อันที่ช้ากว่า) */
d.post("/fees/:id/extend", async (c) => {
  const t = now();
  const r = await c.env.DB.prepare(
    "UPDATE platform_fees SET due_at = MAX(due_at, ?1) + 7 * 86400, status = 'unpaid' WHERE id = ?2 AND free = 0 AND status IN ('unpaid', 'overdue') RETURNING shop_id, due_at, month"
  )
    .bind(t, c.req.param("id"))
    .first<{ shop_id: string; due_at: number; month: string }>();
  if (!r) return c.json({ error: "บิลนี้ไม่ได้ค้างอยู่" }, 409);
  await refreshOverdue(c.env, r.shop_id);
  c.set("audit", { target_type: "shop", target_id: r.shop_id, detail: `เลื่อนกำหนดบิล ${r.month} ถึง ${dayTH(r.due_at - 1)}` });
  return c.json({ ok: true, due_at: r.due_at });
});

/** เตือนทุกร้านที่ยังไม่จ่าย (ไม่รวมร้านที่แนบสลิปรอตรวจ) · กดซ้ำได้หลัง 24 ชั่วโมง */
d.post("/bills/remind", async (c) => {
  const t = now();
  const last = await c.env.DB.prepare("SELECT value FROM platform_settings WHERE key = 'bills_reminded_at'").first<{ value: string }>();
  if (Number(last?.value ?? 0) > t - 86400) return c.json({ error: "เตือนไปแล้ววันนี้ เตือนได้วันละครั้ง" }, 409);
  const { results } = await c.env.DB.prepare(
    `SELECT f.id, f.shop_id, f.month, f.fee, f.status, f.due_at, s.owner_id FROM platform_fees f JOIN shops s ON s.id = f.shop_id
     WHERE s.demo_only = 0 AND f.free = 0 AND f.status IN ('unpaid', 'overdue') AND COALESCE(f.slip_status, '') != 'pending' ORDER BY f.due_at LIMIT 60`
  ).all<Record<string, any>>();
  if (!results.length) return c.json({ error: "ไม่มีร้านค้างจ่าย" }, 409);
  await c.env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES ('bills_reminded_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(String(t))
    .run();
  const admin = c.var.user!.id;
  c.executionCtx.waitUntil(
    (async () => {
      for (const f of results) await tellShop(c.env, f, admin).catch(() => {});
    })()
  );
  c.set("audit", { kind: "tokens", detail: `เตือนบิลค้างจ่าย ${results.length} ใบ` });
  return c.json({ ok: true, n: results.length });
});

export default d;
