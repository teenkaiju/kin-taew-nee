/** โค้ดใช้ฟรีของร้านใหม่: ใส่ตอนสมัคร (ช่องเดียวกับรหัสชวน) แล้วมีผลตอนแอดมินอนุมัติ */
import type { Env } from "../types.ts";
import { now } from "./auth.ts";

export type ShopCode = { code: string; months: number; max_shops: number; expires_at: number | null; active: number; used: number };

export const cleanShopCode = (raw: unknown): string | null => {
  const v = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return /^[A-Z0-9]{4,12}$/.test(v) ? v : null;
};

/** ร้านที่ไม่ผ่านการอนุมัติไม่กินสิทธิ์ */
const USED = "(SELECT COUNT(*) FROM shops s WHERE s.signup_code = k.code AND s.status != 'rejected')";

export async function listShopCodes(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT k.code, k.months, k.max_shops, k.expires_at, k.active, ${USED} AS used FROM shop_codes k ORDER BY k.active DESC, k.created_at DESC LIMIT 100`
  ).all<ShopCode>();
  return results;
}

/** null = ไม่ใช่โค้ดใช้ฟรี (อาจเป็นรหัสชวน) · error = เป็นโค้ดนี้แต่ใช้ไม่ได้แล้ว */
export async function findShopCode(env: Env, raw: unknown): Promise<{ code: string; months: number } | { error: string } | null> {
  const code = cleanShopCode(raw);
  if (!code) return null;
  const k = await env.DB.prepare(`SELECT k.*, ${USED} AS used FROM shop_codes k WHERE k.code = ?`).bind(code).first<ShopCode>();
  if (!k) return null;
  if (!k.active || (k.expires_at != null && k.expires_at < now())) return { error: "โค้ดนี้หมดเขตแล้ว" };
  if (k.used >= k.max_shops) return { error: "โค้ดนี้มีร้านใช้ครบแล้ว" };
  return { code: k.code, months: k.months };
}
