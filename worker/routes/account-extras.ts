/**
 * หน้าบัญชีใหม่ (ดีไซน์ "บัญชี · ใหม่" 15–16 ธ.ค. 2026): สรุปการกิน · ข้อมูลการกิน · ตั้งค่าแจ้งเตือน · ที่อยู่ที่บันทึกไว้
 * · ร้านและเมนูโปรด · โค้ดของฉัน · ชวนเพื่อน · รีวิวของฉัน (แก้/ลบได้ 7 วัน) · แจ้งปัญหาออเดอร์
 * API เดียวกันทั้งเว็บ iOS Android (ดู docs/APP-API.md)
 */
import { haversineKm } from "../../shared/geo.ts";
import { maskBadWords } from "../../shared/clean-words.ts";
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { newId, now, requireUser } from "../services/auth.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { loadOrderFor } from "../services/orders.ts";
import { imageUrl } from "../services/shops.ts";
import { notify } from "../services/notify.ts";
import { AUTO_HIDDEN, reviewRules, tellHeld } from "../services/review-rules.ts";
import { chatInsert } from "./chat-cards.ts";
import { shortName } from "./engage.ts";
import { describeDiscount, normalizeCode } from "../../shared/discount.ts";
import { COUNTED_USE } from "../services/discounts.ts";
import { getInviteSettings, inviteCodeOf, platformSpendThisMonth } from "../services/invite.ts";
import { inviteLive } from "../../shared/invite.ts";
import { cleanDiet, parseDiet } from "../../shared/diet.ts";
import { NOTIFY_CATEGORIES, parseNotifyPrefs } from "../../shared/notify-prefs.ts";
import { cleanReviewTags, parseReviewTags, reviewTagsValue } from "../../shared/review-tags.ts";
import { isProblemCategory, PROBLEM_CATEGORIES, PROBLEM_WINDOW_DAYS } from "../../shared/problems.ts";

const x = new Hono<AppEnv>();
x.use("/account/*", requireUser);

const REVIEW_EDIT_SEC = 7 * 86400;
const MAX_ADDRESSES = 10;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** ช่วงเดือนตามเวลาไทย: "2026-12" → [เริ่ม, สิ้นสุด) · ไม่ส่ง/ผิดรูป = เดือนนี้ */
function monthRange(raw: string | undefined, t: number): [number, number, string] {
  const d = new Date((t + 7 * 3600) * 1000);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  const mm = /^(\d{4})-(\d{2})$/.exec(raw ?? "");
  if (mm && +mm[2] >= 1 && +mm[2] <= 12) [y, m] = [+mm[1], +mm[2] - 1];
  const start = Date.UTC(y, m, 1) / 1000 - 7 * 3600;
  const end = Date.UTC(y, m + 1, 1) / 1000 - 7 * 3600;
  return [start, end, `${y}-${String(m + 1).padStart(2, "0")}`];
}

/** ออเดอร์ที่นับในสรุป: ร้านยืนยันรับเงินแล้ว และไม่ถูกยกเลิก/ปฏิเสธ */
const SPENT = "o.paid_at IS NOT NULL AND o.status NOT IN ('cancelled','rejected')";

