import type { Env } from "../types.ts";
import { now } from "./auth.ts";
import { pushConfigured } from "./notify.ts";
import { sendTickle } from "../lib/vapid.ts";
import { broadcastUrl, type Audience } from "../../shared/broadcast.ts";

/** Push ต่อรอบ cron (แผนฟรีจำกัดคำขอออกต่อรอบ) */
const PUSH_BATCH = 30;
/** ลงกล่องแจ้งเตือนทีละกี่คน */
const INBOX_BATCH = 2000;

export type BroadcastRow = {
  id: string;
  audience: Audience;
  shop_ids: string | null;
  title: string;
  body: string;
  push: number;
  send_at: number;
  sent_at: number | null;
  recipients: number | null;
  push_cursor: string | null;
  push_done: number;
  cancelled_at: number | null;
};

/**
 * ผู้รับ (คืน SELECT ที่ได้คอลัมน์ uid): ไม่รวมบัญชีทดลองและบัญชีที่ถูกระงับ
 * ร้าน = เจ้าของ + พนักงานของร้านที่อนุมัติแล้ว (ไม่รวมร้านทดลอง) · ลูกค้า = ผู้ใช้ที่ยอมรับข้อกำหนดแล้ว
 */
export function audienceSql(audience: Audience, shopIdsJson: string | null): { sql: string; binds: unknown[] } {
  const base = "u.is_demo = 0 AND u.suspended_at IS NULL";
  if (audience === "customers") return { sql: `SELECT u.id AS uid FROM users u WHERE ${base} AND u.terms_version IS NOT NULL`, binds: [] };
  const pick = audience === "selected" ? "AND s.id IN (SELECT value FROM json_each(?))" : "";
  const binds = audience === "selected" ? [shopIdsJson ?? "[]", shopIdsJson ?? "[]"] : [];
  return {
    sql: `SELECT u.id AS uid FROM users u WHERE ${base} AND u.id IN (
            SELECT s.owner_id FROM shops s WHERE s.status = 'approved' AND s.demo_only = 0 ${pick}
            UNION
            SELECT st.user_id FROM shop_staff st JOIN shops s ON s.id = st.shop_id
              WHERE st.removed_at IS NULL AND s.status = 'approved' AND s.demo_only = 0 ${pick})`,
    binds,
  };
}

/** ใครได้ Push: ลูกค้าเฉพาะคนที่กดรับข่าวโปรโมชัน (App Store 4.5.4) คนอื่นเห็นในกล่องแจ้งเตือนอย่างเดียว · ร้านได้ทุกคน (เรื่องระบบและกติกา) */
export const pushSql = (audience: Audience) =>
  audience === "customers" ? "AND EXISTS (SELECT 1 FROM users u WHERE u.id = p.user_id AND u.promo_opt_in = 1)" : "";

