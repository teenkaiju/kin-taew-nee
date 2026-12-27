/**
 * ชวนเพื่อน + โค้ดของแพลตฟอร์ม (ผู้ใช้ตัดสินใจ 15–16 ธ.ค. 2026)
 * - เพื่อนใส่รหัสชวนตอนสั่งออเดอร์แรก → ได้ส่วนลด (แพลตฟอร์มออก ร้านได้เต็มราคา: ยอดนี้โอนคืนร้าน ดู payback.ts)
 * - ออเดอร์แรกของเพื่อนสำเร็จ → ผู้ชวนได้โค้ดรางวัล ใช้ได้ทุกร้าน ครั้งเดียว
 * - แอดมินเปิดปิดและตั้งยอดเอง (เริ่มต้นปิด ยอด 0)
 */
import type { Env } from "../types.ts";
import { newId, now } from "./auth.ts";
import { notify } from "./notify.ts";
import { COUNTED_USE } from "./discounts.ts";
import { customerCodeShopError, customerCodeUse } from "./customer-codes.ts";
import { makeRefCode } from "../../shared/referral.ts";
import { normalizeCode } from "../../shared/discount.ts";
import { bkkMonthStart, INVITE_KEYS, inviteLive, parseInviteSettings, type InviteSettings } from "../../shared/invite.ts";

export async function getInviteSettings(env: Env): Promise<InviteSettings> {
  const keys = Object.values(INVITE_KEYS);
  const { results } = await env.DB.prepare(`SELECT key, value FROM platform_settings WHERE key IN (${keys.map(() => "?").join(",")})`)
    .bind(...keys)
    .all<{ key: string; value: string }>();
  return parseInviteSettings(Object.fromEntries(results.map((r) => [r.key, r.value])));
}

export async function saveInviteSettings(env: Env, patch: Partial<Record<keyof InviteSettings, number>>) {
  const stmts = Object.entries(patch).map(([k, v]) =>
    env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(
      INVITE_KEYS[k as keyof InviteSettings],
      String(v)
    )
  );
  if (stmts.length) await env.DB.batch(stmts);
}

/** ยอดที่แพลตฟอร์มออกเดือนนี้ (ส่วนลดจากโค้ดแพลตฟอร์มในออเดอร์ที่นับ) */
export async function platformSpendThisMonth(env: Env, t = now()) {
  const r = await env.DB.prepare(
    `SELECT COALESCE(SUM(o.platform_discount), 0) AS s FROM orders o WHERE o.platform_discount > 0 AND o.created_at >= ? AND ${COUNTED_USE}`
  )
    .bind(bkkMonthStart(t), t - 30 * 60)
    .first<{ s: number }>();
  return r?.s ?? 0;
}

/** รหัสชวนของลูกค้า (สร้างครั้งแรกที่ขอ) */
export async function inviteCodeOf(env: Env, user: { id: string; invite_code?: string | null; is_demo?: number }) {
  if (user.invite_code) return user.invite_code;
  if (user.is_demo) return null;
  for (let i = 0; i < 5; i++) {
    const code = makeRefCode(crypto.getRandomValues(new Uint8Array(6)));
    const r = await env.DB.prepare(
      "UPDATE users SET invite_code = ? WHERE id = ? AND invite_code IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE invite_code = ?) AND NOT EXISTS (SELECT 1 FROM platform_codes WHERE code = ?)"
    )
      .bind(code, user.id, code, code)
      .run()
      .catch(() => null);
    if (r?.meta.changes) return code;
    const cur = await env.DB.prepare("SELECT invite_code FROM users WHERE id = ?").bind(user.id).first<{ invite_code: string | null }>();
    if (cur?.invite_code) return cur.invite_code;
  }
  return null;
}

export type PlatformApplied = {
  amount: number;
  code: string;
  /** โค้ดรางวัล/แอดมิน (null = รหัสชวนเพื่อน) */
  codeId: string | null;
  /** ผู้ชวน (เฉพาะรหัสชวนเพื่อน) */
  invitedBy: string | null;
};

