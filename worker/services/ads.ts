/**
 * โฆษณา 2 แบบ
 * 1) ดันอันดับในหน้าแรก/ค้นหา: หักตามคลิกจริง (1 ผู้ชม/ร้าน/วัน นับครั้งเดียว) มีงบต่อวัน
 * 2) แบนเนอร์หน้าแรก: เหมา 7 วัน จำนวนช่องจำกัด
 */
import type { Env } from "../types.ts";
import { listedSql } from "../../shared/shop-hold.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { newId, now } from "./auth.ts";
import { getSettings } from "./tokens.ts";

export const BANNER_DAYS = 7;

/** ร้านที่โฆษณาค้นหาทำงานอยู่ตอนนี้ (token พอ งบวันนี้ยังไม่หมด ไม่ค้างค่าแพลตฟอร์ม) */
export async function sponsoredShopIds(env: Env): Promise<Set<string>> {
  const { cpc_price } = await getSettings(env);
  const { results } = await env.DB.prepare(
    `SELECT a.shop_id FROM ad_search a JOIN shops s ON s.id = a.shop_id
     WHERE a.active = 1 AND s.status = 'approved' AND s.fee_overdue = 0 AND s.demo_only = 0 AND ${listedSql("s")} AND s.token_balance >= ?
       AND COALESCE((SELECT SUM(cost) FROM ad_clicks k WHERE k.shop_id = a.shop_id AND k.day = ?), 0) + ? <= a.daily_budget`
  )
    .bind(cpc_price, bkkDay(now()), cpc_price)
    .all<{ shop_id: string }>();
  return new Set(results.map((r) => r.shop_id));
}

/**
 * บันทึกคลิกจากการ์ดโฆษณา: หัก token เฉพาะคลิกแรกของผู้ชมนั้นในวันนั้น
 * ไม่คิดเงินถ้าเจ้าของร้านหรือพนักงานร้านกดเอง หรือร้านไม่ได้อยู่ในสถานะโฆษณา
 */
export async function recordAdClick(env: Env, shopId: string, viewer: string, viewerUserId: string | null) {
  const shop = await env.DB.prepare("SELECT owner_id FROM shops WHERE id = ?").bind(shopId).first<{ owner_id: string }>();
  if (!shop || shop.owner_id === viewerUserId) return { charged: false };
  // พนักงานร้านกดร้านตัวเองก็ไม่คิด
  if (
    viewerUserId &&
    (await env.DB.prepare("SELECT 1 AS ok FROM shop_staff WHERE shop_id = ? AND user_id = ? AND removed_at IS NULL").bind(shopId, viewerUserId).first())
  )
    return { charged: false };
  if (!(await sponsoredShopIds(env)).has(shopId)) return { charged: false };
  const { cpc_price } = await getSettings(env);
  const day = bkkDay(now());
  const t = now();
  const ref = `${shopId}:${viewer}:${day}`;
  const r = await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO ad_clicks (shop_id, viewer, day, cost, created_at) VALUES (?, ?, ?, ?, ?)").bind(shopId, viewer, day, cpc_price, t),
    env.DB.prepare("UPDATE shops SET token_balance = token_balance - ? WHERE id = ? AND changes() = 1 AND token_balance >= ?").bind(
      cpc_price,
      shopId,
      cpc_price
    ),
    env.DB.prepare(
      "INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) SELECT ?, ?, ?, 'ad_click', 'ค่าคลิกโฆษณา', ?, ? WHERE changes() = 1"
    ).bind(newId(), shopId, -cpc_price, ref, t),
  ]);
  const inserted = (r[0].meta.changes ?? 0) === 1;
  const charged = (r[1].meta.changes ?? 0) === 1;
  // นับคลิกแล้วแต่หักไม่ได้ (token หมดพอดี) → ไม่คิดเงินคลิกนี้
  if (inserted && !charged) await env.DB.prepare("UPDATE ad_clicks SET cost = 0 WHERE shop_id = ? AND viewer = ? AND day = ?").bind(shopId, viewer, day).run();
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
};

