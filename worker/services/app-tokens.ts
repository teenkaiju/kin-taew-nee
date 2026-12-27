/**
 * ล็อกอินของแอปมือถือ (แอปสโตร) — ใช้คู่กับคุกกี้ของเว็บ ไม่แทนกัน (ดู docs/APP-API.md)
 *
 * - access token: อายุ 1 ชม. ส่งเป็น `Authorization: Bearer` ทุกคำขอ · เก็บเป็นแถวใน sessions (มี grant_id) ไม่ต่ออายุเอง
 * - refresh token: ไม่หมดอายุในทางปฏิบัติ (10 ปีนับจากการต่ออายุครั้งล่าสุด · เจ้าของสั่ง 28 ธ.ค. 2569: แอปล็อกอินค้างไว้ตลอด) · ใช้ขอคู่ใหม่ที่ /api/auth/app/refresh · หมุนทุกครั้ง
 * - 1 grant = 1 เครื่อง (แถวใน app_grants) · ออกจากระบบ/ยกเลิกเครื่อง = ลบ grant + access token ของเครื่องนั้น
 * - ใช้ refresh token เก่าซ้ำ (ถูกขโมยหรือคัดลอกไป) → ยกเลิกเครื่องนั้นทันที ต้องเข้าสู่ระบบใหม่
 * - เก็บแค่แฮช SHA-256 ของทั้งสอง token: ฐานข้อมูลรั่วก็เอาไปใช้ไม่ได้
 */
import type { Env, LoginVia } from "../types.ts";
import { newId, now, sessionHash } from "./auth.ts";
import { demoEnabled } from "./demo.ts";

export const ACCESS_TTL_SEC = 3600;
export const REFRESH_DAYS = 3650;
/** session ทดลองอายุสั้นและไม่ต่ออายุ (เหมือนเว็บ) */
export const DEMO_TTL_SEC = 12 * 3600;
/** ต่ออายุซ้อนกันภายในเวลานี้ (เช่น แอปส่งซ้ำ 2 ครั้ง) = ไม่ยกเลิกเครื่อง ตอบ 409 ให้แอปใช้ token ล่าสุดที่เก็บไว้ */
export const REFRESH_GRACE_SEC = 10;

export type AppVia = Exclude<LoginVia, null | "suspended">;
export type DeviceInfo = { device_name?: unknown; platform?: unknown };
export type TokenPair = {
  token_type: "Bearer";
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_in: number;
  grant_id: string;
  /** ชื่อเดิมของ access token (แอปรุ่นแรกที่ใช้ { token }) */
  token: string;
};
export type RefreshResult =
  | { ok: true; pair: TokenPair; user_id: string }
  | { ok: false; status: 401 | 403 | 409; code: "invalid_grant" | "reused" | "suspended" | "refresh_in_progress"; error: string };

const PLATFORMS = new Set(["android", "ios", "web", "other"]);

/** token สุ่ม 256 บิต อ่านง่ายว่าเป็นของอะไร (ktn_at_ = ใช้งาน, ktn_rt_ = ต่ออายุ) */
function randomToken(prefix: string): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  let bin = "";
  for (const x of b) bin += String.fromCharCode(x);
  return prefix + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const refreshHash = async (token: string) => "r" + (await sessionHash(token)).slice(1);

export function cleanDevice(info: DeviceInfo): { device_name: string | null; platform: string | null } {
  const name =
    typeof info.device_name === "string"
      ? info.device_name
          .replace(/[\u0000-\u001f]/g, "")
          .trim()
          .slice(0, 60)
      : "";
  const platform = typeof info.platform === "string" && PLATFORMS.has(info.platform) ? info.platform : null;
  return { device_name: name || null, platform };
}

function grantTtl(via: AppVia) {
  return via === "demo" ? DEMO_TTL_SEC : REFRESH_DAYS * 86400;
}

