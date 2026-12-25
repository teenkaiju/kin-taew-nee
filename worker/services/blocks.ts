/**
 * ลูกค้าบล็อกร้าน (ข้อกำหนด App Store 1.2 · ตาราง shop_blocks)
 * - ร้านที่ถูกบล็อกส่งแชทหาลูกค้าคนนี้ไม่ได้ · ลูกค้าไม่เห็นข้อความของร้านนั้น (worker/routes/engage.ts)
 * - ร้านหายจากรายการร้าน ค้นหา วงล้อ และแบนเนอร์ของลูกค้าคนนี้เมื่อเข้าสู่ระบบอยู่ (hideBlockedShops)
 */
import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { now, sessionHash, sessionId } from "./auth.ts";

export async function blockedShopIds(env: Env, userId: string): Promise<string[]> {
  const { results } = await env.DB.prepare("SELECT shop_id FROM shop_blocks WHERE user_id = ? ORDER BY created_at DESC LIMIT 500")
    .bind(userId)
    .all<{ shop_id: string }>();
  return results.map((r) => r.shop_id);
}

export async function isShopBlocked(env: Env, userId: string, shopId: string): Promise<boolean> {
  return Boolean(await env.DB.prepare("SELECT 1 AS x FROM shop_blocks WHERE user_id = ? AND shop_id = ?").bind(userId, shopId).first());
}

/** ร้านบล็อกลูกค้าคนนี้ไหม: สั่งใหม่ไม่ได้ · ออเดอร์ที่จ่ายแล้วและแชทของออเดอร์นั้นทำต่อจนจบ */
export async function isCustomerBlocked(env: Env, shopId: string, userId: string): Promise<boolean> {
  return Boolean(await env.DB.prepare("SELECT 1 AS x FROM customer_blocks WHERE shop_id = ? AND user_id = ?").bind(shopId, userId).first());
}

/** API ที่เป็นรายการร้าน/เมนูของหลายร้าน (แคชร่วมกันทุกคนที่ edge): รายการไหน และช่องไหนคือ id ร้าน */
const LISTS: Record<string, [list: string, shopKey: string]> = {
  "/api/shops": ["shops", "id"],
  "/api/search": ["items", "shop_id"],
  "/api/spin/menu": ["items", "shop_id"],
  "/api/banners": ["banners", "shop_id"],
};

/** ร้านที่ผู้ใช้ของ session นี้บล็อกไว้ (อ่าน session เอง เพราะ middleware นี้อยู่ก่อน loadUser และ edgeCache) */
async function blockedForRequest(c: Context<AppEnv>): Promise<Set<string>> {
  const sid = sessionId(c);
  if (!sid) return new Set();
  const { results } = await c.env.DB.prepare(
    "SELECT b.shop_id FROM sessions s JOIN shop_blocks b ON b.user_id = s.user_id WHERE s.id IN (?, ?) AND s.expires_at > ? LIMIT 500"
  )
    .bind(await sessionHash(sid), sid, now())
    .all<{ shop_id: string }>();
  return new Set(results.map((r) => r.shop_id));
}

/**
 * ตัดร้านที่ผู้ใช้บล็อกออกจากรายการที่แคชร่วมกัน · วางก่อน edgeCache: แคชยังเก็บคำตอบเต็มไว้ให้ทุกคน
 * แล้วค่อยกรองเฉพาะคำตอบของคนที่มีร้านที่บล็อก (คำตอบที่กรองแล้วไม่ให้แคชต่อ)
 */
export const hideBlockedShops: MiddlewareHandler<AppEnv> = async (c, next) => {
  const spec = c.req.method === "GET" ? LISTS[new URL(c.req.url).pathname] : undefined;
  if (!spec || !sessionId(c)) return next();
  const pending = blockedForRequest(c).catch(() => new Set<string>());
  await next();
  const blocked = await pending;
  if (!blocked.size || c.res.status !== 200) return;
  const data = (await c.res
    .clone()
    .json()
    .catch(() => null)) as Record<string, unknown> | null;
  const list = data?.[spec[0]];
  if (!Array.isArray(list)) return;
  const keep = (l: unknown[], key: string) => l.filter((x) => !blocked.has(String((x as Record<string, unknown>)?.[key])));
  const kept = keep(list, spec[1]);
  // ค้นหา: รายการร้านที่ตรง ร้านใกล้เคียง และคำแนะนำชื่อร้าน มี shop_id เหมือนกัน
  const more = Object.fromEntries(
    ["results", "similar", "suggest"].filter((k) => Array.isArray(data?.[k])).map((k) => [k, keep(data![k] as unknown[], "shop_id")])
  );
  const headers = new Headers(c.res.headers);
  headers.set("Cache-Control", "private, no-store");
  headers.delete("Content-Length");
  // ล้างก่อน: ตัวตั้ง c.res ของ Hono คัดลอก header เดิม (Cache-Control แบบ public) ทับของใหม่
  c.res = undefined as unknown as Response;
  c.res = new Response(JSON.stringify({ ...data, ...more, [spec[0]]: kept }), { status: 200, headers });
};
