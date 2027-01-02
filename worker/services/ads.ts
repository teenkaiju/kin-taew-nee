/**
 * โฆษณา 2 แบบ
 * 1) การ์ดโฆษณาในรายการร้าน: หักต่อออเดอร์ที่สั่งจากการ์ดโฆษณาแล้วสำเร็จ (ตั้งแต่ 15 ธ.ค. 2026) มีงบต่อวัน
 * 2) แบนเนอร์หน้าแรก: คิดต่อครั้งที่แสดง มีงบต่อวัน ไม่จำกัดช่อง (ตั้งแต่ 15 ธ.ค. 2026 · แบบเหมา 7 วันที่จองไว้ก่อนยังแสดงจนครบ)
 */
import { ids as idList } from "./pick.ts";
import type { Env } from "../types.ts";
import { listedSql } from "../../shared/shop-hold.ts";
import { bkkDay, hourOf } from "../lib/bkk-time.ts";
import type { Via } from "./presence.ts";
import { newId, now } from "./auth.ts";
import { getSettings } from "./tokens.ts";

export const BANNER_DAYS = 7;

/** งบต่อวันขั้นต่ำของโฆษณาในรายการร้าน: ไม่ต่ำกว่าค่าที่แอดมินตั้ง และพอสำหรับอย่างน้อย 2 ออเดอร์ */
export const adMinDailyBudget = (s: { search_min_daily_budget: number; ad_order_price: number }) => Math.max(s.search_min_daily_budget, 2 * s.ad_order_price);

/** เก็บว่าใครเห็นโฆษณาไหนวันไหนกี่วัน (ใช้นับเป็นคน) */
export const AD_PEOPLE_KEEP_DAYS = 90;

/** 1 คนต่อโฆษณาต่อวัน = 1 แถว · tapped/ordered ติดครั้งเดียวต่อวัน */
export function seenStatement(env: Env, ad: string, viewer: string, via: Via, t: number, tapped = false) {
  return env.DB.prepare(
    `INSERT INTO ad_people (ad, day, viewer, hour, via, tapped) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT(ad, day, viewer) DO UPDATE SET tapped = 1 WHERE excluded.tapped = 1 AND tapped = 0`
  ).bind(ad, bkkDay(t), viewer, hourOf(t), via, tapped ? 1 : 0);
}

/** การ์ดโฆษณาในรายการร้านที่ขึ้นจอ (ไม่คิดเงิน นับให้ร้านและแอดมินดู) */
export async function recordCardViews(env: Env, shopIds: string[], viewer: string, viewerUserId: string | null, via: Via) {
  const live = await sponsoredShopIds(env);
  const ids: string[] = [];
  for (const id of shopIds) if (live.has(id) && !(await isShopTeam(env, id, viewerUserId))) ids.push(id);
  const t = now();
  if (ids.length) await env.DB.batch(ids.map((id) => seenStatement(env, `s:${id}`, viewer, via, t)));
}

/** สั่งร้านนี้ภายในวันเดียวกับที่กดแบนเนอร์ = คนที่สั่งจากแบนเนอร์ (viewers = บัญชี และเครื่องก่อนล็อกอิน) */
export async function markBannerOrder(env: Env, shopId: string, viewers: string[]) {
  const { results } = await env.DB.prepare("SELECT 'b:' || id AS id FROM ad_banners WHERE shop_id = ?").bind(shopId).all<{ id: string }>();
  if (!results.length) return;
  await env.DB.prepare(
    `UPDATE ad_people SET ordered = 1 WHERE day = ? AND tapped = 1 AND ordered = 0 AND viewer IN (${viewers.map(() => "?").join(",")})
       AND ad IN (SELECT value FROM json_each(?))`
  )
    .bind(bkkDay(now()), ...viewers, idList(results.map((r) => r.id)))
    .run();
}

