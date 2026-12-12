import type { Env } from "../types.ts";

const now = () => Math.floor(Date.now() / 1000);

/**
 * สิทธิ์แอดมิน มีสองแหล่ง
 * 1) ADMIN_EMAILS (secret ใน Cloudflare) = แอดมินหลักของเจ้าของเว็บ ถอดจากหน้าเว็บไม่ได้ (ทางสำรองเผื่อหน้าเว็บมีปัญหา)
 * 2) ตาราง admin_grants = แอดมินที่ให้จากหน้า "สิทธิ์แอดมิน" (ให้/ถอดได้จากหน้าเว็บ)
 * users.role = 'admin' คือสิทธิ์ที่ใช้งานจริง (อัปเดตตอนให้/ถอด และตอนเข้าสู่ระบบ)
 */

export const normEmail = (s: string) => s.trim().toLowerCase();

export const ownerAdmins = (env: Pick<Env, "ADMIN_EMAILS">) => (env.ADMIN_EMAILS || "").split(",").map(normEmail).filter(Boolean);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** อีเมลที่เป็นแอดมินไม่ได้: บัญชีทดลอง และบัญชีที่ลบแล้ว (.invalid) */
const blocked = (email: string) => email.endsWith("@demo.kintaewnee") || email.endsWith(".invalid");

/** อีเมลนี้ควรได้สิทธิ์แอดมินตอนเข้าสู่ระบบไหม */
export async function shouldBeAdmin(env: Pick<Env, "ADMIN_EMAILS" | "DB">, email: string): Promise<boolean> {
  const e = normEmail(email);
  if (blocked(e)) return false;
  if (ownerAdmins(env).includes(e)) return true;
  const g = await env.DB.prepare("SELECT 1 AS ok FROM admin_grants WHERE email = ?").bind(e).first();
  return Boolean(g);
}

export type AdminEntry = {
  email: string;
  /** owner = อยู่ใน ADMIN_EMAILS (ถอดจากหน้าเว็บไม่ได้) · granted = ให้จากหน้าเว็บ · existing = เป็นแอดมินในระบบอยู่แล้ว */
  source: "owner" | "granted" | "existing";
  user_id: string | null;
  name: string | null;
  avatar_url: string | null;
  /** เคยเข้าสู่ระบบแล้ว (มีบัญชี) */
  signed_up: boolean;
  granted_at: number | null;
  granted_by_name: string | null;
};

type UserRow = { id: string; email: string; name: string; avatar_url: string | null; role: string; is_demo: number | null };

export async function listAdmins(env: Pick<Env, "ADMIN_EMAILS" | "DB">): Promise<AdminEntry[]> {
  const owners = ownerAdmins(env);
  const { results: grants } = await env.DB.prepare(
    "SELECT g.email, g.granted_at, u.name AS granted_by_name FROM admin_grants g LEFT JOIN users u ON u.id = g.granted_by ORDER BY g.granted_at"
  ).all<{ email: string; granted_at: number; granted_by_name: string | null }>();
  const emails = [...new Set([...owners, ...grants.map((g) => g.email)])];
  const { results: users } = await env.DB.prepare(
    `SELECT id, email, name, avatar_url, role, is_demo FROM users
     WHERE (role = 'admin' AND COALESCE(is_demo, 0) = 0)${emails.length ? ` OR email IN (${emails.map(() => "?").join(",")})` : ""}`
  )
    .bind(...emails)
    .all<UserRow>();
  const byEmail = new Map(users.map((u) => [u.email, u]));
  const grantBy = new Map(grants.map((g) => [g.email, g]));
  const out: AdminEntry[] = [];
  const add = (email: string, source: AdminEntry["source"]) => {
    if (out.some((x) => x.email === email)) return;
    const u = byEmail.get(email);
    const g = grantBy.get(email);
    out.push({
      email,
      source,
      user_id: u?.id ?? null,
      name: u?.name || null,
      avatar_url: u?.avatar_url ?? null,
      signed_up: Boolean(u),
      granted_at: g?.granted_at ?? null,
      granted_by_name: g?.granted_by_name ?? null,
    });
  };
  owners.filter((e) => !blocked(e)).forEach((e) => add(e, "owner"));
  grants.forEach((g) => add(g.email, "granted"));
  users.filter((u) => u.role === "admin" && !u.is_demo).forEach((u) => add(u.email, "existing"));
  return out;
}

