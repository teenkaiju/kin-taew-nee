import type { Env, Order, Shop } from "../types.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { SCHEDULED_QUEUE_LEAD, effectiveQueueMinutes, medianGapMinutes, queueLabel, waitMinutes } from "../../shared/queue.ts";
import { notify } from "./notify.ts";
import { notifyShopTeam } from "./staff.ts";
import { withBusy } from "../../shared/busy.ts";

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
  // รอร้านตรวจสลิป: ยังไม่รู้ว่าจะเริ่มทำเมื่อไหร่ → บอกว่ารอตรวจสลิปมานานเท่าไหร่ แทนเวลารอที่อาจไม่จริง
  const slipWait = o.status === "slip_review" && o.slip_uploaded_at ? Math.max(0, Math.floor((t - o.slip_uploaded_at) / 60)) : null;
  return {
    no: o.queue_no,
    ahead: waiting ? ahead : 0,
    wait_min: waiting ? waitMinutes(ahead, withBusy(shop, t).prep_minutes, effectiveQueueMinutes(shop)) : 0,
    calling: r?.calling ?? null,
    slip_wait_min: slipWait,
  };
}

/** แจ้งลูกค้าเมื่อเหลืออีกไม่เกินนี้ถึงคิว */
export const NEAR_QUEUE_AHEAD = 2;

/**
 * หลังร้านขยับคิว: แจ้งลูกค้าที่ร้านรับออเดอร์แล้ว (กำลังทำ) และเหลือ ≤ 2 คิวถึงตัวเอง — แจ้งครั้งเดียวต่อออเดอร์
 * ไม่ throw (แจ้งเตือนพลาดต้องไม่ทำให้งานหลักพัง)
 */
export async function notifyNearQueue(env: Env, shopId: string, t: number): Promise<void> {
  try {
    const since = t - 18 * 3600;
    const { results } = await env.DB.prepare(
      `SELECT o.id, o.code, o.customer_id, o.queue_no,
         (SELECT COUNT(*) FROM orders x WHERE x.shop_id = o.shop_id AND x.queue_no < o.queue_no AND x.created_at > ?2
            AND x.status IN ('slip_review','preparing') AND (x.pickup_at IS NULL OR x.pickup_at <= ?3))
       + (SELECT COUNT(*) FROM walkin_tickets w WHERE w.shop_id = o.shop_id AND w.queue_no < o.queue_no AND w.created_at > ?2 AND w.status = 'waiting') AS ahead
       FROM orders o
       WHERE o.shop_id = ?1 AND o.status = 'preparing' AND o.queue_alerted = 0 AND o.queue_no IS NOT NULL AND o.created_at > ?2
         AND (o.pickup_at IS NULL OR o.pickup_at <= ?3)
       LIMIT 20`
    )
      .bind(shopId, since, t + SCHEDULED_QUEUE_LEAD)
      .all<{ id: string; code: string; customer_id: string; queue_no: number; ahead: number }>();
    const near = results.filter((o) => o.ahead <= NEAR_QUEUE_AHEAD);
    if (!near.length) return;
    await env.DB.prepare(`UPDATE orders SET queue_alerted = 1 WHERE id IN (${near.map(() => "?").join(",")})`)
      .bind(...near.map((o) => o.id))
      .run();
    await Promise.all(
      near.map((o) => {
        const label = queueLabel(o.queue_no);
        const th = o.ahead ? `อีก ${o.ahead} คิวถึงคุณ (คิว ${label})` : `คิวถัดไปคือคุณ (คิว ${label})`;
        const en = o.ahead ? `${o.ahead} ahead of you (queue ${label})` : `You're next (queue ${label})`;
        return notify(env, o.customer_id, {
          kind: "queue_near",
          title: [th, en],
          body: [`#${o.code} เตรียมตัวมารับได้เลย`, `#${o.code} get ready to pick up`],
          url: `/o/${o.id}`,
        });
      })
    );
  } catch (e) {
    console.error("notifyNearQueue failed", e);
  }
}

/** สลิปค้างตรวจเกินนี้ (วินาที) → เตือนร้าน และเตือนซ้ำทุก STALE_SLIP_REPEAT */
export const STALE_SLIP_AFTER = 5 * 60;
export const STALE_SLIP_REPEAT = 10 * 60;

/** cron ทุก 5 นาที: เตือนร้านที่มีสลิปค้างตรวจ (ร้านละ 1 แจ้งเตือน) */
export async function remindStaleSlips(env: Env, t: number) {
  const { results } = await env.DB.prepare(
    `SELECT o.id, o.shop_id, s.owner_id, COUNT(*) OVER (PARTITION BY o.shop_id) AS n,
            MIN(o.slip_uploaded_at) OVER (PARTITION BY o.shop_id) AS oldest
     FROM orders o JOIN shops s ON s.id = o.shop_id
     WHERE o.status = 'slip_review' AND o.slip_uploaded_at < ? AND (o.slip_reminded_at IS NULL OR o.slip_reminded_at < ?)
     LIMIT 200`
  )
    .bind(t - STALE_SLIP_AFTER, t - STALE_SLIP_REPEAT)
    .all<{ id: string; shop_id: string; owner_id: string; n: number; oldest: number }>();
  if (!results.length) return { shops: 0, orders: 0 };
  await env.DB.prepare(`UPDATE orders SET slip_reminded_at = ? WHERE id IN (${results.map(() => "?").join(",")})`)
    .bind(t, ...results.map((r) => r.id))
    .run();
  const shops = new Map(results.map((r) => [r.shop_id, r]));
  await Promise.all(
    [...shops.values()].map((r) => {
      const min = Math.floor((t - r.oldest) / 60);
      return notifyShopTeam(
        env,
        { id: r.shop_id, owner_id: r.owner_id },
        {
          kind: "slip_stale",
          title: [`สลิปค้างตรวจ ${r.n} ออเดอร์`, `${r.n} slip(s) waiting for review`],
          body: [`นานสุด ${min} นาที · ลูกค้ากำลังรอ`, `Oldest ${min} min · customers are waiting`],
          url: "/shop",
        }
      );
    })
  );
  return { shops: shops.size, orders: results.length };
}

/** cron: คำนวณนาทีต่อออเดอร์อัตโนมัติของร้านที่เปิดใช้ (ชั่วโมงละครั้งต่อร้าน) จากเวลาพร้อมจริง 7 วันล่าสุด */
export async function refreshAutoQueueMinutes(env: Env, t: number) {
  const { results: shops } = await env.DB.prepare(
    "SELECT id FROM shops WHERE status = 'approved' AND queue_auto = 1 AND (queue_auto_at IS NULL OR queue_auto_at < ?) LIMIT 50"
  )
    .bind(t - 3600)
    .all<{ id: string }>();
  for (const s of shops) {
    const { results } = await env.DB.prepare(
      `SELECT ready_at AS r FROM orders WHERE shop_id = ?1 AND ready_at > ?2
       UNION ALL SELECT ready_at AS r FROM walkin_tickets WHERE shop_id = ?1 AND ready_at > ?2`
    )
      .bind(s.id, t - 7 * 86400)
      .all<{ r: number }>();
    const auto = medianGapMinutes(results.map((x) => x.r));
    await env.DB.prepare("UPDATE shops SET queue_minutes_auto = ?, queue_auto_at = ? WHERE id = ?").bind(auto, t, s.id).run();
  }
  return { shops: shops.length };
}