/** access token ใหม่ของ grant (แทนตัวเดิมทั้งหมดของเครื่องนั้น) */
async function accessStatements(env: Env, grantId: string, userId: string, via: AppVia, grantExpires: number) {
  const access = randomToken("ktn_at_");
  const expires = Math.min(now() + ACCESS_TTL_SEC, grantExpires);
  return {
    access,
    expiresIn: expires - now(),
    stmts: [
      env.DB.prepare("DELETE FROM sessions WHERE grant_id = ?").bind(grantId),
      env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at, via, grant_id) VALUES (?, ?, ?, ?, ?)").bind(
        await sessionHash(access),
        userId,
        expires,
        via,
        grantId
      ),
    ],
  };
}

/** เข้าสู่ระบบสำเร็จจากแอป → สร้าง grant ของเครื่องนี้ + คู่ token */
export async function issueAppTokens(env: Env, userId: string, via: AppVia, device: DeviceInfo = {}): Promise<TokenPair> {
  const t = now();
  const grantId = newId();
  const refresh = randomToken("ktn_rt_");
  const grantExpires = t + grantTtl(via);
  const { device_name, platform } = cleanDevice(device);
  const a = await accessStatements(env, grantId, userId, via, grantExpires);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO app_grants (id, user_id, via, refresh_hash, device_name, platform, created_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(grantId, userId, via, await refreshHash(refresh), device_name, platform, t, t, grantExpires),
    ...a.stmts,
  ]);
  return pair(a.access, a.expiresIn, refresh, grantExpires - t, grantId);
}

function pair(access: string, expiresIn: number, refresh: string, refreshIn: number, grantId: string): TokenPair {
  return {
    token_type: "Bearer",
    access_token: access,
    expires_in: expiresIn,
    refresh_token: refresh,
    refresh_expires_in: refreshIn,
    grant_id: grantId,
    token: access,
  };
}

type GrantRow = { id: string; user_id: string; via: AppVia; expires_at: number; rotated_at: number | null };

const INVALID = { ok: false, status: 401, code: "invalid_grant", error: "เข้าสู่ระบบใหม่อีกครั้ง" } as const;

/** ขอคู่ token ใหม่ด้วย refresh token (หมุนทุกครั้ง) */
export async function refreshAppTokens(env: Env, refreshToken: string): Promise<RefreshResult> {
  if (typeof refreshToken !== "string" || !refreshToken.startsWith("ktn_rt_") || refreshToken.length > 200) return INVALID;
  const t = now();
  const h = await refreshHash(refreshToken);
  const grant = await env.DB.prepare("SELECT id, user_id, via, expires_at, rotated_at FROM app_grants WHERE refresh_hash = ?").bind(h).first<GrantRow>();
  if (!grant) {
    // token ที่ถูกหมุนไปแล้ว: ซ้อนกันในไม่กี่วินาที = แอปส่งซ้ำ · นานกว่านั้น = มีคนอื่นถือ token เดิม → ยกเลิกเครื่องนั้น
    const old = await env.DB.prepare("SELECT id, rotated_at FROM app_grants WHERE prev_refresh_hash = ?")
      .bind(h)
      .first<{ id: string; rotated_at: number | null }>();
    if (!old) return INVALID;
    if (old.rotated_at && t - old.rotated_at <= REFRESH_GRACE_SEC)
      return { ok: false, status: 409, code: "refresh_in_progress", error: "กำลังต่ออายุอยู่ ใช้ token ล่าสุดที่ได้รับ" };
    await revokeGrant(env, old.id);
    return { ok: false, status: 401, code: "reused", error: "เพื่อความปลอดภัย กรุณาเข้าสู่ระบบใหม่" };
  }
  if (grant.expires_at <= t) {
    await revokeGrant(env, grant.id);
    return INVALID;
  }
  const user = await env.DB.prepare("SELECT suspended_at, deleted_at FROM users WHERE id = ?")
    .bind(grant.user_id)
    .first<{ suspended_at: number | null; deleted_at: number | null }>();
  if (!user || user.deleted_at) {
    await revokeGrant(env, grant.id);
    return INVALID;
  }
  if (user.suspended_at) {
    await revokeGrant(env, grant.id);
    return { ok: false, status: 403, code: "suspended", error: "บัญชีนี้ถูกระงับ" };
  }
  if (grant.via === "demo" && !demoEnabled(env)) {
    await revokeGrant(env, grant.id);
    return INVALID;
  }
  const refresh = randomToken("ktn_rt_");
  // ทดลอง: ไม่ต่ออายุ · อื่น ๆ: ต่ออายุนับจากตอนนี้ (ใช้งานอยู่เรื่อย ๆ = ไม่หลุด)
  const grantExpires = grant.via === "demo" ? grant.expires_at : t + grantTtl(grant.via);
  const a = await accessStatements(env, grant.id, grant.user_id, grant.via, grantExpires);
  // UPDATE มีเงื่อนไข refresh_hash = h: สองคำขอแข่งกัน มีแค่อันเดียวที่หมุนได้ (อีกอันได้ 409)
  const [upd] = await env.DB.batch([
    env.DB.prepare(
      "UPDATE app_grants SET refresh_hash = ?, prev_refresh_hash = ?, rotated_at = ?, last_used_at = ?, expires_at = ? WHERE id = ? AND refresh_hash = ?"
    ).bind(await refreshHash(refresh), h, t, t, grantExpires, grant.id, h),
  ]);
  if (upd.meta.changes !== 1) return { ok: false, status: 409, code: "refresh_in_progress", error: "กำลังต่ออายุอยู่ ใช้ token ล่าสุดที่ได้รับ" };
  await env.DB.batch(a.stmts);
  return { ok: true, pair: pair(a.access, a.expiresIn, refresh, grantExpires - t, grant.id), user_id: grant.user_id };
}

