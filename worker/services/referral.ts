/**
 * ชวนร้านเพื่อนมาเปิด: ร้านที่อนุมัติแล้วมีรหัสชวน · ร้านใหม่ใส่รหัสตอนสมัคร
 * ร้านใหม่ได้รับอนุมัติและมีออเดอร์สำเร็จครบ referral_orders → ร้านผู้ชวนได้ referral_tokens (ครั้งเดียวต่อร้านใหม่)
 */
import type { Env } from "../types.ts";
import { now } from "./auth.ts";
import { creditStatements, getSettings } from "./tokens.ts";
import { notify } from "./notify.ts";
import { makeRefCode, normalizeRefCode } from "../../shared/referral.ts";

/** รหัสชวนของร้าน (สร้างครั้งแรกที่ขอ) · ร้านที่ยังไม่อนุมัติหรือร้านทดลองไม่มีรหัส */
export async function refCodeOf(env: Env, shop: { id: string; status: string; demo_only?: number; ref_code?: string | null }) {
  if (shop.ref_code) return shop.ref_code;
  if (shop.status !== "approved" || shop.demo_only) return null;
  for (let i = 0; i < 5; i++) {
    const code = makeRefCode(crypto.getRandomValues(new Uint8Array(6)));
    const r = await env.DB.prepare("UPDATE shops SET ref_code = ? WHERE id = ? AND ref_code IS NULL AND NOT EXISTS (SELECT 1 FROM shops WHERE ref_code = ?)")
      .bind(code, shop.id, code)
      .run()
      .catch(() => null);
    if (r?.meta.changes) return code;
    const cur = await env.DB.prepare("SELECT ref_code FROM shops WHERE id = ?").bind(shop.id).first<{ ref_code: string | null }>();
    if (cur?.ref_code) return cur.ref_code;
  }
  return null;
}

/** หาร้านเจ้าของรหัส (ต้องอนุมัติแล้ว ไม่ใช่ร้านทดลอง และไม่ใช่ร้านของผู้สมัครเอง) */
export async function findReferrer(env: Env, raw: unknown, userId: string): Promise<{ id: string } | { error: string } | null> {
  if (raw == null || raw === "") return null;
  const code = normalizeRefCode(raw);
  if (!code) return { error: "ไม่พบโค้ดนี้ ลองตรวจอีกครั้ง หรือเว้นว่างไว้" };
  const s = await env.DB.prepare("SELECT id, owner_id FROM shops WHERE ref_code = ? AND status = 'approved' AND demo_only = 0")
    .bind(code)
    .first<{ id: string; owner_id: string }>();
  if (!s || s.owner_id === userId) return { error: "ไม่พบโค้ดนี้ ลองตรวจอีกครั้ง หรือเว้นว่างไว้" };
  return { id: s.id };
}

/** ร้านที่ชวนมาแล้ว (ให้ร้านผู้ชวนดูความคืบหน้า) */
export async function invitedShops(env: Env, shopId: string) {
  const { results } = await env.DB.prepare(
    `SELECT s.name, s.status, s.referral_paid_at,
       (SELECT COUNT(*) FROM orders o WHERE o.shop_id = s.id AND o.status = 'completed') AS completed
     FROM shops s WHERE s.referred_by = ? AND s.status IN ('pending', 'approved') ORDER BY s.created_at DESC LIMIT 50`
  )
    .bind(shopId)
    .all<{ name: string; status: string; referral_paid_at: number | null; completed: number }>();
  return results;
}

/** cron: จ่าย Token ให้ร้านผู้ชวนเมื่อร้านใหม่ครบเงื่อนไข · จองแถวก่อนจ่าย กันจ่ายซ้ำ */
export async function runReferrals(env: Env, t = now()) {
  const settings = await getSettings(env);
  if (settings.referral_tokens <= 0) return { paid: 0 };
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.name, s.referred_by, r.owner_id AS referrer_owner FROM shops s JOIN shops r ON r.id = s.referred_by
     WHERE s.referral_paid_at IS NULL AND s.status = 'approved' AND s.demo_only = 0 AND r.status = 'approved' AND r.demo_only = 0
       AND (SELECT COUNT(*) FROM orders o WHERE o.shop_id = s.id AND o.status = 'completed') >= ?
     LIMIT 10`
  )
    .bind(settings.referral_orders)
    .all<{ id: string; name: string; referred_by: string; referrer_owner: string }>();
  let paid = 0;
  for (const s of results) {
    const claim = await env.DB.prepare("UPDATE shops SET referral_paid_at = ? WHERE id = ? AND referral_paid_at IS NULL").bind(t, s.id).run();
    if (!claim.meta.changes) continue;
    await env.DB.batch(creditStatements(env, s.referred_by, settings.referral_tokens, "referral", `ชวนร้าน ${s.name} มาเปิด`, s.id));
    paid++;
    await notify(env, s.referrer_owner, {
      kind: "referral",
      title: [`ได้ ${settings.referral_tokens} Token จากการชวนร้าน`, `You got ${settings.referral_tokens} tokens for inviting a shop`],
      body: [`${s.name} ขายครบ ${settings.referral_orders} ออเดอร์แล้ว`, `${s.name} completed ${settings.referral_orders} orders`],
      url: "/shop/tokens",
    });
  }
  return { paid };
}
