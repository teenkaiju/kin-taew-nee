/** คนออนไลน์: คนที่ล็อกอินและเรียก API ใน 5 นาทีล่าสุด · ไม่เก็บว่าทำอะไรอยู่ มีแค่เวลาและเว็บ/แอปที่ใช้ */
import { NOT_SKIPPED, ids, skipUsers } from "./pick.ts";
import type { Context, Next } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { bkkDay, hourOf } from "../lib/bkk-time.ts";
import { now } from "./auth.ts";

export const ONLINE_SEC = 5 * 60;
/** เขียนฐานข้อมูลไม่ถี่กว่านี้ต่อคน (หน้าเว็บดึงซ้ำทุกไม่กี่วินาที) */
const WRITE_EVERY = 4 * 60;
export const PRESENCE_KEEP_DAYS = 35;

export type Via = "web" | "ios" | "android";
/** เปิดผ่านอะไร: แอปส่ง X-Client: app (เฉพาะตอนล็อกอิน) จึงดูจากตัวเรียกเครือข่ายของแต่ละระบบด้วย */
export function viaOf(ua: string): Via {
  if (/okhttp|Dalvik/i.test(ua)) return "android";
  if (/CFNetwork|Darwin/i.test(ua) && !/Mozilla/i.test(ua)) return "ios";
  return "web";
}

const wrote = new Map<string, number>();

export async function touchPresence(env: Env, userId: string, via: Via, t: number) {
  await env.DB.batch([
    env.DB.prepare("INSERT INTO presence (user_id, seen_at) VALUES (?1, ?2) ON CONFLICT(user_id) DO UPDATE SET seen_at = ?2 WHERE seen_at < ?2 - 200").bind(
      userId,
      t
    ),
    env.DB.prepare("INSERT OR IGNORE INTO presence_hours (day, hour, user_id, via) VALUES (?, ?, ?, ?)").bind(bkkDay(t), hourOf(t), userId, via),
  ]);
}

export async function presence(c: Context<AppEnv>, next: Next) {
  await next();
  const u = c.var.user;
  if (!u || u.is_demo) return;
  const t = now();
  if ((wrote.get(u.id) ?? 0) > t - WRITE_EVERY) return;
  if (wrote.size > 5000) wrote.clear();
  wrote.set(u.id, t);
  c.executionCtx.waitUntil(touchPresence(c.env, u.id, viaOf(c.req.header("User-Agent") ?? ""), t).catch(() => {}));
}

/** เจ้าของและหน้าร้าน = ร้านค้า · พนักงานส่ง = คนส่ง · ที่เหลือ = ลูกค้า · ไม่นับแอดมิน */
const ROLE = `CASE WHEN EXISTS (SELECT 1 FROM shops s WHERE s.owner_id = u.id AND s.status = 'approved') THEN 'shop'
  WHEN EXISTS (SELECT 1 FROM shop_staff f WHERE f.user_id = u.id AND f.removed_at IS NULL AND f.role = 'delivery') THEN 'rider'
  WHEN EXISTS (SELECT 1 FROM shop_staff f WHERE f.user_id = u.id AND f.removed_at IS NULL) THEN 'shop' ELSE 'customer' END`;

export async function onlineNow(env: Env, t = now()) {
  const day = bkkDay(t);
  // ไม่นับแอดมินและบัญชีที่ลบแล้ว (users อยู่ฐานหลัก)
  const skip = await skipUsers(env, "u.role != 'admin'");
  const [seen, hours] = await env.DB.batch<{ user_id: string } & { hour: number; n: number }>([
    env.DB.prepare("SELECT user_id FROM presence WHERE seen_at > ?").bind(t - ONLINE_SEC),
    env.DB.prepare(`SELECT hour, COUNT(*) AS n FROM presence_hours WHERE day = ?1 AND ${NOT_SKIPPED("user_id", "?2")} GROUP BY hour ORDER BY hour`).bind(
      day,
      skip
    ),
  ]);
  const who = await env.DB.prepare(
    `SELECT ${ROLE} AS role, COUNT(*) AS n FROM users u WHERE u.id IN (SELECT value FROM json_each(?)) AND u.role != 'admin' AND u.deleted_at IS NULL GROUP BY 1`
  )
    .bind(ids(seen.results.map((r) => r.user_id)))
    .all<{ role: string; n: number }>();
  const of = (r: string) => who.results.find((x) => x.role === r)?.n ?? 0;
  const parts = { customers: of("customer"), shops: of("shop"), riders: of("rider") };
  return { total: parts.customers + parts.shops + parts.riders, ...parts, hour: hourOf(t), hours: hours.results.map(({ hour, n }) => ({ hour, n })) };
}