/** แบนเนอร์ที่กินช่องอยู่: รอตรวจ (ไม่หมดอายุระหว่างรอ) หรือผ่านแล้วและยังไม่หมด */
const HOLDS_SLOT = "status = 'active' AND (review = 'pending' OR ends_at > ?)";

export async function activeBanners(env: Env) {
  const t = now();
  const { results } = await env.DB.prepare(
    `SELECT b.*, s.name AS shop_name, s.approved_at AS shop_approved_at FROM ad_banners b JOIN shops s ON s.id = b.shop_id
     WHERE b.status = 'active' AND b.review = 'approved' AND b.starts_at <= ? AND b.ends_at > ? AND s.status = 'approved' AND s.fee_overdue = 0 AND s.demo_only = 0 AND ${listedSql("s")}
     ORDER BY b.starts_at`
  )
    .bind(t, t)
    .all<Banner & { shop_name: string; shop_approved_at: number | null }>();
  return results;
}

/**
 * บันทึกยอดแสดง/ยอดกดแบนเนอร์ (ไม่คิดเงิน) — นับเฉพาะแบนเนอร์ที่ผ่านแล้วและยังไม่หมด
 * หน้าเว็บกันซ้ำ (เครื่องละ 1 ครั้งต่อแบนเนอร์ต่อ 30 นาที) + จำกัดจำนวนครั้งต่อชั่วโมงที่ middleware
 */
export async function recordBannerEvents(env: Env, views: string[], tap: string | null) {
  const t = now();
  const day = bkkDay(t);
  const live = `SELECT id FROM ad_banners WHERE id = ? AND status = 'active' AND review = 'approved' AND ends_at > ?`;
  const stmts = [
    ...views.map((id) =>
      env.DB.prepare(
        `INSERT INTO ad_banner_stats (banner_id, day, views, taps) SELECT id, ?, 1, 0 FROM (${live}) WHERE true
         ON CONFLICT(banner_id, day) DO UPDATE SET views = views + 1`
      ).bind(day, id, t)
    ),
    ...(tap
      ? [
          env.DB.prepare(
            `INSERT INTO ad_banner_stats (banner_id, day, views, taps) SELECT id, ?, 0, 1 FROM (${live}) WHERE true
             ON CONFLICT(banner_id, day) DO UPDATE SET taps = taps + 1`
          ).bind(day, tap, t),
        ]
      : []),
  ];
  if (stmts.length) await env.DB.batch(stmts);
}

/** ยอดแสดง/กด ของแบนเนอร์หนึ่ง: รวมทั้งแคมเปญ และวันนี้ */
export async function bannerStats(env: Env, bannerId: string) {
  const row = await env.DB.prepare(
    `SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(taps), 0) AS taps,
       COALESCE(SUM(CASE WHEN day = ? THEN views END), 0) AS today_views, COALESCE(SUM(CASE WHEN day = ? THEN taps END), 0) AS today_taps
     FROM ad_banner_stats WHERE banner_id = ?`
  )
    .bind(bkkDay(now()), bkkDay(now()), bannerId)
    .first<{ views: number; taps: number; today_views: number; today_taps: number }>();
  return row ?? { views: 0, taps: 0, today_views: 0, today_taps: 0 };
}