/**
 * ลองใช้เป็นโค้ดของแพลตฟอร์ม · null = ไม่ใช่โค้ดแพลตฟอร์ม (ให้คิดเป็นโค้ดร้านต่อ)
 * food = ค่าอาหารหลังหักโปร (ไม่รวมค่าส่ง)
 */
export async function applyPlatformCode(
  env: Env,
  raw: unknown,
  userId: string | null,
  food: number,
  t = now(),
  shopId: string | null = null
): Promise<PlatformApplied | { error: string } | null> {
  const code = normalizeCode(raw);
  if (!code) return null;
  const pc = await env.DB.prepare("SELECT * FROM platform_codes WHERE code = ?").bind(code).first<PlatformCode>();
  if (pc) {
    if (!userId) return { error: "เข้าสู่ระบบก่อนใช้โค้ดนี้" };
    if (pc.owner_user_id && pc.owner_user_id !== userId) return { error: "โค้ดนี้เป็นของบัญชีอื่น" };
    if (pc.expires_at != null && pc.expires_at < t) return { error: "โค้ดนี้หมดอายุแล้ว" };
    if (pc.owner_user_id == null && pc.kind === "admin") {
      // โค้ดแจกลูกค้าทุกคน: คนละครั้ง จนครบจำนวนที่ตั้ง
      if (!pc.active) return { error: "โค้ดนี้ปิดแล้ว" };
      if (await env.DB.prepare("SELECT 1 FROM users WHERE id = ? AND is_demo = 1").bind(userId).first()) return { error: "บัญชีทดลองใช้โค้ดนี้ไม่ได้" };
      const wrongShop = await customerCodeShopError(env, pc.id, shopId);
      if (wrongShop) return { error: wrongShop };
      const use = await customerCodeUse(env, pc.id, userId, t);
      if (use.mine) return { error: "ใช้โค้ดนี้ไปแล้ว" };
      if (use.used >= (pc.max_uses ?? 1)) return { error: "โค้ดนี้มีคนใช้ครบแล้ว" };
    } else if (await platformCodeTaken(env, pc.id, t)) return { error: "ใช้โค้ดนี้ไปแล้ว" };
    if (food < pc.min_order) return { error: `ใช้ได้เมื่อค่าอาหารครบ ${(pc.min_order / 100).toLocaleString("th-TH")}฿` };
    return { amount: Math.min(pc.amount, food), code: pc.code, codeId: pc.id, invitedBy: null };
  }
  const inviter = await env.DB.prepare("SELECT id FROM users WHERE invite_code = ? AND deleted_at IS NULL AND suspended_at IS NULL")
    .bind(code)
    .first<{ id: string }>();
  if (!inviter) return null;
  const s = await getInviteSettings(env);
  if (!inviteLive(s, await platformSpendThisMonth(env, t))) return { error: "ตอนนี้ยังไม่เปิดใช้รหัสชวนเพื่อน" };
  if (!userId) return { error: "เข้าสู่ระบบก่อนใช้รหัสชวนเพื่อน" };
  if (inviter.id === userId) return { error: "ใช้รหัสชวนของตัวเองไม่ได้" };
  const used = await env.DB.prepare(
    `SELECT
       (SELECT 1 FROM orders WHERE customer_id = ? AND paid_at IS NOT NULL LIMIT 1) AS ordered,
       (SELECT 1 FROM orders o WHERE o.customer_id = ? AND o.invited_by IS NOT NULL AND ${COUNTED_USE} LIMIT 1) AS invited,
       (SELECT COUNT(*) FROM orders o WHERE o.invited_by = ? AND o.created_at >= ? AND ${COUNTED_USE}) AS month_count`
  )
    .bind(userId, userId, t - 30 * 60, inviter.id, bkkMonthStart(t), t - 30 * 60)
    .first<{ ordered: number | null; invited: number | null; month_count: number }>();
  if (used?.ordered) return { error: "รหัสชวนเพื่อนใช้ได้กับออเดอร์แรกเท่านั้น" };
  if (used?.invited) return { error: "บัญชีนี้ใช้รหัสชวนเพื่อนไปแล้ว" };
  if (s.max_per_month > 0 && (used?.month_count ?? 0) >= s.max_per_month) return { error: "รหัสนี้ชวนครบจำนวนของเดือนนี้แล้ว" };
  if (food < s.min_order) return { error: `ใช้ได้เมื่อค่าอาหารครบ ${(s.min_order / 100).toLocaleString("th-TH")}฿` };
  return { amount: Math.min(s.friend_amount, food), code, codeId: null, invitedBy: inviter.id };
}

