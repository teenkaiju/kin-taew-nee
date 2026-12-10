import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { AppEnv, User } from "../types.ts";

const SESSION_COOKIE = "ktn_sid";
const SESSION_DAYS = 90;
/** ต่ออายุเมื่อเหลือน้อยกว่านี้ (ใช้งานอยู่ = ไม่หลุด) */
const RENEW_BELOW_DAYS = 80;

export const now = () => Math.floor(Date.now() / 1000);
export const newId = () => crypto.randomUUID();

/** สร้าง session: เว็บได้คุกกี้ httpOnly · แอปมือถือ (ส่ง header X-Client: app) ได้ token ไปเก็บเองแล้วส่งกลับเป็น Bearer */
export async function createSession(c: Context<AppEnv>, userId: string): Promise<string> {
  const id = newId() + newId().replace(/-/g, "");
  const expires = now() + SESSION_DAYS * 86400;
  // เก็บเฉพาะแฮชของ token: ฐานข้อมูลรั่วก็เอาไปสวมรอยไม่ได้
  await c.env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sessionHash(id), userId, expires)
    .run();
  if (!isAppClient(c)) setSessionCookie(c, id);
  return id;
}

/** แฮช session token ก่อนค้น/เก็บ (session เก่าก่อนเปลี่ยนระบบยังเก็บแบบไม่แฮช — ค้นทั้งสองแบบ) */
async function sessionHash(token: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  return "s:" + [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const isAppClient = (c: Context<AppEnv>) => c.req.header("X-Client") === "app";

/** session id จากคุกกี้ (เว็บ) หรือ Authorization: Bearer (แอปมือถือ) */
function sessionId(c: Context<AppEnv>): string | undefined {
  const auth = c.req.header("Authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7).trim() || undefined;
  return getCookie(c, SESSION_COOKIE);
}

function setSessionCookie(c: Context<AppEnv>, id: string) {
  setCookie(c, SESSION_COOKIE, id, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession(c: Context<AppEnv>) {
  const sid = sessionId(c);
  if (sid)
    await c.env.DB.prepare("DELETE FROM sessions WHERE id IN (?, ?)")
      .bind(await sessionHash(sid), sid)
      .run();
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
}

/** โหลดผู้ใช้จากคุกกี้หรือ Bearer token (ถ้ามี) ใส่ไว้ใน c.var.user */
export const loadUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const sid = sessionId(c);
  const viaBearer = Boolean(c.req.header("Authorization"));
  c.set("user", null);
  if (sid) {
    const row = await c.env.DB.prepare(
      "SELECT u.*, s.id AS session_row, s.expires_at AS session_expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id IN (?, ?) AND s.expires_at > ?"
    )
      .bind(await sessionHash(sid), sid, now())
      .first<User & { session_row: string; session_expires_at: number }>();
    if (row && !row.suspended_at) {
      const { session_expires_at, session_row, ...user } = row;
      c.set("user", user as User);
      // sliding session: ใช้งานอยู่เรื่อยๆ = ไม่ต้องล็อกอินใหม่
      if (session_expires_at - now() < RENEW_BELOW_DAYS * 86400) {
        await c.env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?")
          .bind(now() + SESSION_DAYS * 86400, session_row)
          .run();
        if (!viaBearer) setSessionCookie(c, sid);
      }
    }
  }
  await next();
};

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.var.user) return c.json({ error: "กรุณาเข้าสู่ระบบ" }, 401);
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.user?.role !== "admin") return c.json({ error: "สำหรับแอดมินเท่านั้น" }, 403);
  await next();
};

/** สร้างหรืออัปเดตผู้ใช้จากอีเมล; อีเมลใน ADMIN_EMAILS ได้สิทธิ์แอดมิน */
export async function upsertUser(c: Context<AppEnv>, email: string, name: string, avatarUrl: string | null): Promise<User> {
  const normalized = email.trim().toLowerCase();
  const admins = (c.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const role = admins.includes(normalized) ? "admin" : null;
  const existing = await c.env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(normalized).first<User>();
  if (existing) {
    await c.env.DB.prepare("UPDATE users SET name = ?, avatar_url = COALESCE(?, avatar_url), role = COALESCE(?, role) WHERE id = ?")
      .bind(name || existing.name, avatarUrl, role, existing.id)
      .run();
    return { ...existing, name: name || existing.name, role: (role ?? existing.role) as User["role"] };
  }
  const id = newId();
  await c.env.DB.prepare("INSERT INTO users (id, email, name, avatar_url, role, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, normalized, name, avatarUrl, role ?? "customer", now())
    .run();
  return (await c.env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<User>())!;
}