/** ร้านที่โฆษณาในรายการทำงานอยู่ตอนนี้ → งบวันนี้ที่เหลือ (Token พอ 1 ออเดอร์ งบวันนี้ยังไม่หมด ไม่ค้างค่าแพลตฟอร์ม) */
export async function sponsoredBudgets(env: Env): Promise<Map<string, number>> {
  const { ad_order_price } = await getSettings(env);
  const spent = "COALESCE((SELECT SUM(cost) FROM ad_orders k WHERE k.shop_id = a.shop_id AND k.day = ?1), 0)";
  const { results } = await env.DB.prepare(
    `SELECT a.shop_id, a.daily_budget - ${spent} AS left FROM ad_search a JOIN shops s ON s.id = a.shop_id
     WHERE a.active = 1 AND s.status = 'approved' AND s.fee_overdue = 0 AND s.demo_only = 0 AND ${listedSql("s")} AND s.token_balance >= ?2
       AND ${spent} + ?2 <= a.daily_budget`
  )
    .bind(bkkDay(now()), ad_order_price)
    .all<{ shop_id: string; left: number }>();
  return new Map(results.map((r) => [r.shop_id, r.left]));
}
export const sponsoredShopIds = async (env: Env) => new Set((await sponsoredBudgets(env)).keys());

/** ผู้ใช้เป็นเจ้าของหรือพนักงานร้านนี้ไหม (กดโฆษณา/สั่งร้านตัวเองไม่คิดเงิน) */
async function isShopTeam(env: Env, shopId: string, userId: string | null) {
  if (!userId) return false;
  const row = await env.DB.prepare(
    `SELECT 1 AS ok FROM shops s WHERE s.id = ? AND (s.owner_id = ?
       OR EXISTS (SELECT 1 FROM shop_staff st WHERE st.shop_id = s.id AND st.user_id = ? AND st.removed_at IS NULL))`
  )
    .bind(shopId, userId, userId)
    .first();
  return !!row;
}

/**
 * บันทึกการกดการ์ดโฆษณาในรายการร้าน — นับเป็นสถิติให้ร้านเห็น ไม่คิดเงิน
 * (ตั้งแต่ 15 ธ.ค. 2026 คิดเงินต่อออเดอร์ที่สั่งจากการ์ดโฆษณาแล้วสำเร็จ ดู chargeAdOrder)
 */
export async function recordAdClick(env: Env, shopId: string, viewer: string, viewerUserId: string | null, via: Via = "web") {
  if (await isShopTeam(env, shopId, viewerUserId)) return { counted: false };
  if (!(await sponsoredShopIds(env)).has(shopId)) return { counted: false };
  const r = await env.DB.prepare("INSERT OR IGNORE INTO ad_clicks (shop_id, viewer, day, cost, created_at) VALUES (?, ?, ?, 0, ?)")
    .bind(shopId, viewer, bkkDay(now()), now())
    .run();
  await seenStatement(env, `s:${shopId}`, viewer, via, now(), true).run();
  return { counted: (r.meta.changes ?? 0) === 1 };
}

/** ออเดอร์ที่ลูกค้าบอกว่ามาจากการ์ดโฆษณา: นับเป็นออเดอร์จากโฆษณาเมื่อร้านอยู่ในโฆษณาตอนสั่ง และผู้สั่งไม่ใช่คนของร้าน */
export async function markAdOrder(env: Env, orderId: string, shopId: string, userId: string) {
  if (await isShopTeam(env, shopId, userId)) return false;
  if (!(await sponsoredShopIds(env)).has(shopId)) return false;
  await env.DB.prepare("UPDATE orders SET from_ad = 1 WHERE id = ? AND shop_id = ?").bind(orderId, shopId).run();
  return true;
}

/**
 * คิดค่าโฆษณาเมื่อออเดอร์จากการ์ดโฆษณาสำเร็จ: หัก ad_order_price Token ครั้งเดียวต่อออเดอร์ (ad_orders กันซ้ำ)
 * ไม่คิดถ้างบวันนี้เต็มหรือ Token ไม่พอ · ออเดอร์ที่ยกเลิก/ไม่สำเร็จไม่มาถึงตรงนี้
 */