export type PlatformCode = {
  id: string;
  code: string;
  kind: "invite_reward" | "admin";
  owner_user_id: string | null;
  amount: number;
  min_order: number;
  expires_at: number | null;
  source_order_id: string | null;
  used_order_id: string | null;
  used_at: number | null;
  max_uses: number | null;
  active: number;
  created_at: number;
};

/** โค้ดนี้ถูกใช้ในออเดอร์ที่นับแล้วหรือยัง (ออเดอร์ที่ยกเลิก/ทิ้งไว้ไม่จ่าย = คืนสิทธิ์) */
async function platformCodeTaken(env: Env, codeId: string, t: number) {
  const r = await env.DB.prepare(`SELECT 1 FROM orders o WHERE o.platform_code_id = ? AND ${COUNTED_USE} LIMIT 1`)
    .bind(codeId, t - 30 * 60)
    .first();
  return !!r;
}

/** ออเดอร์สำเร็จ: ปิดโค้ดที่ใช้ + ออกรางวัลให้ผู้ชวน (ครั้งเดียวต่อออเดอร์ · ไม่ throw) */
export async function onPlatformOrderCompleted(
  env: Env,
  order: { id: string; code: string; customer_id: string; invited_by?: string | null; platform_code_id?: string | null },
  t = now()
) {
  try {
    if (order.platform_code_id)
      await env.DB.prepare("UPDATE platform_codes SET used_order_id = ?, used_at = ? WHERE id = ? AND used_order_id IS NULL AND owner_user_id IS NOT NULL")
        .bind(order.id, t, order.platform_code_id)
        .run();
    if (!order.invited_by) return null;
    const s = await getInviteSettings(env);
    if (!s.enabled || s.reward_amount <= 0) return null;
    for (let i = 0; i < 5; i++) {
      const code = makeRefCode(crypto.getRandomValues(new Uint8Array(6)));
      const r = await env.DB.prepare(
        `INSERT INTO platform_codes (id, code, kind, owner_user_id, amount, min_order, expires_at, source_order_id, created_at)
         SELECT ?, ?, 'invite_reward', ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM users WHERE invite_code = ?)
         ON CONFLICT DO NOTHING`
      )
        .bind(newId(), code, order.invited_by, s.reward_amount, s.min_order, t + s.reward_days * 86400, order.id, t, code)
        .run()
        .catch(() => null);
      if (r?.meta.changes) {
        const baht = (s.reward_amount / 100).toLocaleString("th-TH");
        await notify(env, order.invited_by, {
          kind: "invite_reward",
          title: [`ได้โค้ดลด ${baht}฿ จากการชวนเพื่อน`, `You got a ${baht}฿ code for inviting a friend`],
          body: [`เพื่อนสั่งออเดอร์แรกสำเร็จแล้ว ใช้ได้ทุกร้าน`, `Your friend finished their first order. Use it at any shop`],
          url: "/account/codes",
        });
        return code;
      }
      const dup = await env.DB.prepare("SELECT 1 FROM platform_codes WHERE source_order_id = ?").bind(order.id).first();
      if (dup) return null;
    }
  } catch (e) {
    console.error("invite reward failed", e);
  }
  return null;
}
