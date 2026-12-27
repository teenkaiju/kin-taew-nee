import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { now } from "./auth.ts";
import { sha256Hex } from "../lib/slip-qr.ts";

/**
 * นับคำขอในหน้าต่างเวลา (fixed window) — คืน true ถ้ายังไม่เกิน
 * ใช้ UPSERT แถวเดียวต่อ key จึงไม่มีปัญหาแข่งกันเขียน
 */
export async function hit(env: Env, key: string, limit: number, windowSec: number): Promise<boolean> {
  const t = now();
  const start = t - (t % windowSec);
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start < excluded.window_start THEN 1 ELSE count + 1 END,
       window_start = excluded.window_start
     RETURNING count`
  )
    .bind(key, start)
    .first<{ count: number }>();
  return (row?.count ?? 0) <= limit;
}

/** ตัวตนของผู้ขอ: บัญชีถ้าล็อกอิน ไม่งั้น IP (แฮช ไม่เก็บ IP ตรง ๆ) */
export async function requesterKey(c: Context<AppEnv>): Promise<string> {
  if (c.var.user) return `u:${c.var.user.id}`;
  const ip = c.req.header("CF-Connecting-IP") ?? "unknown";
  return `ip:${(await sha256Hex(new TextEncoder().encode(ip).buffer as ArrayBuffer)).slice(0, 24)}`;
}

/** middleware: จำกัด `limit` ครั้งต่อ `windowSec` วินาที ต่อผู้ขอ ต่อชื่อกลุ่ม */
export function rateLimit(name: string, limit: number, windowSec: number): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (c.req.method === "GET") return next();
    if (!(await hit(c.env, `${name}:${await requesterKey(c)}`, limit, windowSec))) {
      return c.json({ error: "ทำรายการถี่เกินไป รอสักครู่แล้วลองใหม่" }, 429);
    }
    await next();
  };
}

const blockedUntil = new Map<string, number>();

/** เหมือน rateLimit แต่ไม่ให้คนส่งรอตัวนับ (แชทต้องไว): นับหลังตอบ เกินแล้วคำขอถัดไปถึงโดนพัก */
export function lateLimit(name: string, limit: number, windowSec: number): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (c.req.method === "GET") return next();
    const key = `${name}:${await requesterKey(c)}`;
    const t = now();
    if ((blockedUntil.get(key) ?? 0) > t) return c.json({ error: "ทำรายการถี่เกินไป รอสักครู่แล้วลองใหม่" }, 429);
    blockedUntil.delete(key);
    c.executionCtx.waitUntil(
      hit(c.env, key, limit, windowSec).then(
        (ok) => void (ok || blockedUntil.set(key, t - (t % windowSec) + windowSec)),
        () => {}
      )
    );
    await next();
  };
}
