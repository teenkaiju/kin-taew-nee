/** โค้ดของร้านใหม่ (ใช้ฟรีกี่เดือน และ/หรือได้กี่ Token): ใส่ตอนสมัคร (ช่องเดียวกับรหัสชวน) แล้วมีผลตอนแอดมินอนุมัติ */
import type { Env } from "../types.ts";
import { newId, now } from "./auth.ts";

export type ShopCode = {
  code: string;
  months: number;
  tokens: number;
  title: string;
  max_shops: number;
  expires_at: number | null;
  active: number;
  used: number;
};

export const cleanShopCode = (raw: unknown): string | null => {
  const v = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return /^[A-Z0-9]{4,12}$/.test(v) ? v : null;
};

/** ร้านที่ไม่ผ่านการอนุมัติไม่กินสิทธิ์ */
const USED = "(SELECT COUNT(*) FROM shops s WHERE s.signup_code = k.code AND s.status != 'rejected')";

export async function listShopCodes(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT k.code, k.months, k.tokens, k.title, k.max_shops, k.expires_at, k.active, ${USED} AS used FROM shop_codes k ORDER BY k.active DESC, k.created_at DESC LIMIT 100`
  ).all<ShopCode>();
  return results;
}

/** null = ไม่ใช่โค้ดใช้ฟรี (อาจเป็นรหัสชวน) · error = เป็นโค้ดนี้แต่ใช้ไม่ได้แล้ว */
export async function findShopCode(
  env: Env,
  raw: unknown
): Promise<{ code: string; months: number; tokens: number; title: string } | { error: string } | null> {
  const code = cleanShopCode(raw);
  if (!code) return null;
  const k = await env.DB.prepare(`SELECT k.*, ${USED} AS used FROM shop_codes k WHERE k.code = ?`).bind(code).first<ShopCode>();
  if (!k) return null;
  if (!k.active || (k.expires_at != null && k.expires_at < now())) return { error: "โค้ดนี้หมดเขตแล้ว" };
  if (k.used >= k.max_shops) return { error: "โค้ดนี้มีร้านใช้ครบแล้ว" };
  return { code: k.code, months: k.months, tokens: k.tokens, title: k.title };
}

/** อนุมัติร้านครั้งแรก: เติม Token ของโค้ดให้ครั้งเดียว (อนุมัติซ้ำไม่ได้อีก) */
export async function giveCodeTokens(env: Env, shopId: string, code: string, tokens: number): Promise<boolean> {
  if (tokens <= 0) return false;
  const r = await env.DB.batch([
    env.DB.prepare(
      "UPDATE shops SET token_balance = token_balance + ?1 WHERE id = ?2 AND status = 'approved' AND NOT EXISTS (SELECT 1 FROM token_ledger WHERE shop_id = ?2 AND kind = 'signup_code')"
    ).bind(tokens, shopId),
    env.DB.prepare(
      "INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) SELECT ?, ?, ?, 'signup_code', ?, ?, ? WHERE changes() = 1"
    ).bind(newId(), shopId, tokens, `โค้ดเปิดร้าน ${code}`, code, now()),
  ]);
  return (r[0]?.meta.changes ?? 0) === 1;
}
