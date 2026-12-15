import type { Env } from "../types.ts";
import { checkDiscount, describeDiscount, discountReasonText, normalizeCode, type DiscountRule, type DiscountWindow } from "../../shared/discount.ts";

export type DiscountCode = DiscountRule &
  DiscountWindow & {
    id: string;
    shop_id: string;
    code: string;
    show_public: number;
    admin_suspended_at: number | null;
    admin_suspend_reason: string | null;
    created_at: number;
    updated_at: number;
  };

/**
 * ออเดอร์ที่นับว่า "ใช้โค้ดแล้ว": ไม่ถูกยกเลิก/ปฏิเสธ และไม่ใช่ออเดอร์ที่ทิ้งไว้ไม่จ่ายเกิน 30 นาที
 * (เงื่อนไขเดียวกับที่นับช่องนัดรับ — ลูกค้ากดสั่งแล้วไม่จ่าย สิทธิ์กลับมาเอง)
 */
export const COUNTED_USE = `o.status NOT IN ('cancelled','rejected')
  AND NOT (o.status IN ('pending_payment','awaiting_slip') AND o.created_at < ?)`;

/** จำนวนครั้งที่ใช้โค้ด (ทั้งหมด และของลูกค้าคนนี้) */
export async function codeUsage(env: Env, codeId: string, userId: string | null, t: number) {
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS used, SUM(CASE WHEN o.customer_id = ? THEN 1 ELSE 0 END) AS mine
     FROM orders o WHERE o.discount_code_id = ? AND ${COUNTED_USE}`
  )
    .bind(userId ?? "", codeId, t - 30 * 60)
    .first<{ used: number; mine: number | null }>();
  return { used: r?.used ?? 0, mine: r?.mine ?? 0 };
}

/** ลูกค้ายังไม่เคยมีออเดอร์ที่ร้านยืนยันรับเงินแล้วกับร้านนี้ */
export async function isNewCustomer(env: Env, shopId: string, userId: string | null) {
  if (!userId) return true;
  const r = await env.DB.prepare("SELECT 1 FROM orders WHERE shop_id = ? AND customer_id = ? AND paid_at IS NOT NULL LIMIT 1").bind(shopId, userId).first();
  return !r;
}

/** คิดส่วนลดจากโค้ดที่ลูกค้าพิมพ์ · คืน error เป็นภาษาไทยถ้าใช้ไม่ได้ */
export async function applyCode(
  env: Env,
  shopId: string,
  raw: unknown,
  userId: string | null,
  subtotal: number,
  t: number
): Promise<{ code: DiscountCode; amount: number } | { error: string; notFound?: true }> {
  const norm = normalizeCode(raw);
  if (!norm) return { error: "ไม่พบโค้ดนี้ในร้านนี้", notFound: true };
  const code = await env.DB.prepare("SELECT * FROM discount_codes WHERE shop_id = ? AND code = ?").bind(shopId, norm).first<DiscountCode>();
  if (!code) return { error: "ไม่พบโค้ดนี้ในร้านนี้", notFound: true };
  if (code.admin_suspended_at) return { error: "โค้ดนี้ปิดใช้งานแล้ว" };
  const usage = await codeUsage(env, code.id, userId, t);
  const newbie = code.audience === "new" ? await isNewCustomer(env, shopId, userId) : true;
  const r = checkDiscount(code, t, subtotal, usage.used, usage.mine, newbie);
  if (!r.ok) return { error: discountReasonText(r) };
  return { code, amount: r.amount };
}

/** โค้ดที่ร้านเลือกให้แสดงในหน้าโปร (ยังใช้ได้อยู่) */
export async function publicCodes(env: Env, shopId: string, t: number) {
  const { results } = await env.DB.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM orders o WHERE o.discount_code_id = c.id AND ${COUNTED_USE}) AS used
     FROM discount_codes c WHERE c.shop_id = ? AND c.active = 1 AND c.admin_suspended_at IS NULL AND c.show_public = 1
       AND c.starts_at <= ? AND (c.ends_at IS NULL OR c.ends_at >= ?) ORDER BY c.created_at DESC LIMIT 20`
  )
    .bind(t - 30 * 60, shopId, t, t)
    .all<DiscountCode & { used: number }>();
  return results
    .filter((c) => c.total_limit == null || c.used < c.total_limit)
    .map((c) => ({
      code: c.code,
      description: describeDiscount(c),
      audience: c.audience,
      ends_at: c.ends_at,
      left: c.total_limit == null ? null : c.total_limit - c.used,
    }));
}
