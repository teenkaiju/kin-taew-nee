/** สาธารณะ: แบนเนอร์หน้าแรก + บันทึกคลิกโฆษณา — mount ที่ / */
import { Hono, type Context } from "hono";
import type { AppEnv } from "../types.ts";
import { viaOf } from "../services/presence.ts";
import { activeBanners, recordAdClick, recordBannerEvents, recordCardViews } from "../services/ads.ts";
import { imageUrl } from "../services/shops.ts";
import { sha256Hex } from "../lib/slip-qr.ts";
import { bkkHour, NEW_SHOP_DAYS, paceWeight } from "../../shared/banner-rotation.ts";
import { BANNER_DAYS } from "../services/ads.ts";

const ads = new Hono<AppEnv>();

/** ผู้ชม = บัญชีผู้ใช้ หรือ IP (แฮช) ถ้ายังไม่ล็อกอิน */
export async function viewerOf(c: Context<AppEnv>) {
  const user = c.var.user;
  return user ? `u:${user.id}` : deviceOf(c);
}
/** เครื่องก่อนล็อกอิน (แฮช IP) */
export async function deviceOf(c: Context<AppEnv>) {
  const ip = c.req.header("CF-Connecting-IP") ?? "unknown";
  return `ip:${(await sha256Hex(new TextEncoder().encode(ip).buffer as ArrayBuffer)).slice(0, 32)}`;
}

/** ร้านที่อนุมัติไม่เกินกี่วันถือเป็นร้านใหม่ (ได้น้ำหนักแบนเนอร์เพิ่มเล็กน้อย ดู shared/banner-rotation.ts) */
const NEW_SHOP_S = NEW_SHOP_DAYS * 86400;

// แคชที่ edge 30 วิ ทุกคนได้รายการเดียวกัน → หน้าเว็บสุ่มลำดับเองด้วย weight/new_shop
ads.get("/banners", async (c) => {
  const list = await activeBanners(c.env);
  const t = Math.floor(Date.now() / 1000);
  return c.json({
    banners: list.map((b) => ({
      id: b.id,
      shop_id: b.shop_id,
      shop_name: b.shop_name,
      image_url: imageUrl(b.image_key),
      // เหมา 7 วัน (แบบเดิม): น้ำหนัก = Token ต่อวัน · คิดต่อครั้งที่แสดง: งบต่อวัน ปรับตามจังหวะใช้งบ (ใช้เร็วเกิน = ขึ้นน้อยลง)
      weight: b.billing === "per_view" ? paceWeight(b.daily_budget, b.cost_today, bkkHour(t)) : Math.round(b.price / BANNER_DAYS),
      new_shop: (b.shop_approved_at ?? 0) > t - NEW_SHOP_S,
    })),
  });
});

/**
 * ยอดแสดง/ยอดกดแบนเนอร์ · body: { views?: string[] (ไม่เกิน 5), tap?: string }
 * แบนเนอร์คิดต่อครั้งที่แสดง: หัก Token ตามยอดแสดงที่นับได้ (ผู้ชมเดิมนับ 1 ครั้งต่อ 30 นาที · เจ้าของ/พนักงานร้านไม่นับ)
 */
ads.post("/ads/banner-events", async (c) => {
  const b = await c.req.json<{ views?: unknown; tap?: unknown }>().catch(() => ({}) as { views?: unknown; tap?: unknown });
  const isId = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 64;
  const views = Array.isArray(b.views) ? [...new Set(b.views.filter(isId))].slice(0, 5) : [];
  const tap = isId(b.tap) ? b.tap : null;
  if (!views.length && !tap) return c.json({ error: "ไม่มีข้อมูล" }, 400);
  const user = c.var.user;
  let ids = views;
  if (user && ids.length) {
    // ไม่นับยอดแสดงแบนเนอร์ร้านตัวเอง (เจ้าของหรือพนักงาน)
    const { results } = await c.env.DB.prepare(
      `SELECT b.id FROM ad_banners b JOIN shops s ON s.id = b.shop_id
       WHERE b.id IN (${ids.map(() => "?").join(",")})
         AND (s.owner_id = ? OR EXISTS (SELECT 1 FROM shop_staff st WHERE st.shop_id = s.id AND st.user_id = ? AND st.removed_at IS NULL))`
    )
      .bind(...ids, user.id, user.id)
      .all<{ id: string }>();
    const own = new Set(results.map((r) => r.id));
    ids = ids.filter((id) => !own.has(id));
  }
  if (!ids.length && !tap) return c.body(null, 204);
  await recordBannerEvents(c.env, ids, tap, await viewerOf(c), viaOf(c.req.header("User-Agent") ?? ""));
  return c.body(null, 204);
});

/** การ์ดโฆษณาในรายการร้านที่ขึ้นจอ · body: { shops: string[] } ไม่เกิน 5 · ไม่คิดเงิน นับคนละครั้งต่อวัน */
ads.post("/ads/card-views", async (c) => {
  const b = await c.req.json<{ shops?: unknown }>().catch(() => ({}) as { shops?: unknown });
  const shops = Array.isArray(b.shops)
    ? [...new Set(b.shops.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64))].slice(0, 5)
    : [];
  if (!shops.length) return c.json({ error: "ไม่มีข้อมูล" }, 400);
  await recordCardViews(c.env, shops, await viewerOf(c), c.var.user?.id ?? null, viaOf(c.req.header("User-Agent") ?? ""));
  return c.body(null, 204);
});

ads.post("/ads/click", async (c) => {
  const b = await c.req.json<{ shopId?: string }>().catch(() => ({}) as { shopId?: string });
  if (!b.shopId) return c.json({ error: "shopId" }, 400);
  // 1 ผู้ชมคิดเงินได้ 1 ครั้งต่อร้านต่อวัน
  const user = c.var.user;
  await recordAdClick(c.env, b.shopId, await viewerOf(c), user?.id ?? null, viaOf(c.req.header("User-Agent") ?? ""));
  return c.json({ ok: true });
});

export default ads;
