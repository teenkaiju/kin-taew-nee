import type { Env, Order, Shop } from "../types.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { SCHEDULED_QUEUE_LEAD, waitMinutes } from "../../shared/queue.ts";

/** เพิ่มตัวนับคิวของร้านวันนี้ 1 ค่า — ใช้คู่กับ QUEUE_LAST ใน D1 batch เดียวกัน (atomic) */
export function bumpQueue(env: Env, shopId: string, t: number) {
  return env.DB.prepare("INSERT INTO queue_counters (shop_id, day, last) VALUES (?, ?, 1) ON CONFLICT(shop_id, day) DO UPDATE SET last = last + 1").bind(
    shopId,
    bkkDay(t)
  );
}

/** subquery เลขคิวล่าสุดที่เพิ่งออก (bind: shop_id, day) */
export const QUEUE_LAST = "(SELECT last FROM queue_counters WHERE shop_id = ? AND day = ?)";

/** คิวออนไลน์ที่ยังรอ: รอตรวจสลิป/กำลังทำ · ออเดอร์นัดรับนับเมื่อใกล้ถึงเวลานัด */
const ACTIVE_ORDERS = "status IN ('slip_review','preparing') AND (pickup_at IS NULL OR pickup_at <= ?)";

/** จำนวนคิวที่รออยู่ของแต่ละร้าน (ออนไลน์ + หน้าร้าน) */
export async function queueCounts(env: Env, t: number): Promise<Map<string, number>> {
  const { results } = await env.DB.prepare(
    `SELECT shop_id, COUNT(*) AS n FROM (
       SELECT shop_id FROM orders WHERE ${ACTIVE_ORDERS}
       UNION ALL
       SELECT shop_id FROM walkin_tickets WHERE status = 'waiting'
     ) GROUP BY shop_id`
  )
    .bind(t + SCHEDULED_QUEUE_LEAD)
    .all<{ shop_id: string; n: number }>();
  return new Map(results.map((r) => [r.shop_id, r.n]));
}

/** จำนวนคิวที่รออยู่ของร้านเดียว */
export async function shopQueueCount(env: Env, shopId: string, t: number): Promise<number> {
  const r = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM orders WHERE shop_id = ?1 AND ${ACTIVE_ORDERS.replace("?", "?2")})
          + (SELECT COUNT(*) FROM walkin_tickets WHERE shop_id = ?1 AND status = 'waiting') AS n`
  )
    .bind(shopId, t + SCHEDULED_QUEUE_LEAD)
    .first<{ n: number }>();
  return r?.n ?? 0;
}

/** ข้อมูลคิวให้ลูกค้าเจ้าของออเดอร์: เลขคิว, คิวก่อนหน้า, เวลารอโดยประมาณ, คิวที่ร้านเรียกล่าสุด */
export async function orderQueue(env: Env, o: Order, shop: Shop, t: number) {
  if (o.queue_no == null || !["slip_review", "preparing", "ready", "served"].includes(o.status)) return null;
  const r = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM orders WHERE shop_id = ?1 AND queue_no < ?2 AND created_at > ?3 AND ${ACTIVE_ORDERS.replace("?", "?4")})
     + (SELECT COUNT(*) FROM walkin_tickets WHERE shop_id = ?1 AND queue_no < ?2 AND created_at > ?3 AND status = 'waiting') AS ahead,
       (SELECT MAX(q) FROM (
          SELECT queue_no AS q FROM orders WHERE shop_id = ?1 AND status IN ('ready','served') AND created_at > ?3
          UNION ALL
          SELECT queue_no AS q FROM walkin_tickets WHERE shop_id = ?1 AND status = 'ready' AND created_at > ?3
       )) AS calling`
  )
    .bind(shop.id, o.queue_no, t - 18 * 3600, t + SCHEDULED_QUEUE_LEAD)
    .first<{ ahead: number; calling: number | null }>();
  const ahead = r?.ahead ?? 0;
  const waiting = ["slip_review", "preparing"].includes(o.status);
  return {
    no: o.queue_no,
    ahead: waiting ? ahead : 0,
    wait_min: waiting ? waitMinutes(ahead, shop.prep_minutes, shop.queue_minutes ?? 3) : 0,
    calling: r?.calling ?? null,
  };
}
