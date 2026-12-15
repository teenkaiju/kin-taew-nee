/** สาธารณะ: แบนเนอร์หน้าแรก + บันทึกคลิกโฆษณา — mount ที่ / */
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { activeBanners, recordAdClick, recordBannerEvents } from "../services/ads.ts";
import { imageUrl } from "../services/shops.ts";
import { sha256Hex } from "../lib/slip-qr.ts";
import { NEW_SHOP_DAYS } from "../../shared/banner-rotation.ts";

const ads = new Hono<AppEnv>();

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
      weight: b.price,
      new_shop: (b.shop_approved_at ?? 0) > t - NEW_SHOP_S,
    })),
  });
});

/** ยอดแสดง/ยอดกดแบนเนอร์ (ไม่คิดเงิน) · body: { views?: string[], tap?: string } */
ads.post("/ads/banner-events", async (c) => {
  const b = await c.req.json<{ views?: unknown; tap?: unknown }>().catch(() => ({}) as { views?: unknown; tap?: unknown });
  const isId = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 64;
  const views = Array.isArray(b.views) ? [...new Set(b.views.filter(isId))].slice(0, 10) : [];
  const tap = isId(b.tap) ? b.tap : null;
  if (!views.length && !tap) return c.json({ error: "ไม่มีข้อมูล" }, 400);
  await recordBannerEvents(c.env, views, tap);
  return c.body(null, 204);
});

ads.post("/ads/click", async (c) => {
  const b = await c.req.json<{ shopId?: string }>().catch(() => ({}) as { shopId?: string });
  if (!b.shopId) return c.json({ error: "shopId" }, 400);
  // ผู้ชม = บัญชีผู้ใช้ หรือ IP (แฮช) ถ้ายังไม่ล็อกอิน — 1 ผู้ชมคิดเงินได้ 1 ครั้งต่อร้านต่อวัน
  const user = c.var.user;
  const ip = c.req.header("CF-Connecting-IP") ?? "unknown";
  const viewer = user ? `u:${user.id}` : `ip:${(await sha256Hex(new TextEncoder().encode(ip).buffer as ArrayBuffer)).slice(0, 32)}`;
  await recordAdClick(c.env, b.shopId, viewer, user?.id ?? null);
  return c.json({ ok: true });
});

export default ads;