// ---------- สรุปการกิน (เห็นแค่เจ้าของบัญชี) ----------
x.get("/account/summary", async (c) => {
  const uid = c.var.user!.id;
  const t = now();
  const [start, end, month] = monthRange(c.req.query("month"), t);
  const [prevStart] = monthRange(undefined, start - 86400);
  const [tot, prev, weeks, shops, menu, hours] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(o.total), 0) AS spent FROM orders o WHERE o.customer_id = ? AND ${SPENT} AND o.created_at >= ? AND o.created_at < ?`
    ).bind(uid, start, end),
    c.env.DB.prepare(
      `SELECT COALESCE(SUM(o.total), 0) AS spent FROM orders o WHERE o.customer_id = ? AND ${SPENT} AND o.created_at >= ? AND o.created_at < ?`
    ).bind(uid, prevStart, start),
    c.env.DB.prepare(
      `SELECT CAST((o.created_at - ?) / 604800 AS INTEGER) AS w, COALESCE(SUM(o.total), 0) AS spent FROM orders o
       WHERE o.customer_id = ? AND ${SPENT} AND o.created_at >= ? AND o.created_at < ? GROUP BY w ORDER BY w`
    ).bind(start, uid, start, end),
    c.env.DB.prepare(
      `SELECT s.id, s.name, COUNT(*) AS orders, SUM(o.total) AS spent FROM orders o JOIN shops s ON s.id = o.shop_id
       WHERE o.customer_id = ? AND ${SPENT} AND o.created_at >= ? AND o.created_at < ? GROUP BY s.id ORDER BY orders DESC, spent DESC LIMIT 3`
    ).bind(uid, start, end),
    c.env.DB.prepare(
      `SELECT i.name, SUM(i.qty) AS qty FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE o.customer_id = ? AND ${SPENT} AND o.created_at >= ? AND o.created_at < ? GROUP BY i.name ORDER BY qty DESC LIMIT 1`
    ).bind(uid, start, end),
    c.env.DB.prepare(
      `SELECT CAST(((o.created_at + 25200) % 86400) / 3600 AS INTEGER) AS h, COUNT(*) AS n FROM orders o
       WHERE o.customer_id = ? AND ${SPENT} AND o.created_at >= ? AND o.created_at < ? GROUP BY h ORDER BY n DESC LIMIT 1`
    ).bind(uid, start, end),
  ]);
  const total = tot.results[0] as { orders: number; spent: number };
  const weekly = Array.from(
    { length: Math.ceil((end - start) / 604800) },
    (_, i) => (weeks.results as { w: number; spent: number }[]).find((r) => r.w === i)?.spent ?? 0
  );
  const top = menu.results[0] as { name: string; qty: number } | undefined;
  const hour = hours.results[0] as { h: number } | undefined;
  return c.json({
    month,
    orders: total.orders,
    spent: total.spent,
    avg: total.orders ? Math.round(total.spent / total.orders) : 0,
    prev_spent: (prev.results[0] as { spent: number }).spent,
    weekly,
    top_shops: shops.results,
    top_menu: top ? { name: top.name, qty: top.qty } : null,
    usual_hour: hour?.h ?? null,
  });
});

// ---------- ข้อมูลการกิน ----------
x.get("/account/diet", (c) => c.json({ diet: parseDiet(c.var.user!.diet_json) }));
x.put("/account/diet", async (c) => {
  const diet = cleanDiet(await c.req.json().catch(() => ({})));
  await c.env.DB.prepare("UPDATE users SET diet_json = ? WHERE id = ?").bind(JSON.stringify(diet), c.var.user!.id).run();
  return c.json({ diet });
});

// ---------- ตั้งค่าแจ้งเตือน ----------
x.get("/account/notify-prefs", (c) => c.json({ prefs: parseNotifyPrefs(c.var.user!.notify_prefs, c.var.user!.promo_opt_in) }));
x.put("/account/notify-prefs", async (c) => {
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const prefs = parseNotifyPrefs(c.var.user!.notify_prefs, c.var.user!.promo_opt_in);
  for (const k of NOTIFY_CATEGORIES) if (typeof b[k] === "boolean") prefs[k] = b[k] as boolean;
  // คงช่อง shop (สวิตช์ฝั่งร้านของคนเดียวกัน) ไว้
  await c.env.DB.prepare(
    "UPDATE users SET notify_prefs = json_patch(CASE WHEN json_valid(notify_prefs) THEN notify_prefs ELSE '{}' END, ?), promo_opt_in = ? WHERE id = ?"
  )
    .bind(JSON.stringify(prefs), prefs.promo ? 1 : 0, c.var.user!.id)
    .run();
  return c.json({ prefs });
});

// ---------- ที่อยู่ที่บันทึกไว้ (ร้านเห็นที่อยู่และหมายเหตุ ไม่เห็นเบอร์) ----------
type Addr = { id: string; label: string; place: string | null; note: string | null; lat: number; lng: number; is_default: number; created_at: number };
const addrView = (a: Addr) => ({ ...a, is_default: Boolean(a.is_default) });
function readAddr(b: Record<string, unknown>) {
  const label = str(b.label, 40);
  const place = str(b.place, 80) || null;
  const note = str(b.note, 160) || null;
  const lat = Number(b.lat);
  const lng = Number(b.lng);
  if (!label) return { error: "ตั้งชื่อที่อยู่ก่อน เช่น หอ หรือ ที่ทำงาน" } as const;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || b.lat == null || b.lng == null)
    return { error: "ปักหมุดตำแหน่งก่อน" } as const;
  return { label, place, note, lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, is_default: b.is_default === true } as const;
}

x.get("/account/addresses", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, label, place, note, lat, lng, is_default, created_at FROM saved_addresses WHERE user_id = ? ORDER BY is_default DESC, created_at"
  )
    .bind(c.var.user!.id)
    .all<Addr>();
  return c.json({ addresses: results.map(addrView), max: MAX_ADDRESSES });
});

x.post("/account/addresses", rateLimit("address", 30, 600), async (c) => {
  const uid = c.var.user!.id;
  const a = readAddr(await c.req.json<Record<string, unknown>>().catch(() => ({})));
  if ("error" in a) return c.json(a, 400);
  const n = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM saved_addresses WHERE user_id = ?").bind(uid).first<{ n: number }>();
  if ((n?.n ?? 0) >= MAX_ADDRESSES) return c.json({ error: `บันทึกได้สูงสุด ${MAX_ADDRESSES} ที่` }, 409);
  const id = newId();
  const first = (n?.n ?? 0) === 0;
  await c.env.DB.batch([
    ...(a.is_default && !first ? [c.env.DB.prepare("UPDATE saved_addresses SET is_default = 0 WHERE user_id = ?").bind(uid)] : []),
    c.env.DB.prepare("INSERT INTO saved_addresses (id, user_id, label, place, note, lat, lng, is_default, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(
      id,
      uid,
      a.label,
      a.place,
      a.note,
      a.lat,
      a.lng,
      a.is_default || first ? 1 : 0,
      now()
    ),
  ]);
  return c.json({ id });
});

x.patch("/account/addresses/:id", async (c) => {
  const uid = c.var.user!.id;
  const cur = await c.env.DB.prepare("SELECT * FROM saved_addresses WHERE id = ? AND user_id = ?").bind(c.req.param("id"), uid).first<Addr>();
  if (!cur) return c.json({ error: "ไม่พบที่อยู่" }, 404);
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const a = readAddr({ label: cur.label, place: cur.place, note: cur.note, lat: cur.lat, lng: cur.lng, ...b });
  if ("error" in a) return c.json(a, 400);
  // แอปรุ่นเก่าไม่ส่ง place: ย้ายหมุดไปที่อื่นแล้วชื่อสถานที่เดิมต้องไม่ค้าง
  const place = b.place === undefined && haversineKm(cur.lat, cur.lng, a.lat, a.lng) > 0.1 ? null : a.place;
  await c.env.DB.batch([
    ...(a.is_default ? [c.env.DB.prepare("UPDATE saved_addresses SET is_default = 0 WHERE user_id = ?").bind(uid)] : []),
    c.env.DB.prepare(
      "UPDATE saved_addresses SET label = ?, place = ?, note = ?, lat = ?, lng = ?, is_default = CASE WHEN ? THEN 1 ELSE is_default END WHERE id = ?"
    ).bind(a.label, place, a.note, a.lat, a.lng, a.is_default ? 1 : 0, cur.id),
  ]);
  return c.json({ ok: true });
});

x.delete("/account/addresses/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM saved_addresses WHERE id = ? AND user_id = ?").bind(c.req.param("id"), c.var.user!.id).run();
  return c.json({ ok: true });
});

// ---------- ร้านและเมนูโปรด ----------
x.get("/account/favorites", async (c) => {
  const uid = c.var.user!.id;
  const [shops, menus] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT s.id, s.name, s.image_key, s.rating_sum, s.rating_count FROM favorites f JOIN shops s ON s.id = f.shop_id
       WHERE f.user_id = ? AND s.status = 'approved' ORDER BY f.created_at DESC LIMIT 50`
    ).bind(uid),
    c.env.DB.prepare(
      `SELECT m.id, m.name, m.price, m.available, m.image_key, s.id AS shop_id, s.name AS shop_name FROM favorite_menus f
       JOIN menu_items m ON m.id = f.menu_item_id JOIN shops s ON s.id = m.shop_id
       WHERE f.user_id = ? AND m.deleted_at IS NULL AND s.status = 'approved' ORDER BY f.created_at DESC LIMIT 50`
    ).bind(uid),
  ]);
  type S = { id: string; name: string; image_key: string | null; rating_sum: number; rating_count: number };
  type M = { id: string; name: string; price: number; available: number; image_key: string | null; shop_id: string; shop_name: string };
  return c.json({
    shops: (shops.results as S[]).map((s) => ({
      id: s.id,
      name: s.name,
      image_url: imageUrl(s.image_key),
      rating: s.rating_count ? Math.round((s.rating_sum / s.rating_count) * 10) / 10 : null,
    })),
    menus: (menus.results as M[]).map(({ image_key, available, ...m }) => ({ ...m, available: Boolean(available), image_url: imageUrl(image_key) })),
  });
});