export async function chargeAdOrder(env: Env, orderId: string) {
  const { ad_order_price: price } = await getSettings(env);
  const t = now();
  const day = bkkDay(t);
  const shopOf = "(SELECT shop_id FROM orders WHERE id = ?)";
  const r = await env.DB.batch([
    env.DB.prepare(
      `INSERT OR IGNORE INTO ad_orders (order_id, shop_id, day, cost, created_at)
       SELECT o.id, o.shop_id, ?, ?, ? FROM orders o JOIN ad_search a ON a.shop_id = o.shop_id JOIN shops s ON s.id = o.shop_id
       WHERE o.id = ? AND o.from_ad = 1 AND o.status = 'completed' AND s.token_balance >= ?
         AND COALESCE((SELECT SUM(cost) FROM ad_orders x WHERE x.shop_id = o.shop_id AND x.day = ?), 0) + ? <= a.daily_budget`
    ).bind(day, price, t, orderId, price, day, price),
    env.DB.prepare(`UPDATE shops SET token_balance = token_balance - ? WHERE id = ${shopOf} AND changes() = 1 AND token_balance >= ?`).bind(
      price,
      orderId,
      price
    ),
    env.DB.prepare(
      `INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at)
       SELECT ?, ${shopOf}, ?, 'ad_order', (SELECT 'ค่าโฆษณา ออเดอร์ ' || code FROM orders WHERE id = ?), ?, ? WHERE changes() = 1`
    ).bind(newId(), orderId, -price, orderId, orderId, t),
  ]);
  const charged = (r[2].meta.changes ?? 0) === 1;
  // บันทึกแล้วแต่หักไม่ได้ (Token หมดพอดี) → ไม่คิดเงินออเดอร์นี้
  if ((r[0].meta.changes ?? 0) === 1 && !charged) await env.DB.prepare("UPDATE ad_orders SET cost = 0 WHERE order_id = ?").bind(orderId).run();
  return { charged };
}

export type Banner = {
  id: string;
  shop_id: string;
  image_key: string;
  price: number;
  starts_at: number;
  ends_at: number;
  status: string;
  review: "pending" | "approved" | "rejected";
  billing: "flat" | "per_view";
  daily_budget: number;
};

/** แบนเนอร์คิดต่อครั้งที่แสดงไม่มีวันหมดเอง: แสดงจนร้านกดหยุด (ends_at = ตอนกดหยุด) */
export const PER_VIEW_RUN_DAYS = 365;

/** แบนเนอร์ที่กินช่องอยู่: รอตรวจ (ไม่หมดอายุระหว่างรอ) หรือผ่านแล้วและยังไม่หมด — ใช้กัน 1 ร้าน 1 แบนเนอร์ */
const HOLDS_SLOT = "status = 'active' AND (review = 'pending' OR ends_at > ?)";
/** ช่องจำกัดใช้กับแบบเหมา 7 วันเท่านั้น (แบบคิดต่อครั้งที่แสดงไม่จำกัดช่อง) */
const FLAT_SLOT = `billing = 'flat' AND ${HOLDS_SLOT}`;

/**
 * แบนเนอร์ที่ขึ้นหน้าแรกได้ตอนนี้
 * แบบคิดต่อครั้งที่แสดง: ร้านต้องมี Token เหลือ และงบวันนี้ยังไม่หมด
 */
export async function activeBanners(env: Env) {
  const t = now();
  const { results } = await env.DB.prepare(
    `SELECT b.*, s.name AS shop_name, s.approved_at AS shop_approved_at, COALESCE(st.cost, 0) AS cost_today
     FROM ad_banners b JOIN shops s ON s.id = b.shop_id
     LEFT JOIN ad_banner_stats st ON st.banner_id = b.id AND st.day = ?
     WHERE b.status = 'active' AND b.review = 'approved' AND b.starts_at <= ? AND b.ends_at > ? AND s.status = 'approved' AND s.fee_overdue = 0 AND s.demo_only = 0 AND ${listedSql("s")}
       AND (b.billing = 'flat' OR (s.token_balance > 0 AND COALESCE(st.cost, 0) < b.daily_budget))
     ORDER BY b.starts_at`
  )
    .bind(bkkDay(t), t, t)
    .all<Banner & { shop_name: string; shop_approved_at: number | null; cost_today: number }>();
  return results;
}

