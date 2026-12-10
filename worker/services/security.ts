import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../types.ts";
import { newId, now } from "./auth.ts";

/** header ความปลอดภัยของทุกคำตอบจาก API */
export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  const h = c.res.headers;
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("X-Frame-Options", "DENY");
  h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  if (!h.has("Content-Security-Policy")) h.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  // ข้อมูลส่วนตัวห้ามแคชกลางทาง (คำตอบสาธารณะตั้ง public ไว้เองแล้ว)
  if (!h.has("Cache-Control")) h.set("Cache-Control", "private, no-store");
};

/**
 * กัน CSRF: คำขอที่เปลี่ยนข้อมูลด้วยคุกกี้ต้องมาจากเว็บเราเท่านั้น
 * - มี Origin → ต้องตรงกับโดเมนเรา
 * - ไม่มี Origin → ต้องมี Sec-Fetch-Site: same-origin (เบราว์เซอร์สมัยใหม่ส่งเสมอ)
 * - แอปมือถือใช้ Authorization: Bearer ไม่ใช้คุกกี้ จึงไม่เสี่ยง CSRF
 */
export const csrfGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(c.req.method)) return next();
  if (c.req.header("Authorization")?.startsWith("Bearer ")) return next();
  const self = new URL(c.req.url).origin;
  const origin = c.req.header("Origin");
  const site = c.req.header("Sec-Fetch-Site");
  const ok = origin ? origin === self : site ? site === "same-origin" || site === "none" : !c.req.header("Cookie");
  if (!ok) return c.json({ error: "origin ไม่ถูกต้อง" }, 403);
  await next();
};

/** จำกัดขนาดคำขอ: JSON 64 KB, อัปโหลดรูป 6 MB */
export const bodyLimit: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (["GET", "HEAD"].includes(c.req.method)) return next();
  const len = Number(c.req.header("Content-Length") ?? "0");
  const isUpload = (c.req.header("Content-Type") ?? "").startsWith("multipart/form-data");
  const max = isUpload ? 6 * 1024 * 1024 : 64 * 1024;
  if (len > max) return c.json({ error: "ข้อมูลใหญ่เกินไป" }, 413);
  if (!c.req.header("Content-Length") && c.req.raw.body) {
    // ไม่บอกขนาดมา (chunked) → อ่านทั้งหมดแล้วตรวจ
    const buf = await c.req.raw.clone().arrayBuffer();
    if (buf.byteLength > max) return c.json({ error: "ข้อมูลใหญ่เกินไป" }, 413);
  }
  await next();
};

/** บันทึกการกระทำของแอดมิน (ใครทำอะไรเมื่อไหร่) — ไม่เก็บ body คำขอ */
export const adminAudit: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  if (["GET", "HEAD", "OPTIONS"].includes(c.req.method) || !c.var.user || c.res.status >= 400) return;
  const path = new URL(c.req.url).pathname;
  c.executionCtx.waitUntil(
    c.env.DB.prepare("INSERT INTO admin_audit (id, admin_id, method, path, status, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(newId(), c.var.user.id, c.req.method, path.slice(0, 200), c.res.status, now())
      .run()
      .then(() => undefined)
      .catch((e) => console.error("audit failed", e))
  );
};