/** grant ของ refresh token นี้ (ตัวปัจจุบันเท่านั้น) */
export async function grantOfRefresh(env: Env, refreshToken: string): Promise<{ id: string; user_id: string } | null> {
  if (typeof refreshToken !== "string" || !refreshToken.startsWith("ktn_rt_")) return null;
  return env.DB.prepare("SELECT id, user_id FROM app_grants WHERE refresh_hash = ?")
    .bind(await refreshHash(refreshToken))
    .first<{ id: string; user_id: string }>();
}

/** ยกเลิกเครื่อง: ลบ grant และ access token ทั้งหมดของเครื่องนั้น · ใส่ userId = ต้องเป็นของผู้ใช้คนนั้นเท่านั้น */
export async function revokeGrant(env: Env, grantId: string, userId?: string): Promise<boolean> {
  const own = userId ? " AND user_id = ?" : "";
  const args = userId ? [grantId, userId] : [grantId];
  const [del] = await env.DB.batch([
    env.DB.prepare(`DELETE FROM app_grants WHERE id = ?${own}`).bind(...args),
    env.DB.prepare(`DELETE FROM sessions WHERE grant_id = ?${userId ? " AND user_id = ?" : ""}`).bind(...args),
  ]);
  return del.meta.changes > 0;
}

export type DeviceRow = {
  id: string;
  device_name: string | null;
  platform: string | null;
  via: string;
  created_at: number;
  last_used_at: number;
  expires_at: number;
};

/** เครื่องที่เข้าสู่ระบบอยู่ (แอป) ของผู้ใช้ ใหม่สุดก่อน */
export async function listGrants(env: Env, userId: string): Promise<DeviceRow[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, device_name, platform, via, created_at, last_used_at, expires_at FROM app_grants WHERE user_id = ? AND expires_at > ? ORDER BY last_used_at DESC LIMIT 50"
  )
    .bind(userId, now())
    .all<DeviceRow>();
  return results;
}

/** ลบ grant ที่หมดอายุ (cron รายวัน) */
export function expiredGrantStatements(env: Env, t: number) {
  return [
    env.DB.prepare("DELETE FROM sessions WHERE grant_id IS NOT NULL AND expires_at < ?").bind(t),
    env.DB.prepare("DELETE FROM app_grants WHERE expires_at < ?").bind(t),
  ];
}