x.put("/account/favorite-menus/:id", rateLimit("favorite", 60, 600), async (c) => {
  const m = await c.env.DB.prepare("SELECT id FROM menu_items WHERE id = ? AND deleted_at IS NULL").bind(c.req.param("id")).first<{ id: string }>();
  if (!m) return c.json({ error: "ไม่พบเมนู" }, 404);
  await c.env.DB.prepare("INSERT OR IGNORE INTO favorite_menus (user_id, menu_item_id, created_at) VALUES (?, ?, ?)").bind(c.var.user!.id, m.id, now()).run();
  return c.json({ ok: true });
});

x.delete("/account/favorite-menus/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM favorite_menus WHERE user_id = ? AND menu_item_id = ?").bind(c.var.user!.id, c.req.param("id")).run();
  return c.json({ ok: true });
});

// ---------- โค้ดของฉัน: โค้ดแพลตฟอร์ม (รางวัลชวนเพื่อน ใช้ได้ทุกร้าน) + โค้ดร้านที่เก็บไว้ ----------
x.get("/account/codes", async (c) => {
  const uid = c.var.user!.id;
  const t = now();
  const [plat, shop] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT p.id, p.code, p.kind, p.amount, p.min_order, p.expires_at, p.created_at,
         (SELECT o.created_at FROM orders o WHERE o.platform_code_id = p.id AND ${COUNTED_USE} LIMIT 1) AS used_at
       FROM platform_codes p WHERE p.owner_user_id = ? ORDER BY p.created_at DESC LIMIT 50`
    ).bind(t - 30 * 60, uid),
    c.env.DB.prepare(
      `SELECT d.*, s.name AS shop_name, sc.created_at AS saved_at,
         (SELECT COUNT(*) FROM orders o WHERE o.discount_code_id = d.id AND o.customer_id = ? AND ${COUNTED_USE}) AS mine,
         (SELECT COUNT(*) FROM orders o WHERE o.discount_code_id = d.id AND ${COUNTED_USE}) AS used
       FROM saved_codes sc JOIN discount_codes d ON d.id = sc.code_id JOIN shops s ON s.id = d.shop_id
       WHERE sc.user_id = ? ORDER BY sc.created_at DESC LIMIT 50`
    ).bind(uid, t - 30 * 60, t - 30 * 60, uid),
  ]);
  type P = { id: string; code: string; kind: string; amount: number; min_order: number; expires_at: number | null; created_at: number; used_at: number | null };
  const codes = [
    ...(plat.results as P[]).map((p) => ({
      id: p.id,
      code: p.code,
      source: p.kind === "invite_reward" ? ("invite" as const) : ("platform" as const),
      shop_id: null,
      shop_name: null,
      description: `ลด ${(p.amount / 100).toLocaleString("th-TH")}฿${p.min_order ? ` เมื่อครบ ${(p.min_order / 100).toLocaleString("th-TH")}฿` : ""} · ใช้ได้ทุกร้าน`,
      discount: { kind: "baht" as const, value: p.amount, min_order: p.min_order ?? 0, max_discount: null },
      expires_at: p.expires_at,
      state: p.used_at ? "used" : p.expires_at != null && p.expires_at < t ? "expired" : "available",
    })),
    ...(shop.results as any[]).map((d) => {
      const ended = !d.active || d.admin_suspended_at || (d.ends_at != null && d.ends_at < t) || (d.total_limit != null && d.used >= d.total_limit);
      const usedUp = d.per_user_limit != null && d.mine >= d.per_user_limit;
      return {
        id: d.id,
        code: d.code,
        source: "shop" as const,
        shop_id: d.shop_id,
        shop_name: d.shop_name,
        description: describeDiscount(d),
        discount: { kind: d.kind as "baht" | "percent", value: d.value, min_order: d.min_order ?? 0, max_discount: d.max_discount ?? null },
        expires_at: d.ends_at,
        state: usedUp ? "used" : ended ? "expired" : "available",
      };
    }),
  ];
  return c.json({ codes });
});

// เก็บโค้ดร้าน (จากหน้าโปรของร้าน หรือพิมพ์เอง) · รหัสชวน/โค้ดแพลตฟอร์มไม่ต้องเก็บ ใส่ตอนสั่งได้เลย
x.post("/account/codes", rateLimit("save_code", 30, 600), async (c) => {
  const b = await c.req.json<{ code?: unknown; shop_id?: unknown }>().catch(() => ({}) as { code?: unknown; shop_id?: unknown });
  const code = normalizeCode(b.code);
  if (!code) return c.json({ error: "โค้ดต้องเป็นตัวอักษรหรือตัวเลข 3–16 ตัว" }, 400);
  const shopId = typeof b.shop_id === "string" ? b.shop_id : null;
  const d = await c.env.DB.prepare(
    `SELECT d.id FROM discount_codes d JOIN shops s ON s.id = d.shop_id WHERE d.code = ? AND d.show_public = 1 AND d.active = 1 AND d.admin_suspended_at IS NULL
       AND s.status = 'approved'${shopId ? " AND d.shop_id = ?" : ""} LIMIT 2`
  )
    .bind(...(shopId ? [code, shopId] : [code]))
    .all<{ id: string }>();
  if (d.results.length !== 1) {
    const p = await c.env.DB.prepare("SELECT 1 FROM platform_codes WHERE code = ? AND (owner_user_id = ? OR (owner_user_id IS NULL AND active = 1))")
      .bind(code, c.var.user!.id)
      .first();
    const inv = await c.env.DB.prepare("SELECT 1 FROM users WHERE invite_code = ?").bind(code).first();
    if (p || inv) return c.json({ error: "โค้ดนี้ใส่ตอนสั่งอาหารได้เลย ไม่ต้องเก็บ" }, 409);
    return c.json({ error: d.results.length > 1 ? "มีหลายร้านใช้โค้ดนี้ เก็บจากหน้าร้านแทน" : "ไม่พบโค้ดนี้" }, 404);
  }
  await c.env.DB.prepare("INSERT OR IGNORE INTO saved_codes (user_id, code_id, created_at) VALUES (?, ?, ?)")
    .bind(c.var.user!.id, d.results[0].id, now())
    .run();
  return c.json({ ok: true });
});

x.delete("/account/codes/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM saved_codes WHERE user_id = ? AND code_id = ?").bind(c.var.user!.id, c.req.param("id")).run();
  return c.json({ ok: true });
});

// ---------- ชวนเพื่อน ----------
x.get("/account/invite", async (c) => {
  const user = c.var.user!;
  const t = now();
  const s = await getInviteSettings(c.env);
  const live = inviteLive(s, await platformSpendThisMonth(c.env, t));
  // การ์ดชวนเพื่อนซ่อนเมื่อแอดมินปิด หรืองบเดือนนี้หมด
  if (!live) return c.json({ enabled: false });
  const { results } = await c.env.DB.prepare(
    `SELECT o.status, o.created_at, u.nickname FROM orders o JOIN users u ON u.id = o.customer_id
     WHERE o.invited_by = ? AND ${COUNTED_USE} ORDER BY o.created_at DESC LIMIT 30`
  )
    .bind(user.id, t - 30 * 60)
    .all<{ status: string; created_at: number; nickname: string | null }>();
  return c.json({
    enabled: true,
    code: await inviteCodeOf(c.env, user),
    friend_amount: s.friend_amount,
    reward_amount: s.reward_amount,
    min_order: s.min_order,
    reward_days: s.reward_days,
    invited_count: results.length,
    // ชื่อเล่นเพื่อนแบบย่อ (ตัวแรก + …) และสถานะ: ordered = สั่งแล้วรอรับ · completed = สำเร็จ ได้รางวัลแล้ว
    invited: results.map((r) => ({
      name: r.nickname ? `${[...r.nickname][0]}…` : "เพื่อน",
      state: r.status === "completed" ? "completed" : "ordered",
      at: r.created_at,
    })),
  });
});

// ---------- รีวิวของฉัน ----------
x.get("/account/reviews", async (c) => {
  const uid = c.var.user!.id;
  const t = now();
  const [pending, written] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT o.id AS order_id, o.code, o.updated_at AS completed_at, s.id AS shop_id, s.name AS shop_name,
         (SELECT GROUP_CONCAT(i.name, ' · ') FROM order_items i WHERE i.order_id = o.id) AS items
       FROM orders o JOIN shops s ON s.id = o.shop_id
       WHERE o.customer_id = ? AND o.status = 'completed' AND o.updated_at >= ? AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.order_id = o.id)
       ORDER BY o.updated_at DESC LIMIT 20`
    ).bind(uid, t - REVIEW_EDIT_SEC),
    c.env.DB.prepare(
      `SELECT r.order_id, r.rating, r.body, r.tags, r.reply, r.replied_at, r.team_reply, r.created_at, r.edited_at, s.id AS shop_id, s.name AS shop_name,
         (SELECT GROUP_CONCAT(i.name, ' · ') FROM order_items i WHERE i.order_id = r.order_id) AS items
       FROM reviews r JOIN shops s ON s.id = r.shop_id WHERE r.customer_id = ? AND r.deleted_at IS NULL ORDER BY r.created_at DESC LIMIT 50`
    ).bind(uid),
  ]);
  return c.json({
    pending: pending.results,
    written: (written.results as { created_at: number; tags: string | null }[]).map((r) => ({
      ...r,
      tags: parseReviewTags(r.tags),
      editable: t - r.created_at <= REVIEW_EDIT_SEC,
    })),
    // ชื่อที่ร้านและคนอื่นเห็นในรีวิว: ชื่อแบบย่อ (ชื่อแรก + อักษรแรกนามสกุล) เหมือนหน้ารีวิวร้าน (เจ้าของเลือก 16 ธ.ค.)
    shown_as: shortName(c.var.user!.name),
  });
});

