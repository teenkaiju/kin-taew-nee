/** สถิติลูกค้าหลุดตรงไหน: ขั้นจากหน้าเว็บ (funnel_daily) + ออเดอร์และสลิปจากตาราง orders · ไม่รวมร้านทดลอง */
import type { Env } from "../types.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { FUNNEL_STEPS, type FunnelStep } from "../../shared/funnel.ts";

const OFFSET = 7 * 3600;

export async function countStep(env: Env, step: unknown, t: number) {
  if (!FUNNEL_STEPS.includes(step as FunnelStep)) return false;
  await env.DB.prepare("INSERT INTO funnel_daily (day, step, n) VALUES (?, ?, 1) ON CONFLICT(day, step) DO UPDATE SET n = n + 1").bind(bkkDay(t), step).run();
  return true;
}

export type FunnelDay = { day: string; view_shop: number; add_cart: number; orders: number; slips: number };

/** `days` วันล่าสุด (รวมวันนี้) ใหม่สุดก่อน */
export async function funnelDays(env: Env, t: number, days: number): Promise<FunnelDay[]> {
  const list = Array.from({ length: days }, (_, i) => bkkDay(t - i * 86400));
  const from = list[list.length - 1];
  const fromSec = Date.parse(`${from}T00:00:00Z`) / 1000 - OFFSET;
  const [steps, orders] = await Promise.all([
    env.DB.prepare("SELECT day, step, n FROM funnel_daily WHERE day >= ?").bind(from).all<{ day: string; step: FunnelStep; n: number }>(),
    env.DB.prepare(
      `SELECT date(o.created_at + ${OFFSET}, 'unixepoch') AS day, COUNT(*) AS orders, SUM(o.slip_uploaded_at IS NOT NULL) AS slips
       FROM orders o JOIN shops s ON s.id = o.shop_id
       WHERE o.created_at >= ? AND s.demo_only = 0 GROUP BY day`
    )
      .bind(fromSec)
      .all<{ day: string; orders: number; slips: number }>(),
  ]);
  const by = new Map<string, FunnelDay>(list.map((day) => [day, { day, view_shop: 0, add_cart: 0, orders: 0, slips: 0 }]));
  for (const r of steps.results) {
    const d = by.get(r.day);
    if (d) d[r.step] = r.n;
  }
  for (const r of orders.results) {
    const d = by.get(r.day);
    if (d) Object.assign(d, { orders: r.orders, slips: r.slips ?? 0 });
  }
  return list.map((day) => by.get(day)!);
}
