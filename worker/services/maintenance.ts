import type { MiddlewareHandler } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { liveMaintenance, parseMaintenance, type Maintenance } from "../../shared/maintenance.ts";
import { now } from "./auth.ts";

const KEYS = ["maintenance_on", "maintenance_note", "maintenance_until"] as const;
/** อ่านซ้ำได้ไม่เกินทุก 10 วิต่อ isolate (ทุกคำขอสั่งอาหารผ่านตรงนี้) */
const TTL_MS = 10_000;
let cached: { at: number; value: Maintenance } | null = null;

/** สถานะที่บันทึกไว้ (ยังไม่ตัดเวลาสิ้นสุด) */
export async function readMaintenance(env: Env, fresh = false): Promise<Maintenance> {
  const t = Date.now();
  if (!fresh && cached && t - cached.at < TTL_MS) return cached.value;
  const { results } = await env.DB.prepare(`SELECT key, value FROM platform_settings WHERE key IN (${KEYS.map(() => "?").join(",")})`)
    .bind(...KEYS)
    .all<{ key: string; value: string }>();
  const value = parseMaintenance(Object.fromEntries(results.map((r) => [r.key, r.value])));
  cached = { at: t, value };
  return value;
}

/** สถานะตอนนี้ (เลยเวลาสิ้นสุด = ปิดแล้ว) */
export const currentMaintenance = async (env: Env) => liveMaintenance(await readMaintenance(env), now());

export async function saveMaintenance(env: Env, m: Maintenance) {
  const put = (k: string, v: string) =>
    env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, v);
  await env.DB.batch([put("maintenance_on", m.on ? "1" : "0"), put("maintenance_note", m.note), put("maintenance_until", String(m.until ?? 0))]);
  cached = { at: Date.now(), value: m };
}

/** คำขอที่สร้างออเดอร์ใหม่ (ปิดไว้ระหว่างปิดปรับปรุง) · ออเดอร์ที่ค้างอยู่ (แนบสลิป ยกเลิก คืนเงิน ร้านขยับสถานะ) ทำต่อได้ */
const BLOCKED: [method: string, path: RegExp][] = [["POST", /^\/api\/orders\/?$/]];

export const maintenanceGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  const path = new URL(c.req.url).pathname;
  if (!BLOCKED.some(([m, re]) => m === c.req.method && re.test(path))) return next();
  const m = await currentMaintenance(c.env);
  if (!m.on) return next();
  return c.json({ error: "ปิดปรับปรุงชั่วคราว ยังสั่งออเดอร์ใหม่ไม่ได้ · ออเดอร์ที่สั่งไว้แล้วยังทำต่อได้ตามปกติ", maintenance: m }, 503);
};
