/**
 * โอนคืนร้าน (ผู้ใช้ตัดสินใจ 16 ธ.ค. 2026): ส่วนลดจากโค้ดของแพลตฟอร์ม (รหัสชวนเพื่อน/โค้ดรางวัล/โค้ดแอดมิน) แพลตฟอร์มออก
 * → ทุกวัน 11:00 แอดมินโอนคืนร้านตามยอดของออเดอร์เมื่อวาน (ตัดรอบเที่ยงคืนเวลาไทย) แล้วบันทึกเลขอ้างอิงสลิปทีละร้าน
 * นับเฉพาะออเดอร์ที่ร้านยืนยันรับเงินแล้ว (paid_at) และไม่ถูกยกเลิก/ปฏิเสธ · โค้ดของร้านเองร้านออกเอง ไม่โอนคืน
 */
import type { Env } from "../types.ts";
import { newId, now } from "./auth.ts";
import { bkkMidnight } from "../../shared/invite.ts";
import { notify } from "./notify.ts";
import { notifyAdmins } from "./admin-alerts.ts";

export const DUE_SQL = `o.platform_discount > 0 AND o.payback_id IS NULL AND o.paid_at IS NOT NULL AND o.status NOT IN ('cancelled','rejected')`;

export type DueOrder = {
  id: string;
  code: string;
  shop_id: string;
  platform_discount: number;
  discount_code: string | null;
  is_invite: number;
  created_at: number;
};

/** ออเดอร์ที่ค้างโอนคืน (ก่อน cutoff) · shopId = เฉพาะร้านนั้น */
export async function dueOrders(env: Env, cutoff: number, shopId?: string) {
  const { results } = await env.DB.prepare(
    `SELECT o.id, o.code, o.shop_id, o.platform_discount, o.discount_code, (o.invited_by IS NOT NULL) AS is_invite, o.created_at
     FROM orders o WHERE ${DUE_SQL} AND o.created_at < ?${shopId ? " AND o.shop_id = ?" : ""} ORDER BY o.created_at LIMIT 500`
  )
    .bind(...(shopId ? [cutoff, shopId] : [cutoff]))
    .all<DueOrder>();
  return results;
}

/** รอบตัดของวันนี้ = เที่ยงคืนเวลาไทย (ออเดอร์ของเมื่อวานและก่อนหน้า) */
export const todayCutoff = (t = now()) => bkkMidnight(t);

/** แอดมินบันทึกการโอนคืนร้านหนึ่งร้าน: ผูกออเดอร์ที่ค้างทั้งหมดก่อน cutoff เข้ากับรอบนี้ */
export async function recordPayback(env: Env, shopId: string, slipRef: string, adminId: string, t = now()) {
  const cutoff = todayCutoff(t);
  const id = newId();
  const upd = await env.DB.prepare(`UPDATE orders AS o SET payback_id = ? WHERE o.shop_id = ? AND ${DUE_SQL} AND o.created_at < ?`)
    .bind(id, shopId, cutoff)
    .run();
  if (!upd.meta.changes) return { error: "ร้านนี้ไม่มียอดค้างโอนคืน" } as const;
  const sum = await env.DB.prepare("SELECT COALESCE(SUM(platform_discount), 0) AS amount, COUNT(*) AS n FROM orders WHERE payback_id = ?")
    .bind(id)
    .first<{ amount: number; n: number }>();
  await env.DB.prepare("INSERT INTO paybacks (id, shop_id, amount, order_count, cutoff_at, slip_ref, paid_by, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, shopId, sum!.amount, sum!.n, cutoff, slipRef, adminId, t)
    .run();
  const owner = await env.DB.prepare("SELECT owner_id FROM shops WHERE id = ?").bind(shopId).first<{ owner_id: string }>();
  if (owner) {
    const baht = (sum!.amount / 100).toLocaleString("th-TH");
    await notify(env, owner.owner_id, {
      kind: "payback",
      title: [`โอนคืนส่วนลด ${baht}฿ แล้ว`, `Discount payback ${baht}฿ sent`],
      body: [`ส่วนลดจากโค้ดของแอป ${sum!.n} ออเดอร์ · อ้างอิง ${slipRef}`, `${sum!.n} orders with app codes · ref ${slipRef}`],
      url: "/shop/payback",
    });
  }
  return { id, amount: sum!.amount, order_count: sum!.n, cutoff_at: cutoff } as const;
}

/** หน้าโอนคืนของร้าน: ยอดค้าง (รวมของวันนี้ที่ยังไม่ถึงรอบ) + ประวัติ */
export async function shopPaybackView(env: Env, shopId: string, t = now()) {
  const pending = await dueOrders(env, t + 1, shopId);
  const cutoff = todayCutoff(t);
  const { results: history } = await env.DB.prepare(
    "SELECT id, amount, order_count, cutoff_at, slip_ref, paid_at FROM paybacks WHERE shop_id = ? ORDER BY paid_at DESC LIMIT 30"
  )
    .bind(shopId)
    .all<{ id: string; amount: number; order_count: number; cutoff_at: number; slip_ref: string; paid_at: number }>();
  return {
    // รอบถัดไป 11:00 โอนยอดของออเดอร์ก่อนเที่ยงคืน
    next_round_at: cutoff + 11 * 3600 > t ? cutoff + 11 * 3600 : cutoff + 35 * 3600,
    due_amount: pending.filter((o) => o.created_at < cutoff).reduce((s, o) => s + o.platform_discount, 0),
    today_amount: pending.filter((o) => o.created_at >= cutoff).reduce((s, o) => s + o.platform_discount, 0),
    orders: pending.map((o) => ({ ...o, is_invite: Boolean(o.is_invite), in_next_round: o.created_at < cutoff })),
    history,
  };
}

/** cron 5 นาที: ช่วง 11:00–11:04 เวลาไทย แจ้งแอดมินว่ามียอดโอนคืนรอบนี้ (ไม่มียอด = ไม่แจ้ง) */
export async function notifyPaybackRound(env: Env, t = now()) {
  const sinceMidnight = t - bkkMidnight(t);
  if (sinceMidnight < 11 * 3600 || sinceMidnight >= 11 * 3600 + 300) return null;
  const due = await dueOrders(env, bkkMidnight(t));
  if (!due.length) return { shops: 0 };
  const shops = new Set(due.map((o) => o.shop_id)).size;
  const baht = (due.reduce((s, o) => s + o.platform_discount, 0) / 100).toLocaleString("th-TH");
  await notifyAdmins(env, "payback", {
    title: [`ยอดโอนคืนร้านวันนี้ ${baht}฿`, `Shop payback today ${baht}฿`],
    body: [`${shops} ร้าน · ส่วนลดจากโค้ดของแอป ออเดอร์ก่อนเที่ยงคืน`, `${shops} shops · app code discounts`],
    url: "/admin/payback",
  });
  return { shops };
}