x.patch("/orders/:id/review", requireUser, rateLimit("review", 10, 3600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const r = await c.env.DB.prepare("SELECT rating, created_at, hidden_at FROM reviews WHERE order_id = ? AND deleted_at IS NULL")
    .bind(found.order.id)
    .first<{ rating: number; created_at: number; hidden_at: number | null }>();
  if (!r) return c.json({ error: "ยังไม่ได้รีวิวออเดอร์นี้" }, 404);
  if (now() - r.created_at > REVIEW_EDIT_SEC) return c.json({ error: "แก้รีวิวได้ภายใน 7 วันหลังรีวิว" }, 409);
  const b = await c.req.json<{ rating?: unknown; body?: unknown; tags?: unknown }>().catch(() => ({}) as { rating?: unknown; body?: unknown; tags?: unknown });
  const rating = Math.round(Number(b.rating));
  if (!(rating >= 1 && rating <= 5)) return c.json({ error: "เลือกดาว 1–5" }, 400);
  const raw = typeof b.body === "string" ? b.body.trim().slice(0, 300) : "";
  const body = maskBadWords(raw);
  const tags = cleanReviewTags(b.tags);
  // แก้แล้วมีคำหยาบ: ซ่อนไว้ก่อนเหมือนรีวิวใหม่
  const hold = !r.hidden_at && body !== raw && (await reviewRules(c.env)).auto_hide;
  await c.env.DB.batch([
    // แอปรุ่นเก่าไม่ส่ง tags มา = ป้ายเดิมอยู่ต่อ
    tags
      ? c.env.DB.prepare("UPDATE reviews SET rating = ?, body = ?, tags = ?, edited_at = ? WHERE order_id = ?").bind(
          rating,
          body,
          reviewTagsValue(tags),
          now(),
          found.order.id
        )
      : c.env.DB.prepare("UPDATE reviews SET rating = ?, body = ?, edited_at = ? WHERE order_id = ?").bind(rating, body, now(), found.order.id),
    hold
      ? c.env.DB.prepare("UPDATE shops SET rating_sum = MAX(0, rating_sum - ?), rating_count = MAX(0, rating_count - 1) WHERE id = ?").bind(
          r.rating,
          found.shop.id
        )
      : c.env.DB.prepare("UPDATE shops SET rating_sum = rating_sum + ? WHERE id = ?").bind(r.hidden_at ? 0 : rating - r.rating, found.shop.id),
    ...(hold ? [c.env.DB.prepare("UPDATE reviews SET hidden_at = ?, hidden_note = ? WHERE order_id = ?").bind(now(), AUTO_HIDDEN, found.order.id)] : []),
  ]);
  if (hold) c.executionCtx.waitUntil(tellHeld(c.env, found.shop.id, found.order.code));
  return c.json({ ok: true });
});

