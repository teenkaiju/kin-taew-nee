import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { AppEnv, Env, LoginVia, User } from "../types.ts";
import { cookieScope } from "../../shared/sites.ts";
import { shouldBeAdmin } from "./admin-roles.ts";
import { isShopApi, preShopStmt, readPreShop } from "./shop-context.ts";

/** ชื่อและโดเมนของคุกกี้เข้าสู่ระบบตามที่อยู่เว็บ (โดเมนของตัวเอง: ลูกค้า+ร้านใช้ร่วมกัน แอดมินแยก — ดู shared/sites.ts) */
const scopeOf = (c: Context<AppEnv>) => cookieScope(new URL(c.req.url).origin);
const SESSION_DAYS = 90;
/** ต่ออายุเมื่อเหลือน้อยกว่านี้ (ใช้งานอยู่ = ไม่หลุด) */
const RENEW_BELOW_DAYS = 80;

export const now = () => Math.floor(Date.now() / 1000);
export const newId = () => crypto.randomUUID();

/** สร้าง session ของเว็บ (คุกกี้ httpOnly) · แอปมือถือใช้ issueAppTokens ใน services/app-tokens.ts แทน */
export async function createSession(c: Context<AppEnv>, userId: string, via: Exclude<LoginVia, null>, ttlSec = SESSION_DAYS * 86400): Promise<string> {
  const id = newId() + newId().replace(/-/g, "");
  const expires = now() + ttlSec;
  // เก็บเฉพาะแฮชของ token: ฐานข้อมูลรั่วก็เอาไปสวมรอยไม่ได้
  await c.env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, ?)")
    .bind(await sessionHash(id), userId, expires, via)
    .run();
  if (!isAppClient(c)) setSessionCookie(c, id);
  return id;
}

