import type { Context } from "hono";
import type { AppEnv, Env, Shop, StaffCtx, StaffRole } from "../types.ts";

/**
 * ร้านของผู้ขอ (เจ้าของหรือพนักงาน) ที่โหลดมาพร้อม session ในการถามฐานข้อมูลรอบเดียว
 * เดิมทุกคำขอ /api/shop/* ถามต่อคิวกัน 3 รอบ (session → บทบาท → แถวร้าน) ก่อนเริ่มงานจริง
 * ลำดับการเลือกร้านเหมือน staffContext: ร้านของตัวเองก่อน แล้วค่อยร้านที่เป็นพนักงาน
 */
export type PreShop = { userId: string; staff: StaffCtx; row: Shop | null };

export const isShopApi = (path: string) => path === "/api/shop" || path.startsWith("/api/shop/");

/** ใช้ตัวระบุ session ชุดเดียวกับ loadUser · ผลใช้ได้ต่อเมื่อ loadUser ยอมรับผู้ใช้คนเดียวกันแล้วเท่านั้น */
export function preShopStmt(env: Env, hash: string, sid: string, t: number) {
  return env.DB.prepare(
    `WITH me AS (SELECT user_id AS id FROM sessions WHERE id IN (?1, ?2) AND expires_at > ?3 LIMIT 1),
     pick AS (
       SELECT id AS shop_id, 'owner' AS role, 0 AS prio, created_at FROM shops WHERE owner_id = (SELECT id FROM me)
       UNION ALL
       SELECT shop_id, role, 1 AS prio, created_at FROM shop_staff WHERE user_id = (SELECT id FROM me) AND removed_at IS NULL
       ORDER BY prio, created_at LIMIT 1)
     SELECT s.*, pick.role AS _role, (SELECT id FROM me) AS _user FROM pick JOIN shops s ON s.id = pick.shop_id`
  ).bind(hash, sid, t);
}

export function readPreShop(raw: unknown): PreShop | null {
  if (!raw) return null;
  const { _role, _user, ...row } = raw as Shop & { _role: StaffRole; _user: string };
  return { userId: _user, staff: { shopId: row.id, role: _role }, row: row as Shop };
}

/** แถวร้านที่โหลดมาแล้ว ใช้ได้ครั้งเดียวต่อคำขอ: เรียกซ้ำหลังแก้ข้อมูลต้องอ่านจากฐานข้อมูลใหม่ */
export function takeShopRow(c: Context<AppEnv>, role: "owner" | "staff"): Shop | null {
  const pre = c.var.preShop;
  if (!pre?.row || pre.userId !== c.var.user?.id || (pre.staff.role === "owner") !== (role === "owner")) return null;
  const row = pre.row;
  pre.row = null;
  return row;
}