/**
 * บันทึกยอดแสดง/ยอดกด และหัก Token แบนเนอร์แบบคิดต่อครั้งที่แสดง — ทำใน batch เดียว (D1 batch = transaction)
 *
 * ต่อ 1 ยอดแสดง:
 * 1. กันซ้ำ: ผู้ชมเดิมนับได้ 1 ครั้งต่อแบนเนอร์ต่อช่วง 30 นาที (ad_banner_viewers) — คนปั่นยอดให้คู่แข่งเสียเงินไม่ได้ง่าย ๆ
 * 2. นับยอดแสดง
 * 3. แบบคิดต่อครั้งที่แสดง: นับเป็นยอดที่คิดเงิน ถ้างบวันนี้ยังไม่เต็มและร้านมี Token
 * 4–6. ถ้ายอดที่ต้องจ่ายสะสม (ปัดลง) มากกว่าที่หักไปแล้ว → หัก Token ส่วนต่าง ลงสมุดบัญชี (1 แถวต่อแบนเนอร์ต่อวัน) และจำยอดที่หักแล้ว
 * Token ไม่พอหัก = ยังไม่หัก (แบนเนอร์จะไม่ขึ้นเพราะ activeBanners ตัดร้านที่ Token หมด)
 */
export async function recordBannerEvents(env: Env, views: string[], tap: string | null, viewer: string, via: Via = "web") {
  const t = now();
  const day = bkkDay(t);
  const slot = Math.floor(t / 1800);
  const { banner_view_tokens: T, banner_view_count: V } = await getSettings(env);
  const live = `SELECT id FROM ad_banners WHERE id = ? AND status = 'active' AND review = 'approved' AND ends_at > ?`;
  const owed = `(SELECT CAST((billed_views * ?) / ? AS INTEGER) - cost FROM ad_banner_stats WHERE banner_id = ? AND day = ?)`;
  const shopOf = `(SELECT shop_id FROM ad_banners WHERE id = ?)`;
  const stmts = views.flatMap((id) => [
    env.DB.prepare(`INSERT OR IGNORE INTO ad_banner_viewers (banner_id, viewer, slot) SELECT id, ?, ? FROM (${live}) WHERE true`).bind(viewer, slot, id, t),
    env.DB.prepare(
      `INSERT INTO ad_banner_stats (banner_id, day, views, taps) SELECT ?, ?, 1, 0 WHERE changes() = 1
       ON CONFLICT(banner_id, day) DO UPDATE SET views = views + 1`
    ).bind(id, day),
    env.DB.prepare(
      `UPDATE ad_banner_stats SET billed_views = billed_views + 1
       WHERE banner_id = ? AND day = ? AND changes() = 1
         AND EXISTS (SELECT 1 FROM ad_banners b JOIN shops s ON s.id = b.shop_id
                     WHERE b.id = ? AND b.billing = 'per_view' AND s.token_balance > 0 AND CAST(((billed_views + 1) * ?) / ? AS INTEGER) <= b.daily_budget)`
    ).bind(id, day, id, T, V),
    env.DB.prepare(
      `UPDATE shops SET token_balance = token_balance - ${owed} WHERE id = ${shopOf} AND changes() = 1 AND ${owed} > 0 AND token_balance >= ${owed}`
    ).bind(T, V, id, day, id, T, V, id, day, T, V, id, day),
    env.DB.prepare(
      `INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at)
       SELECT ?, ${shopOf}, -${owed}, 'ad_banner', ?, ?, ? WHERE changes() = 1
       ON CONFLICT(id) DO UPDATE SET delta = delta + excluded.delta`
    ).bind(`bv-${id}-${day}`, id, T, V, id, day, `แบนเนอร์หน้าแรก (คิดตามการแสดง) ${day}`, id, t),
    env.DB.prepare(`UPDATE ad_banner_stats SET cost = CAST((billed_views * ?) / ? AS INTEGER) WHERE banner_id = ? AND day = ? AND changes() = 1`).bind(
      T,
      V,
      id,
      day
    ),
  ]);
  if (tap)
    stmts.push(
      env.DB.prepare(
        `INSERT INTO ad_banner_stats (banner_id, day, views, taps) SELECT id, ?, 0, 1 FROM (${live}) WHERE true
         ON CONFLICT(banner_id, day) DO UPDATE SET taps = taps + 1`
      ).bind(day, tap, t)
    );
  // นับเป็นคน: เฉพาะแบนเนอร์ที่ขึ้นอยู่จริง
  const { results: shown } = await env.DB.prepare(
    "SELECT id FROM ad_banners WHERE id IN (SELECT value FROM json_each(?)) AND status = 'active' AND review = 'approved' AND ends_at > ?"
  )
    .bind(idList([...views, tap]), t)
    .all<{ id: string }>();
  for (const { id } of shown) stmts.push(seenStatement(env, `b:${id}`, viewer, via, t, id === tap));
  if (stmts.length) await env.DB.batch(stmts);
}

