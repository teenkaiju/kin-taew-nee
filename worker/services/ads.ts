/**
 * โฆษณา 2 แบบ
 * 1) ดันอันดับในหน้าแรก/ค้นหา: หักตามคลิกจริง (1 ผู้ชม/ร้าน/วัน นับครั้งเดียว) มีงบต่อวัน
 * 2) แบนเนอร์หน้าแรก: เหมา 7 วัน จำนวนช่องจำกัด
 */
import type { Env } from "../types.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { newId, now } from "./auth.ts";
import { getSettings } from "./tokens.ts";

export const BANNER_DAYS = 7;

/** ร้านที่โฆษณาค้นหาทำงานอยู่ตอนนี้ (token พอ งบวันนี้ยังไม่หมด ไม่ค้างค่าแพลตฟอร์ม) */
export async function sponsoredShopIds(env: Env): Promise<Set<string>> {
  const { cpc_price } = await getSettings(env);
  const { results } = await env.DB.prepare(
    `SELECT a.shop_id FROM ad_search a JOIN shops s ON s.id = a.shop_id
     WHERE a.active = 1 AND s.status = 'approved' AND s.fee_overdue = 0 AND s.token_balance >= ?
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

export type Banner = { id: string; shop_id: string; image_key: string; price: number; starts_at: number; ends_at: number; status: string };

export async function activeBanners(env: Env) {
  const t = now();
  const { results } = await env.DB.prepare(
    `SELECT b.*, s.name AS shop_name FROM ad_banners b JOIN shops s ON s.id = b.shop_id
     WHERE b.status = 'active' AND b.starts_at <= ? AND b.ends_at > ? AND s.status = 'approved' AND s.fee_overdue = 0
     ORDER BY b.starts_at`
  )
    .bind(t, t)
    .all<Banner & { shop_name: string }>();
  return results;
}

export async function bannerSlotsUsed(env: Env) {
  const t = now();
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM ad_banners WHERE status = 'active' AND ends_at > ?").bind(t).first<{ n: number }>();
  return row?.n ?? 0;
}

/**
 * จองแบนเนอร์ 7 วัน เริ่มทันที — ทำใน batch เดียว:
 * หัก token (เฉพาะเมื่อยังมีช่องว่าง และร้านนี้ยังไม่มีแบนเนอร์ที่ยังไม่หมด) → บันทึกบัญชี → สร้างแบนเนอร์
 */
export async function bookBanner(env: Env, shopId: string, imageKey: string) {
  const { banner_price, banner_slots } = await getSettings(env);
  const id = newId();
  const t = now();
  const r = await env.DB.batch([
    env.DB.prepare(
      `UPDATE shops SET token_balance = token_balance - ? WHERE id = ? AND token_balance >= ?
         AND (SELECT COUNT(*) FROM ad_banners WHERE status = 'active' AND ends_at > ?) < ?
         AND NOT EXISTS (SELECT 1 FROM ad_banners WHERE shop_id = ? AND status = 'active' AND ends_at > ?)`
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
      `INSERT INTO ad_banners (id, shop_id, image_key, price, starts_at, ends_at, created_at)
       SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM token_ledger WHERE kind = 'ad_banner' AND ref = ?)`
    ).bind(id, shopId, imageKey, banner_price, t, t + BANNER_DAYS * 86400, t, id),
  ]);
  return (r[2].meta.changes ?? 0) === 1 ? { id } : null;
}
