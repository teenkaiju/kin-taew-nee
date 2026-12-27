import type { Env, Order, Shop } from "../types.ts";
import { openMeta } from "../lib/chat-crypt.ts";
import { apnsConfigured, sendLive } from "../lib/apns.ts";
import { LIVE_LINGER, liveAlert, liveEnded, liveState, type LiveState } from "../../shared/live.ts";
import { orderQueue } from "./queue.ts";

/** iOS ให้การ์ดอยู่ได้ไม่เกิน 12 ชั่วโมง */
const LIVE_MAX_AGE = 12 * 3600;

/** สถานะแจ้งเตือนสดของออเดอร์ · ที่เดียวที่ใช้ทั้งตอบแอป (GET /orders/:id) และส่งไปเครื่อง */
export async function liveOf(env: Env, o: Order, shop: Shop, t: number, queue?: { ahead: number } | null): Promise<LiveState | null> {
  const q = queue === undefined ? await orderQueue(env, o, shop, t) : queue;
  let asking = false;
  if (["slip_review", "preparing"].includes(o.status)) {
    const { results } = await env.DB.prepare("SELECT meta FROM order_messages WHERE order_id = ? AND kind = 'swap'")
      .bind(o.id)
      .all<{ meta: string }>()
      .catch(() => ({ results: [] as { meta: string }[] })); // ฐานแชทล่ม: หน้าออเดอร์ยังต้องเปิดได้
    for (const m of results) if (((await openMeta(env, m.meta)) as { status?: string } | null)?.status === "pending") asking = true;
  }
  return liveState({ ...o, ahead: q?.ahead ?? null, asking }, t);
}

/** ส่งสถานะใหม่ไปทุกการ์ดของร้านนี้ (ออเดอร์ขยับหนึ่งใบ คิวของใบอื่นก็เปลี่ยน) · ไม่ throw */
export async function syncLive(env: Env, shopId: string, t: number): Promise<void> {
  if (!apnsConfigured(env)) return;
  try {
    const { results } = await env.DB.prepare("SELECT token, order_id, environment, state FROM live_activities WHERE shop_id = ? LIMIT 200")
      .bind(shopId)
      .all<{ token: string; order_id: string; environment: string; state: string | null }>();
    if (!results.length) return;
    const shop = await env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(shopId).first<Shop>();
    if (!shop) return;
    const states = new Map<string, LiveState | null>();
    for (const id of new Set(results.map((r) => r.order_id))) {
      const o = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first<Order>();
      states.set(id, o ? await liveOf(env, o, shop, t) : null);
    }
    await Promise.all(
      results.map(async (r) => {
        const next = states.get(r.order_id);
        // ไม่ต้องมีการ์ดแล้ว (ทิ้งไว้ไม่จ่าย หรือกลายเป็นนัดรับที่ยังอีกนาน) → เอาออกเงียบๆ
        if (!next) {
          if (r.state) {
            await sendLive(env, r.token, r.environment === "sandbox", {
              timestamp: t,
              event: "end",
              "content-state": JSON.parse(r.state),
              "dismissal-date": t,
            });
          }
          await env.DB.prepare("DELETE FROM live_activities WHERE token = ?").bind(r.token).run();
          return;
        }
        const json = JSON.stringify(next);
        if (json === r.state) return;
        const end = liveEnded(next.phase);
        // เพิ่งลงทะเบียน (state ว่าง) = ส่งเงียบๆ ลูกค้าเพิ่งเห็นในแอป
        const before = r.state ? (JSON.parse(r.state) as LiveState).phase : null;
        const sent = await sendLive(env, r.token, r.environment === "sandbox", {
          timestamp: t,
          event: end ? "end" : "update",
          "content-state": next,
          ...(end ? { "dismissal-date": t + LIVE_LINGER } : {}),
          ...(before && before !== next.phase && liveAlert(next.phase) ? { alert: liveAlert(next.phase)! } : {}),
        });
        if (sent === "gone" || (end && sent === "ok")) await env.DB.prepare("DELETE FROM live_activities WHERE token = ?").bind(r.token).run();
        else if (sent === "ok") await env.DB.prepare("UPDATE live_activities SET state = ? WHERE token = ?").bind(json, r.token).run();
      })
    );
  } catch (e) {
    console.error("syncLive failed", e);
  }
}

/** cron ทุก 5 นาที: อัปเดตการ์ดที่รอนาน และลองส่งใหม่ถ้ารอบก่อนพลาด · ลบการ์ดที่หมดอายุ */
export async function sweepLive(env: Env, t: number): Promise<number> {
  await env.DB.prepare("DELETE FROM live_activities WHERE created_at < ?")
    .bind(t - LIVE_MAX_AGE)
    .run();
  if (!apnsConfigured(env)) return 0;
  const { results } = await env.DB.prepare("SELECT DISTINCT shop_id FROM live_activities LIMIT 50").all<{ shop_id: string }>();
  for (const r of results) await syncLive(env, r.shop_id, t);
  return results.length;
}