export type RoleError = { error: string; status: 400 | 403 | 404 | 409 };

/** ตรวจอีเมลก่อนให้สิทธิ์ (ใช้ทั้งขั้นตรวจและขั้นยืนยัน) */
export async function checkGrant(
  env: Pick<Env, "ADMIN_EMAILS" | "DB">,
  raw: string
): Promise<RoleError | { email: string; user: { id: string; name: string; avatar_url: string | null; created_at: number } | null }> {
  const email = normEmail(raw ?? "");
  if (!EMAIL_RE.test(email) || email.length > 200) return { error: "อีเมลไม่ถูกต้อง", status: 400 };
  if (blocked(email)) return { error: "บัญชีนี้เป็นแอดมินไม่ได้", status: 400 };
  if ((await listAdmins(env)).some((a) => a.email === email)) return { error: "อีเมลนี้เป็นแอดมินอยู่แล้ว", status: 409 };
  const u = await env.DB.prepare("SELECT id, name, avatar_url, created_at, suspended_at, is_demo FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: string; name: string; avatar_url: string | null; created_at: number; suspended_at: number | null; is_demo: number | null }>();
  if (u?.is_demo) return { error: "บัญชีนี้เป็นแอดมินไม่ได้", status: 400 };
  if (u?.suspended_at) return { error: "บัญชีนี้ถูกระงับอยู่ ยกเลิกระงับก่อนจึงให้สิทธิ์ได้", status: 409 };
  return { email, user: u ? { id: u.id, name: u.name, avatar_url: u.avatar_url, created_at: u.created_at } : null };
}

/** ให้สิทธิ์แอดมิน: บันทึกใน admin_grants และตั้ง role ทันทีถ้ามีบัญชีอยู่แล้ว */
export async function grantAdmin(env: Pick<Env, "ADMIN_EMAILS" | "DB">, actorId: string, raw: string) {
  const r = await checkGrant(env, raw);
  if ("error" in r) return r;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO admin_grants (email, granted_by, granted_at) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING").bind(r.email, actorId, now()),
    env.DB.prepare("UPDATE users SET role = 'admin' WHERE email = ? AND COALESCE(is_demo, 0) = 0").bind(r.email),
  ]);
  return r;
}

/** ถอดสิทธิ์แอดมิน: ถอดแอดมินหลัก (ADMIN_EMAILS) ตัวเอง หรือแอดมินคนสุดท้ายไม่ได้ */
export async function revokeAdmin(
  env: Pick<Env, "ADMIN_EMAILS" | "DB">,
  actor: { id: string; email: string },
  raw: string
): Promise<RoleError | { email: string; user_id: string | null }> {
  const email = normEmail(raw ?? "");
  const admins = await listAdmins(env);
  const target = admins.find((a) => a.email === email);
  if (!target) return { error: "อีเมลนี้ไม่ได้เป็นแอดมิน", status: 404 };
  if (target.source === "owner") return { error: "แอดมินหลักของเจ้าของเว็บ ถอดจากหน้านี้ไม่ได้", status: 403 };
  if (email === normEmail(actor.email)) return { error: "ถอดสิทธิ์ของตัวเองไม่ได้", status: 409 };
  if (admins.length <= 1) return { error: "ต้องมีแอดมินอย่างน้อย 1 คน", status: 409 };
  await env.DB.batch([
    env.DB.prepare("DELETE FROM admin_grants WHERE email = ?").bind(email),
    env.DB.prepare("UPDATE users SET role = 'customer' WHERE email = ?").bind(email),
  ]);
  return { email, user_id: target.user_id };
}
