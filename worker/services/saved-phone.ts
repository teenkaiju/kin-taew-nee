import type { Env } from "../types.ts";
import { seal, unseal } from "../lib/vault.ts";

/** เบอร์ที่ลูกค้าติ๊ก "จำเบอร์นี้ไว้ใช้ครั้งหน้า" (เจ้าของสั่ง 2 ม.ค. 2570) · เก็บใน users.phone แบบเข้ารหัสก่อนจัดเก็บ
 * ลบได้จากหน้าบัญชี และล้างพร้อมการลบบัญชี (account-delete.ts) */

/** เบอร์มือถือไทย 10 หลัก · ไม่ใช่ = null */
export function mobileOf(v: unknown): string | null {
  const d = String(v ?? "")
    .replace(/\D/g, "")
    .replace(/^66(?=\d{9}$)/, "0");
  return /^0[689]\d{8}$/.test(d) ? d : null;
}

export async function savedPhone(env: Env, userId: string): Promise<string | null> {
  const r = await env.DB.prepare("SELECT phone FROM users WHERE id = ?").bind(userId).first<{ phone: string | null }>();
  // เปิดไม่ได้ (กุญแจเปลี่ยน) = เหมือนไม่เคยจำ ลูกค้าพิมพ์ใหม่ได้
  return r?.phone ? mobileOf(await unseal(env, r.phone).catch(() => null)) : null;
}

export async function savePhone(env: Env, userId: string, phone: string | null) {
  await env.DB.prepare("UPDATE users SET phone = ? WHERE id = ?")
    .bind(phone ? await seal(env, phone) : null, userId)
    .run();
}