x.delete("/orders/:id/review", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const r = await c.env.DB.prepare("SELECT rating, created_at, hidden_at FROM reviews WHERE order_id = ? AND deleted_at IS NULL")
    .bind(found.order.id)
    .first<{ rating: number; created_at: number; hidden_at: number | null }>();
  if (!r) return c.json({ ok: true });
  if (now() - r.created_at > REVIEW_EDIT_SEC) return c.json({ error: "ลบรีวิวได้ภายใน 7 วันหลังรีวิว" }, 409);
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM reviews WHERE order_id = ?").bind(found.order.id),
    // รีวิวที่ซ่อนอยู่ถูกหักดาวไปแล้วตอนซ่อน
    c.env.DB.prepare("UPDATE shops SET rating_sum = MAX(0, rating_sum - ?), rating_count = MAX(0, rating_count - ?) WHERE id = ?").bind(
      r.hidden_at ? 0 : r.rating,
      r.hidden_at ? 0 : 1,
      found.shop.id
    ),
  ]);
  return c.json({ ok: true });
});

// ---------- แจ้งปัญหาออเดอร์ (ส่งถึงร้านในแชท · ร้านเงียบเกิน 24 ชม. → ทีมงาน) ----------
type Problem = {
  id: string;
  order_id: string;
  category: string;
  body: string;
  status: string;
  created_at: number;
  shop_replied_at: number | null;
  escalated_at: number | null;
  closed_at: number | null;
};
const problemView = (p: Problem) => ({
  ...p,
  body: p.body || "รายละเอียดถูกลบแล้ว",
  category_text: PROBLEM_CATEGORIES[p.category as keyof typeof PROBLEM_CATEGORIES] ?? p.category,
});