export async function countAudience(env: Env, audience: Audience, shopIdsJson: string | null): Promise<number> {
  const a = audienceSql(audience, shopIdsJson);
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM (${a.sql})`)
    .bind(...a.binds)
    .first<{ n: number }>();
  return r?.n ?? 0;
}

/** ลงกล่องแจ้งเตือนของทุกคนในกลุ่ม (คำสั่งเดียว) แล้วเริ่มส่ง Push ชุดแรก · จองแถวก่อน กัน cron กับปุ่มส่งซ้ำกัน */
export async function deliverBroadcast(env: Env, b: BroadcastRow, t = now()) {
  const claim = await env.DB.prepare("UPDATE broadcasts SET sent_at = ? WHERE id = ? AND sent_at IS NULL AND cancelled_at IS NULL").bind(t, b.id).run();
  if (!claim.meta.changes) return 0;
  const a = audienceSql(b.audience, b.shop_ids);
  // ผู้รับอยู่ฐานหลัก กล่องแจ้งเตือนอยู่ฐานแจ้งเตือน → อ่านรายชื่อก่อนแล้วเขียนทีละชุด
  const { results: to } = await env.DB.prepare(a.sql)
    .bind(...a.binds)
    .all<{ uid: string }>();
  let recipients = 0;
  for (let i = 0; i < to.length; i += INBOX_BATCH) {
    const ins = await env.DB.prepare(
      `INSERT INTO notifications (id, user_id, kind, title, body, title_en, body_en, url, created_at)
       SELECT lower(hex(randomblob(16))), value, 'broadcast', ?, ?, ?, ?, ?, ? FROM json_each(?)`
    )
      .bind(b.title, b.body, b.title, b.body, broadcastUrl(b.audience), t, JSON.stringify(to.slice(i, i + INBOX_BATCH).map((r) => r.uid)))
      .run();
    recipients += ins.meta.changes ?? 0;
  }
  const pushDone = !b.push || !pushConfigured(env) || recipients === 0 ? 1 : 0;
  await env.DB.prepare("UPDATE broadcasts SET recipients = ?, push_done = ? WHERE id = ?").bind(recipients, pushDone, b.id).run();
  if (!pushDone) await pushBatch(env, { ...b, sent_at: t, recipients, push_done: 0 }, t);
  return recipients;
}

/** ส่ง Push ชุดถัดไป (ต่อจาก push_cursor) · ครบแล้วตั้ง push_done */
async function pushBatch(env: Env, b: BroadcastRow, t: number) {
  const a = audienceSql(b.audience, b.shop_ids);
  const [cu, ce] = (b.push_cursor ?? "|").split("|");
  const { results } = await env.DB.prepare(
    `SELECT p.user_id, p.endpoint FROM push_subscriptions p
     WHERE p.user_id IN (${a.sql}) ${pushSql(b.audience)} AND (p.user_id > ? OR (p.user_id = ? AND p.endpoint > ?))
     ORDER BY p.user_id, p.endpoint LIMIT ${PUSH_BATCH}`
  )
    .bind(...a.binds, cu, cu, ce)
    .all<{ user_id: string; endpoint: string }>();
  const keys = { publicKey: env.VAPID_PUBLIC_KEY!, privateJwk: env.VAPID_PRIVATE_JWK!, subject: env.APP_URL };
  const gone: string[] = [];
  await Promise.all(
    results.map(async ({ endpoint }) => {
      const r = await sendTickle(endpoint, keys, t).catch(() => "error" as const);
      if (r === "gone") gone.push(endpoint);
    })
  );
  if (gone.length)
    await env.DB.prepare(`DELETE FROM push_subscriptions WHERE endpoint IN (${gone.map(() => "?").join(",")})`)
      .bind(...gone)
      .run();
  const last = results.at(-1);
  await env.DB.prepare("UPDATE broadcasts SET push_cursor = ?, push_done = ? WHERE id = ?")
    .bind(last ? `${last.user_id}|${last.endpoint}` : b.push_cursor, results.length < PUSH_BATCH ? 1 : 0, b.id)
    .run();
}

/** cron ทุก 5 นาที: ส่งประกาศที่ถึงเวลา + ส่ง Push ที่ค้างทีละชุด */
export async function runBroadcasts(env: Env, t: number) {
  const due = await env.DB.prepare("SELECT * FROM broadcasts WHERE sent_at IS NULL AND cancelled_at IS NULL AND send_at <= ? ORDER BY send_at LIMIT 3")
    .bind(t)
    .all<BroadcastRow>();
  let sent = 0;
  for (const b of due.results) {
    await deliverBroadcast(env, b, t);
    sent++;
  }
  const pending = await env.DB.prepare("SELECT * FROM broadcasts WHERE sent_at IS NOT NULL AND push_done = 0 ORDER BY sent_at LIMIT 1").first<BroadcastRow>();
  if (pending && pushConfigured(env)) await pushBatch(env, pending, t);
  return { sent, pushing: pending?.id ?? null };
}
