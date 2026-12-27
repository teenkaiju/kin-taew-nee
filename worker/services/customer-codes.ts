/**
 * โค้ดที่แอดมินแจกลูกค้า: ใช้ได้ทุกร้าน คนละครั้ง จำกัดจำนวนคน · แพลตฟอร์มออกส่วนลด โอนคืนร้านทุกวัน (payback.ts)
 * ตัวตรวจตอนสั่งอยู่ที่ applyPlatformCode (invite.ts)
 */
import type { Env } from "../types.ts";
import { newId, now } from "./auth.ts";
import { COUNTED_USE } from "./discounts.ts";
import { normalizeCode } from "../../shared/discount.ts";

export type CustomerCode = {
  id: string;
  code: string;
  amount: number;
  min_order: number;
  max_uses: number;
  expires_at: number | null;
  active: number;
  /** ออเดอร์ที่นับว่าใช้แล้ว */
  used: number;
  /** ส่วนลดที่แพลตฟอร์มออกไปแล้ว (สตางค์) */
  spent: number;
};

export async function listCustomerCodes(env: Env, t = now()): Promise<CustomerCode[]> {
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.code, p.amount, p.min_order, p.max_uses, p.expires_at, p.active, COUNT(o.id) AS used, COALESCE(SUM(o.platform_discount), 0) AS spent
     FROM platform_codes p LEFT JOIN orders o ON o.platform_code_id = p.id AND ${COUNTED_USE}
     WHERE p.kind = 'admin' AND p.owner_user_id IS NULL GROUP BY p.id ORDER BY p.active DESC, p.created_at DESC LIMIT 100`
  )
    .bind(t - 30 * 60)
    .all<CustomerCode>();
  return results;
}

const whole = (v: unknown) => (v === "" || v == null ? NaN : Math.trunc(Number(v)));

/** { code, baht 1–500, min_baht 0–5000, max_uses 1–10000, days 1–365 หรือไม่ใส่ = ไม่มีวันหมดเขต } */
export function cleanCustomerCode(b: Record<string, unknown>) {
  const code = normalizeCode(b.code);
  const baht = whole(b.baht);
  const min = b.min_baht === "" || b.min_baht == null ? 0 : whole(b.min_baht);
  const max_uses = whole(b.max_uses);
  const days = b.days === "" || b.days == null ? null : whole(b.days);
  if (!code || code.length < 4) return { error: "โค้ดใช้ A–Z และตัวเลข 4–16 ตัว" } as const;
  if (!(baht >= 1 && baht <= 500)) return { error: "ลดได้ 1–500 บาท" } as const;
  if (!(min >= 0 && min <= 5000)) return { error: "ยอดสั่งขั้นต่ำใส่ได้ 0–5,000 บาท" } as const;
  if (!(max_uses >= 1 && max_uses <= 10000)) return { error: "ใส่จำนวนคนที่ใช้ได้ 1–10,000 คน" } as const;
  if (days !== null && !(days >= 1 && days <= 365)) return { error: "หมดเขตได้ภายใน 1–365 วัน" } as const;
  return { code, amount: baht * 100, min_order: min * 100, max_uses, days } as const;
}

export async function createCustomerCode(env: Env, v: Exclude<ReturnType<typeof cleanCustomerCode>, { error: string }>, t = now()) {
  // ร้านมีสิทธิ์ก่อน (ตรวจโค้ดร้านก่อนโค้ดแอป) จึงห้ามซ้ำกับโค้ดร้านและรหัสชวน
  const dup = await env.DB.prepare(
    `SELECT CASE WHEN EXISTS (SELECT 1 FROM platform_codes WHERE code = ?1) THEN 'code'
       WHEN EXISTS (SELECT 1 FROM users WHERE invite_code = ?1) THEN 'invite'
       WHEN EXISTS (SELECT 1 FROM discount_codes WHERE code = ?1) THEN 'shop' END AS k`
  )
    .bind(v.code)
    .first<{ k: string | null }>();
  if (dup?.k === "shop") return { error: "มีร้านใช้ชื่อโค้ดนี้อยู่ ใช้ชื่ออื่น" };
  if (dup?.k) return { error: "มีโค้ดนี้แล้ว" };
  const r = await env.DB.prepare(
    "INSERT OR IGNORE INTO platform_codes (id, code, kind, owner_user_id, amount, min_order, expires_at, max_uses, created_at) VALUES (?, ?, 'admin', NULL, ?, ?, ?, ?, ?)"
  )
    .bind(newId(), v.code, v.amount, v.min_order, v.days === null ? null : t + v.days * 86400, v.max_uses, t)
    .run();
  return r.meta.changes ? null : { error: "มีโค้ดนี้แล้ว" };
}

/** จำนวนครั้งที่ใช้โค้ด (ทั้งหมด และของบัญชีนี้) */
export async function customerCodeUse(env: Env, codeId: string, userId: string, t: number) {
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS used, COALESCE(SUM(o.customer_id = ?), 0) AS mine FROM orders o WHERE o.platform_code_id = ? AND ${COUNTED_USE}`
  )
    .bind(userId, codeId, t - 30 * 60)
    .first<{ used: number; mine: number }>();
  return r ?? { used: 0, mine: 0 };
}

/**
 * สั่งพร้อมกันหลายคนในวินาทีเดียวกัน: ตรวจซ้ำหลังบันทึกออเดอร์ · ออเดอร์ที่มาทีหลังเกินสิทธิ์ = true (ให้ลบออเดอร์นั้น)
 * แพลตฟอร์มจึงไม่จ่ายเกินจำนวนที่ตั้ง
 */
export async function customerCodeOver(env: Env, codeId: string, orderId: string, t = now()) {
  const r = await env.DB.prepare(
    `SELECT p.max_uses, COUNT(o.id) AS n, COALESCE(SUM(o.customer_id = me.customer_id), 0) AS mine
     FROM platform_codes p JOIN orders me ON me.id = ?1
     LEFT JOIN orders o ON o.platform_code_id = p.id AND o.rowid <= me.rowid AND ${COUNTED_USE.replace("?", "?3")}
     WHERE p.id = ?2 AND p.kind = 'admin' AND p.owner_user_id IS NULL`
  )
    .bind(orderId, codeId, t - 30 * 60)
    .first<{ max_uses: number | null; n: number; mine: number }>();
  return !!r && r.max_uses != null && (r.n > r.max_uses || r.mine > 1);
}