x.post("/orders/:id/problem", requireUser, rateLimit("problem", 5, 3600), async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"));
  if (!found || found.role !== "customer") return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const { order, shop } = found;
  const t = now();
  if (order.status === "pending_payment") return c.json({ error: "ออเดอร์นี้ยังไม่ได้จ่ายเงิน" }, 409);
  if (t - order.created_at > PROBLEM_WINDOW_DAYS * 86400) return c.json({ error: `แจ้งปัญหาได้ภายใน ${PROBLEM_WINDOW_DAYS} วันหลังสั่ง` }, 409);
  const b = await c.req.json<{ category?: unknown; body?: unknown }>().catch(() => ({}) as { category?: unknown; body?: unknown });
  if (!isProblemCategory(b.category)) return c.json({ error: "เลือกเรื่องที่เกิดขึ้นก่อน" }, 400);
  const body = typeof b.body === "string" ? b.body.trim().slice(0, 500) : "";
  if (b.category === "other" && !body) return c.json({ error: "เล่าเรื่องที่เกิดขึ้นสั้น ๆ" }, 400);
  const open = await c.env.DB.prepare("SELECT 1 FROM order_problems WHERE order_id = ? AND status != 'closed'").bind(order.id).first();
  if (open) return c.json({ error: "แจ้งเรื่องออเดอร์นี้ไว้แล้ว รอร้านตอบในแชท" }, 409);
  const id = newId();
  const what = PROBLEM_CATEGORIES[b.category];
  const text = `แจ้งปัญหา: ${what}${body ? `\n${body}` : ""}`;
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO order_problems (id, order_id, customer_id, shop_id, category, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(
      id,
      order.id,
      order.customer_id,
      shop.id,
      b.category,
      body,
      t
    ),
    // การ์ดในแชทออเดอร์ (แอปเก่าที่ไม่รู้จัก kind นี้เห็นเป็นข้อความ)
    await chatInsert(c.env, order.id, "customer", "problem", text, { problem_id: id, category: b.category }, t),
  ]);
  c.executionCtx.waitUntil(
    notify(c.env, shop.owner_id, {
      kind: "problem",
      title: [`ลูกค้าแจ้งปัญหา #${order.code}`, `Problem reported #${order.code}`],
      body: [`${what} · ตอบในแชทภายใน 24 ชม.`, `Reply in chat within 24h`],
      url: `/shop?chat=${order.id}`,
    })
  );
  return c.json({ id });
});

x.get("/orders/:id/problem", requireUser, async (c) => {
  const found = await loadOrderFor(c, c.req.param("id"), { staff: true });
  if (!found) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  const p = await c.env.DB.prepare("SELECT * FROM order_problems WHERE order_id = ? ORDER BY created_at DESC LIMIT 1").bind(found.order.id).first<Problem>();
  return c.json({ problem: p ? problemView(p) : null });
});

x.get("/account/problems", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT p.*, o.code, s.name AS shop_name FROM order_problems p JOIN orders o ON o.id = p.order_id JOIN shops s ON s.id = p.shop_id
     WHERE p.customer_id = ? ORDER BY p.created_at DESC LIMIT 30`
  )
    .bind(c.var.user!.id)
    .all<Problem & { code: string; shop_name: string }>();
  return c.json({ problems: results.map(problemView) });
});

export default x;
