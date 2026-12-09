import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { AppEnv, User } from "../types.ts";

const SESSION_COOKIE = "ktn_sid";
const SESSION_DAYS = 30;

export const now = () => Math.floor(Date.now() / 1000);
export const newId = () => crypto.randomUUID();

export async function createSession(c: Context<AppEnv>, userId: string) {
  const id = newId() + newId().replace(/-/g, "");
  const expires = now() + SESSION_DAYS * 86400;
  await c.env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").bind(id, userId, expires).run();
  setCookie(c, SESSION_COOKIE, id, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession(c: Context<AppEnv>) {
  const sid = getCookie(c, SESSION_COOKIE);
  if (sid) await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
}

/** โหลดผู้ใช้จาก cookie (ถ้ามี) ใส่ไว้ใน c.var.user */
export const loadUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const sid = getCookie(c, SESSION_COOKIE);
  c.set("user", null);
  if (sid) {
    const user = await c.env.DB.prepare(
      "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?"
    )
      .bind(sid, now())
      .first<User>();
    if (user && !user.suspended_at) c.set("user", user);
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