/** แฮช session token ก่อนค้น/เก็บ (session เก่าก่อนเปลี่ยนระบบยังเก็บแบบไม่แฮช — ค้นทั้งสองแบบ) */
export async function sessionHash(token: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  return "s:" + [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const isAppClient = (c: Context<AppEnv>) => c.req.header("X-Client") === "app";

/** session id จากคุกกี้ (เว็บ) หรือ Authorization: Bearer (แอปมือถือ) */
export function sessionId(c: Context<AppEnv>): string | undefined {
  const auth = c.req.header("Authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7).trim() || undefined;
  return getCookie(c, scopeOf(c).name);
}

function setSessionCookie(c: Context<AppEnv>, id: string) {
  const scope = scopeOf(c);
  setCookie(c, scope.name, id, {
    ...(scope.domain ? { domain: scope.domain } : {}),
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession(c: Context<AppEnv>) {
  const sid = sessionId(c);
  if (sid) {
    const h = await sessionHash(sid);
    // access token ของแอป: ออกจากระบบทั้งเครื่อง (ลบ refresh token ของเครื่องนั้นด้วย)
    const row = await c.env.DB.prepare("SELECT grant_id FROM sessions WHERE id = ?").bind(h).first<{ grant_id: string | null }>();
    const stmts = [c.env.DB.prepare("DELETE FROM sessions WHERE id IN (?, ?)").bind(h, sid)];
    if (row?.grant_id)
      stmts.push(
        c.env.DB.prepare("DELETE FROM sessions WHERE grant_id = ?").bind(row.grant_id),
        c.env.DB.prepare("DELETE FROM app_grants WHERE id = ?").bind(row.grant_id)
      );
    await c.env.DB.batch(stmts);
  }
  const scope = scopeOf(c);
  deleteCookie(c, scope.name, { path: "/", ...(scope.domain ? { domain: scope.domain } : {}) });
}

/** โหลดผู้ใช้จากคุกกี้หรือ Bearer token (ถ้ามี) ใส่ไว้ใน c.var.user */
export const loadUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const sid = sessionId(c);
  const viaBearer = Boolean(c.req.header("Authorization"));
  c.set("user", null);
  if (sid) {
    const hash = await sessionHash(sid);
    const t = now();
    const q = c.env.DB.prepare(
      "SELECT u.*, s.id AS session_row, s.expires_at AS session_expires_at, s.via AS session_via, s.grant_id AS session_grant FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id IN (?, ?) AND s.expires_at > ? AND u.deleted_at IS NULL"
    ).bind(hash, sid, t);
    type Row = User & { session_row: string; session_expires_at: number; session_via: LoginVia; session_grant: string | null };
    let row: Row | null;
    let preShop: ReturnType<typeof readPreShop> = null;
    if (isShopApi(c.req.path)) {
      // หน้าร้านเรียกบ่อยมาก: โหลดร้านและบทบาทมาพร้อม session ในรอบเดียว
      const [u, s] = await c.env.DB.batch([q, preShopStmt(c.env, hash, sid, t)]);
      row = (u.results[0] ?? null) as Row | null;
      preShop = readPreShop(s.results[0]);
    } else row = await q.first<Row>();
    if (row && !row.suspended_at && row.session_via !== "suspended") {
      const { session_expires_at, session_row, session_via, session_grant, ...user } = row;
      // เข้าทางทดลอง (เช่น ร้านตัวอย่าง shop1/1234) = บัญชีทดลองเสมอ ถึงบัญชีนั้นไม่ได้ตั้ง is_demo ไว้
      if (session_via === "demo") user.is_demo = 1;
      // แอดมินต้องเข้าด้วย Google (ดู adminSessionOk) · เข้าทางอื่นได้แค่สิทธิ์ลูกค้า
      if (user.role === "admin" && !adminSessionOk(c.env, session_via, user)) {
        user.role = "customer";
        c.set("adminReauth", true);
      }
      c.set("user", user as User);
      if (preShop?.userId === user.id) c.set("preShop", preShop);
      c.set("via", session_via);
      if (session_grant) c.set("grantId", session_grant);
      // sliding session: ใช้งานอยู่เรื่อยๆ = ไม่ต้องล็อกอินใหม่
      // (session ทดลองอายุสั้นและไม่ต่ออายุ · access token ของแอปอายุ 1 ชม. ต่อด้วย refresh token แทน)
      if (session_via !== "demo" && !session_grant && session_expires_at - now() < RENEW_BELOW_DAYS * 86400) {
        await c.env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?")
          .bind(now() + SESSION_DAYS * 86400, session_row)
          .run();
        if (!viaBearer) setSessionCookie(c, sid);
      }
    }
  }
  // ส่ง Bearer มาแต่ใช้ไม่ได้ (หมดอายุ/ถูกยกเลิก) → requireUser ตอบ invalid_token ให้แอปไปต่ออายุ
  if (viaBearer && !c.var.user) c.set("tokenError", true);
  await next();
};

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.var.user) return unauthorized(c);
  await next();
};

/** 401: แอปที่ส่ง token หมดอายุ/ใช้ไม่ได้ ได้ code invalid_token (ไปต่ออายุที่ /api/auth/app/refresh) */
export function unauthorized(c: Context<AppEnv>) {
  if (c.var.tokenError) {
    c.header("WWW-Authenticate", 'Bearer error="invalid_token"');
    return c.json({ error: "token หมดอายุหรือใช้ไม่ได้", code: "invalid_token" }, 401);
  }
  return c.json({ error: "กรุณาเข้าสู่ระบบ", code: "login_required" }, 401);
}

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.user?.role !== "admin") return c.json({ error: "สำหรับแอดมินเท่านั้น" }, 403);
  await next();
};

export const googleConfigured = (env: Env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

/**
 * สิทธิ์แอดมินใช้ได้เฉพาะ session ที่เข้าด้วย Google (เปิดยืนยัน 2 ขั้นตอนไว้ที่บัญชี Google)
 * ช่วงที่ยังไม่ได้ตั้งค่า Google login: ใช้การเข้าแบบรหัสทดสอบ (DEV_LOGIN + DEV_LOGIN_CODE) ไปก่อน ไม่ให้แอดมินเข้าไม่ได้เลย
 * พอใส่คีย์ Google แล้ว session แอดมินแบบอื่นจะเหลือสิทธิ์ลูกค้า ต้องเข้าใหม่ด้วย Google · บัญชีทดลองไม่ได้สิทธิ์แอดมินเด็ดขาด
 */
export function adminSessionOk(env: Env, via: LoginVia, user: Pick<User, "is_demo">): boolean {
  if (user.is_demo) return false;
  if (via === "google") return true;
  return !googleConfigured(env) && (via === null || via === "dev");
}

/** หน้า "บัญชีถูกระงับ": session สั้น ๆ (via = suspended) ที่สร้างตอนเข้าสู่ระบบแล้วพบว่าบัญชีถูกระงับ */
export async function suspendedInfo(c: Context<AppEnv>): Promise<{ email: string; reason: string | null } | null> {
  const sid = sessionId(c);
  if (!sid) return null;
  const row = await c.env.DB.prepare(
    "SELECT u.email, u.suspend_note, u.suspended_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id IN (?, ?) AND s.expires_at > ? AND s.via = 'suspended'"
  )
    .bind(await sessionHash(sid), sid, now())
    .first<{ email: string; suspend_note: string | null; suspended_at: number | null }>();
  if (!row?.suspended_at) return null;
  return { email: row.email.endsWith(".invalid") ? "" : row.email, reason: row.suspend_note };
}

/** สร้างหรืออัปเดตผู้ใช้จากอีเมล; อีเมลใน ADMIN_EMAILS หรือที่ให้สิทธิ์จากหน้า "สิทธิ์แอดมิน" ได้สิทธิ์แอดมิน */
export async function upsertUser(c: Context<AppEnv>, email: string, name: string, avatarUrl: string | null): Promise<User> {
  const normalized = email.trim().toLowerCase();
  // อีเมลของบัญชีทดลองไม่มีทางเป็นแอดมิน (shouldBeAdmin กันไว้)
  const role = (await shouldBeAdmin(c.env, normalized)) ? "admin" : null;
  const existing = await c.env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(normalized).first<User>();
  if (existing) {
    // กรอกชื่อในแอปแล้ว (มีชื่อเล่น) ใช้ชื่อที่กรอกไว้ ไม่ทับด้วยชื่อจาก Google/LINE
    const keepName = Boolean((existing.nickname ?? "").trim()) || !name;
    const newName = keepName ? existing.name : name;
    await c.env.DB.prepare("UPDATE users SET name = ?, avatar_url = COALESCE(?, avatar_url), role = COALESCE(?, role) WHERE id = ?")
      .bind(newName, avatarUrl, role, existing.id)
      .run();
    return { ...existing, name: newName, role: (role ?? existing.role) as User["role"] };
  }
  const id = newId();
  await c.env.DB.prepare("INSERT INTO users (id, email, name, avatar_url, role, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, normalized, name, avatarUrl, role ?? "customer", now())
    .run();
  return (await c.env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<User>())!;
}