export async function bannerSlotsUsed(env: Env) {
  const t = now();
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ad_banners WHERE ${HOLDS_SLOT}`).bind(t).first<{ n: number }>();
  return row?.n ?? 0;
}

/**
 * จองแบนเนอร์ 7 วัน — ทำใน batch เดียว:
 * หัก token (เฉพาะเมื่อยังมีช่องว่าง และร้านนี้ยังไม่มีแบนเนอร์ที่รอตรวจหรือยังไม่หมด) → บันทึกบัญชี → สร้างแบนเนอร์สถานะรอตรวจ
 * แบนเนอร์จองช่องไว้ระหว่างรอ และเริ่มนับ 7 วันเมื่อแอดมินกดผ่าน (approveBanner)
 */
export async function bookBanner(env: Env, shopId: string, imageKey: string) {
  const { banner_price, banner_slots } = await getSettings(env);
  const id = newId();
  const t = now();
  const r = await env.DB.batch([
    env.DB.prepare(
      `UPDATE shops SET token_balance = token_balance - ? WHERE id = ? AND token_balance >= ?
         AND (SELECT COUNT(*) FROM ad_banners WHERE ${HOLDS_SLOT}) < ?
         AND NOT EXISTS (SELECT 1 FROM ad_banners WHERE shop_id = ? AND ${HOLDS_SLOT})`
    ).bind(banner_price, shopId, banner_price, t, banner_slots, shopId, t),
    env.DB.prepare(`INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) SELECT ?, ?, ?, 'ad_banner', ?, ?, ? WHERE changes() = 1`).bind(
      newId(),
      shopId,
      -banner_price,
      `แบนเนอร์หน้าแรก ${BANNER_DAYS} วัน`,
      id,
      t
    ),
    env.DB.prepare(
      `INSERT INTO ad_banners (id, shop_id, image_key, price, starts_at, ends_at, review, created_at)
       SELECT ?, ?, ?, ?, ?, ?, 'pending', ? WHERE EXISTS (SELECT 1 FROM token_ledger WHERE kind = 'ad_banner' AND ref = ?)`
    ).bind(id, shopId, imageKey, banner_price, t, t + BANNER_DAYS * 86400, t, id),
  ]);
  return (r[2].meta.changes ?? 0) === 1 ? { id } : null;
}

/** แอดมินกดผ่าน: เริ่มนับ 7 วันตั้งแต่ตอนนี้ — ผ่านได้เมื่อแบนเนอร์ที่ขึ้นอยู่ยังไม่เต็มช่อง */
export async function approveBanner(env: Env, id: string): Promise<"ok" | "not_pending" | "full"> {
  const { banner_slots } = await getSettings(env);
  const t = now();
  const r = await env.DB.prepare(
    `UPDATE ad_banners SET review = 'approved', reviewed_at = ?, starts_at = ?, ends_at = ?
     WHERE id = ? AND status = 'active' AND review = 'pending'
       AND (SELECT COUNT(*) FROM ad_banners WHERE status = 'active' AND review = 'approved' AND ends_at > ?) < ?`
  )
    .bind(t, t, t + BANNER_DAYS * 86400, id, t, banner_slots)
    .run();
  if (r.meta.changes) return "ok";
  const row = await env.DB.prepare("SELECT 1 AS ok FROM ad_banners WHERE id = ? AND status = 'active' AND review = 'pending'").bind(id).first();
  return row ? "full" : "not_pending";
}

/** แอดมินไม่ให้ผ่าน: ปิดแบนเนอร์และคืน Token เต็มจำนวน (กันคืนซ้ำด้วยเงื่อนไข review = 'pending') */
export async function rejectBanner(env: Env, id: string, note: string) {
  const t = now();
  const banner = await env.DB.prepare("SELECT id, shop_id, price FROM ad_banners WHERE id = ? AND status = 'active' AND review = 'pending'")
    .bind(id)
    .first<{ id: string; shop_id: string; price: number }>();
  if (!banner) return null;
  const r = await env.DB.batch([
    env.DB.prepare(
      "UPDATE ad_banners SET status = 'cancelled', review = 'rejected', review_note = ?, reviewed_at = ? WHERE id = ? AND status = 'active' AND review = 'pending'"
    ).bind(note, t, id),
    env.DB.prepare("UPDATE shops SET token_balance = token_balance + ? WHERE id = ? AND changes() = 1").bind(banner.price, banner.shop_id),
    env.DB.prepare(
      "INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) SELECT ?, ?, ?, 'ad_refund', 'คืน Token แบนเนอร์ (ไม่ผ่านการตรวจ)', ?, ? WHERE changes() = 1"
    ).bind(newId(), banner.shop_id, banner.price, id, t),
  ]);
  return (r[0].meta.changes ?? 0) === 1 ? { shop_id: banner.shop_id, refund: banner.price } : null;
}
