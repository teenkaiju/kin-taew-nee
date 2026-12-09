/** สาธารณะ: แบนเนอร์หน้าแรก + บันทึกคลิกโฆษณา — mount ที่ / */
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { activeBanners, recordAdClick } from "../services/ads.ts";
import { imageUrl } from "../services/shops.ts";
import { sha256Hex } from "../lib/slip-qr.ts";

const ads = new Hono<AppEnv>();

ads.get("/banners", async (c) => {
  const list = await activeBanners(c.env);
  return c.json({ banners: list.map((b) => ({ id: b.id, shop_id: b.shop_id, shop_name: b.shop_name, image_url: imageUrl(b.image_key) })) });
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