/** ยอดแสดง/กด/Token ที่ใช้ ของแบนเนอร์หนึ่ง: รวมทั้งแคมเปญ และวันนี้ */
export async function bannerStats(env: Env, bannerId: string) {
  const d = bkkDay(now());
  const row = await env.DB.prepare(
    `SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(taps), 0) AS taps, COALESCE(SUM(cost), 0) AS cost,
       COALESCE(SUM(CASE WHEN day = ? THEN views END), 0) AS today_views, COALESCE(SUM(CASE WHEN day = ? THEN taps END), 0) AS today_taps,
       COALESCE(SUM(CASE WHEN day = ? THEN cost END), 0) AS today_cost
     FROM ad_banner_stats WHERE banner_id = ?`
  )
    .bind(d, d, d, bannerId)
    .first<{ views: number; taps: number; cost: number; today_views: number; today_taps: number; today_cost: number }>();
  return row ?? { views: 0, taps: 0, cost: 0, today_views: 0, today_taps: 0, today_cost: 0 };
}

/** ช่องแบบเหมา 7 วันที่ใช้อยู่ (แบนเนอร์เหมาที่จองไว้ก่อนเปลี่ยนเป็นคิดต่อครั้งที่แสดง) */
export async function bannerSlotsUsed(env: Env) {
  const t = now();
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ad_banners WHERE ${FLAT_SLOT}`).bind(t).first<{ n: number }>();
  return row?.n ?? 0;
}

/**
 * ส่งแบนเนอร์แบบคิดต่อครั้งที่แสดงให้ตรวจ: ยังไม่หัก Token (หักตอนแสดงจริง) · ร้านละ 1 แบนเนอร์ที่รอตรวจหรือยังแสดงอยู่
 * แอดมินกดผ่าน → ขึ้นหน้าแรกจนร้านกดหยุด (ไม่จำกัดช่อง)
 */
export async function bookBanner(env: Env, shopId: string, imageKey: string, dailyBudget: number) {
  const id = newId();
  const t = now();
  const r = await env.DB.prepare(
    `INSERT INTO ad_banners (id, shop_id, image_key, price, starts_at, ends_at, review, created_at, billing, daily_budget)
     SELECT ?, ?, ?, 0, ?, ?, 'pending', ?, 'per_view', ? WHERE NOT EXISTS (SELECT 1 FROM ad_banners WHERE shop_id = ? AND ${HOLDS_SLOT})`
  )
    .bind(id, shopId, imageKey, t, t + PER_VIEW_RUN_DAYS * 86400, t, dailyBudget, shopId, t)
    .run();
  return r.meta.changes ? { id } : null;
}

/** ร้านเปลี่ยนงบต่อวันของแบนเนอร์ (รอตรวจหรือแสดงอยู่) */
export async function setBannerBudget(env: Env, shopId: string, dailyBudget: number) {
  const r = await env.DB.prepare(`UPDATE ad_banners SET daily_budget = ? WHERE shop_id = ? AND billing = 'per_view' AND ${HOLDS_SLOT}`)
    .bind(dailyBudget, shopId, now())
    .run();
  return (r.meta.changes ?? 0) > 0;
}

/** ร้านหยุดแบนเนอร์: แสดงอยู่ = จบตอนนี้ · รอตรวจ = ยกเลิก (ยังไม่มีการหัก Token) */
export async function stopBanner(env: Env, shopId: string) {
  const t = now();
  const r = await env.DB.batch([
    env.DB.prepare(
      "UPDATE ad_banners SET ends_at = ? WHERE shop_id = ? AND billing = 'per_view' AND status = 'active' AND review = 'approved' AND ends_at > ?"
    ).bind(t, shopId, t),
    env.DB.prepare("UPDATE ad_banners SET status = 'cancelled' WHERE shop_id = ? AND billing = 'per_view' AND status = 'active' AND review = 'pending'").bind(
      shopId
    ),
  ]);
  return r.some((x) => (x.meta.changes ?? 0) > 0);
}

/**
 * แอดมินกดผ่าน: เริ่มแสดงตั้งแต่ตอนนี้
 * เหมา 7 วัน (แบบเดิม): ผ่านได้เมื่อแบนเนอร์เหมาที่ขึ้นอยู่ยังไม่เต็มช่อง · คิดต่อครั้งที่แสดง: ไม่จำกัดช่อง
 */
export async function approveBanner(env: Env, id: string): Promise<"ok" | "not_pending" | "full"> {
  const { banner_slots } = await getSettings(env);
  const t = now();
  const r = await env.DB.prepare(
    `UPDATE ad_banners SET review = 'approved', reviewed_at = ?, starts_at = ?,
       ends_at = ? + CASE billing WHEN 'per_view' THEN ? ELSE ? END
     WHERE id = ? AND status = 'active' AND review = 'pending'
       AND (billing = 'per_view' OR (SELECT COUNT(*) FROM ad_banners WHERE billing = 'flat' AND status = 'active' AND review = 'approved' AND ends_at > ?) < ?)`
  )
    .bind(t, t, t, PER_VIEW_RUN_DAYS * 86400, BANNER_DAYS * 86400, id, t, banner_slots)
    .run();
  if (r.meta.changes) return "ok";
  const row = await env.DB.prepare("SELECT 1 AS ok FROM ad_banners WHERE id = ? AND status = 'active' AND review = 'pending'").bind(id).first();
  return row ? "full" : "not_pending";
}

/** แอดมินไม่ให้ผ่าน: ปิดแบนเนอร์ · แบบเหมาคืน Token เต็มจำนวน (กันคืนซ้ำด้วยเงื่อนไข review = 'pending') · แบบคิดต่อครั้งยังไม่ได้หักจึงไม่มีอะไรคืน */
export async function rejectBanner(env: Env, id: string, note: string) {
  const t = now();
  const banner = await env.DB.prepare("SELECT id, shop_id, price FROM ad_banners WHERE id = ? AND status = 'active' AND review = 'pending'")
    .bind(id)
    .first<{ id: string; shop_id: string; price: number }>();
  if (!banner) return null;
  const close = env.DB.prepare(
    "UPDATE ad_banners SET status = 'cancelled', review = 'rejected', review_note = ?, reviewed_at = ? WHERE id = ? AND status = 'active' AND review = 'pending'"
  ).bind(note, t, id);
  if (banner.price <= 0) {
    const r = await close.run();
    return r.meta.changes ? { shop_id: banner.shop_id, refund: 0 } : null;
  }
  const r = await env.DB.batch([
    close,
    env.DB.prepare("UPDATE shops SET token_balance = token_balance + ? WHERE id = ? AND changes() = 1").bind(banner.price, banner.shop_id),
    env.DB.prepare(
      "INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) SELECT ?, ?, ?, 'ad_refund', 'คืน Token แบนเนอร์ (ไม่ผ่านการตรวจ)', ?, ? WHERE changes() = 1"
    ).bind(newId(), banner.shop_id, banner.price, id, t),
  ]);
  return (r[0].meta.changes ?? 0) === 1 ? { shop_id: banner.shop_id, refund: banner.price } : null;
}
