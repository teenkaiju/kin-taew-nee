import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../types.ts";
import { API_ORIGIN, siteOfOrigin } from "../../shared/sites.ts";
import { newId, now } from "./auth.ts";

/** เว็บของเราเอง (ลูกค้า/ร้าน/แอดมิน ทั้ง workers.dev และโดเมนของตัวเองถ้าตั้งไว้) — ดู shared/site-config.ts */
export const isOwnOrigin = (origin: string) => origin === API_ORIGIN || siteOfOrigin(origin) !== null;

/**
 * CORS: ให้เว็บของเราเรียก API ข้ามโดเมนได้ (เช่น เว็บอยู่ที่ kintaewnee.com แต่ API อยู่ที่ api.kintaewnee.com)
 * - อนุญาตเฉพาะ origin ของเราเอง ไม่เปิดให้เว็บอื่น
 * - แอปมือถือไม่ต้องใช้ CORS (ไม่ใช่เบราว์เซอร์)
 * - วันนี้ทุกเว็บเรียก /api ที่โดเมนตัวเอง (service binding) จึงไม่มีคำขอข้ามโดเมน
 */
export const cors: MiddlewareHandler<AppEnv> = async (c, next) => {
  const origin = c.req.header("Origin");
  const cross = origin && origin !== new URL(c.req.url).origin && isOwnOrigin(origin);
  if (c.req.method === "OPTIONS" && c.req.header("Access-Control-Request-Method")) {
    if (!cross) return c.body(null, 403);
    return c.body(null, 204, {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client, X-Send-Id, X-Send-Try",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    });
  }
  await next();
  if (cross && c.res.status !== 101) {
    c.res.headers.set("Access-Control-Allow-Origin", origin);
    c.res.headers.set("Access-Control-Allow-Credentials", "true");
    c.res.headers.append("Vary", "Origin");
  }
};

/** header ความปลอดภัยของทุกคำตอบจาก API */
export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  // สาย WebSocket (101): ไม่แตะหัว ไม่งั้น Hono สร้าง Response ใหม่แล้วสายหลุด
  if (c.res.status === 101) return;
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
 * - มี Origin → ต้องเป็นเว็บของเราเอง (โดเมนเดียวกัน หรือเว็บเราที่อยู่คนละโดเมนย่อย)
 * - ไม่มี Origin → ต้องมี Sec-Fetch-Site: same-origin (เบราว์เซอร์สมัยใหม่ส่งเสมอ)
 * - แอปมือถือใช้ Authorization: Bearer ไม่ใช้คุกกี้ จึงไม่เสี่ยง CSRF
 */
export const csrfGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(c.req.method)) return next();
  if (c.req.header("Authorization")?.startsWith("Bearer ")) return next();
  const self = new URL(c.req.url).origin;
  const origin = c.req.header("Origin");
  const site = c.req.header("Sec-Fetch-Site");
  const ok = origin ? origin === self || isOwnOrigin(origin) : site ? site === "same-origin" || site === "none" : !c.req.header("Cookie");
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

/** แยกประเภทการกระทำจาก path (route ตั้ง c.var.audit เพิ่มรายละเอียดได้) */
export function auditKind(method: string, path: string): { kind: string; target_type?: string; target_id?: string; detail?: string } | null {
  const p = path.replace(/^\/api\/admin/, "");
  let m: RegExpMatchArray | null;
  if ((m = p.match(/^\/disputes\/([^/]+)\/slip$/)))
    return { kind: "dispute_slip", target_type: "dispute", target_id: m[1], detail: "เปิดดูสลิป (เจ้าของยินยอมแล้ว)" };
  // ค้นหาออเดอร์ = เห็นข้อมูลลูกค้า → บันทึกด้วย (ตัวช่วยใส่ target ให้เอง)
  if (/^\/orders\/by-code\//.test(p)) return { kind: "order_lookup" };
  // หน้าโอนคืนร้านแสดงพร้อมเพย์ของร้าน (ใช้โอนคืนส่วนลดจากโค้ดของแอป) → บันทึกทุกครั้งที่เปิด
  if (method === "GET" && p === "/paybacks") return { kind: "payback_view", detail: "เปิดดูพร้อมเพย์ร้านเพื่อโอนคืนส่วนลด" };
  if (method === "GET") return null;
  // ตั้งค่าแจ้งเตือนของตัวเอง ไม่ใช่การกระทำกับร้านหรือผู้ใช้
  if (p === "/alerts") return null;
  if ((m = p.match(/^\/shops\/([^/]+)\/decision$/))) return { kind: "shop_approve", target_type: "shop", target_id: m[1] };
  if ((m = p.match(/^\/shops\/([^/]+)\/hold$/))) return { kind: "shop_hold", target_type: "shop", target_id: m[1] };
  if ((m = p.match(/^\/shops\/([^/]+)\/tokens$/))) return { kind: "tokens", target_type: "shop", target_id: m[1], detail: "ปรับ Token ของร้าน" };
  if ((m = p.match(/^\/disputes\/([^/]+)/))) return { kind: "dispute", target_type: "dispute", target_id: m[1] };
  if (/^\/(settings|topups|token-promos|billing|fees|banners)/.test(p)) return { kind: "tokens" };
  if ((m = p.match(/^\/support\/([^/]+)/))) return { kind: "support", target_type: "shop", target_id: m[1] };
  if ((m = p.match(/^\/team-chats\/([^/]+)/))) return { kind: "support", target_type: "user", target_id: m[1] };
  if (/^\/(discount-|customer-|shop-)?codes/.test(p)) return { kind: "codes" };
  if ((m = p.match(/^\/places(?:\/([^/]+))?/))) return { kind: "place", target_type: "place", target_id: m[1] };
  if (/^\/invite/.test(p)) return { kind: "invite" };
  if (/^\/paybacks/.test(p)) return { kind: "payback" };
  if ((m = p.match(/^\/problems\/([^/]+)/))) return { kind: "problem", target_type: "problem", target_id: m[1] };
  if (/^\/admins/.test(p)) return { kind: "admin_roles" };
  if (/^\/maintenance/.test(p)) return { kind: "maintenance" };
  if (/^\/broadcasts/.test(p)) return { kind: "broadcast" };
  if (/^\/(posts|site-info)/.test(p)) return { kind: "site" };
  if ((m = p.match(/^\/users\/([^/]+)/))) return { kind: "user_flag", target_type: "user", target_id: m[1] };
  return { kind: "other" };
}

/** บันทึกการกระทำของแอดมิน (ใครทำอะไรกับอะไรเมื่อไหร่) — ไม่เก็บ body คำขอ ไม่มีข้อมูลเงิน · แก้/ลบไม่ได้ */
export const adminAudit: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  if (["HEAD", "OPTIONS"].includes(c.req.method) || !c.var.user || c.var.user.is_demo || c.res.status >= 400) return;
  const path = new URL(c.req.url).pathname;
  const base = auditKind(c.req.method, path);
  if (!base) return;
  const a = { ...base, ...(c.var.audit ?? {}) };
  c.executionCtx.waitUntil(
    c.env.DB.prepare(
      "INSERT INTO admin_audit (id, admin_id, method, path, status, created_at, kind, target_type, target_id, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
      .bind(
        newId(),
        c.var.user.id,
        c.req.method,
        path.slice(0, 200),
        c.res.status,
        now(),
        a.kind ?? "other",
        a.target_type ?? null,
        a.target_id ?? null,
        (a.detail ?? "").slice(0, 200) || null
      )
      .run()
      .then(() => undefined)
      .catch((e) => console.error("audit failed", e))
  );
};
