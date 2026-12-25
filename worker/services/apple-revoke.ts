/**
 * ยกเลิกสิทธิ์ Sign in with Apple ตอนลบบัญชี (App Store 5.1.1(v) + TN3194)
 * แอปส่ง authorization code มาพร้อม identity token → แลกเป็น refresh token เก็บแบบปิดผนึก → ลบบัญชีแล้วส่งไป /auth/revoke
 * ใช้เมื่อตั้งกุญแจครบ 3 ค่าเท่านั้น (APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_KEY_P8 · RUNBOOK) ยังไม่ตั้ง = ข้าม ล็อกอินและลบบัญชีได้ตามปกติ
 */
import type { Env } from "../types.ts";
import { b64urlEncode } from "../lib/jwt.ts";
import { seal, unseal } from "../lib/vault.ts";
import { now } from "./auth.ts";

const APPLE = "https://appleid.apple.com";
const enc = (o: unknown) => b64urlEncode(new TextEncoder().encode(JSON.stringify(o)));

export const appleRevokeReady = (env: Env) => Boolean(env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_KEY_P8);

/** client secret ของ Apple: JWT ES256 อายุ 5 นาที เซ็นด้วยกุญแจ .p8 */
async function clientSecret(env: Env, clientId: string): Promise<string> {
  const der = Uint8Array.from(atob(env.APPLE_KEY_P8!.replace(/-----[^-]+-----|\\n|\s/g, "")), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const t = now();
  const input = `${enc({ alg: "ES256", kid: env.APPLE_KEY_ID })}.${enc({ iss: env.APPLE_TEAM_ID, iat: t, exp: t + 300, aud: APPLE, sub: clientId })}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(input));
  return `${input}.${b64urlEncode(new Uint8Array(sig))}`;
}

async function applePost(env: Env, path: string, clientId: string, form: Record<string, string>): Promise<Response> {
  return fetch(APPLE + path, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: await clientSecret(env, clientId), ...form }),
  });
}

/** แลก authorization code เป็น refresh token แล้วเก็บไว้ (เรียกหลังตอบแอปแล้ว · พลาด = ล็อกอินยังใช้ได้) */
export async function saveAppleGrant(env: Env, userId: string, clientId: string, code: unknown): Promise<void> {
  if (!appleRevokeReady(env) || typeof code !== "string" || !code || code.length > 1024) return;
  try {
    const res = await applePost(env, "/auth/token", clientId, { grant_type: "authorization_code", code });
    const body = (await res.json().catch(() => ({}))) as { refresh_token?: string };
    if (!res.ok || !body.refresh_token) return;
    await env.DB.prepare("UPDATE users SET apple_refresh = ?, apple_client = ? WHERE id = ? AND deleted_at IS NULL")
      .bind(await seal(env, body.refresh_token), clientId, userId)
      .run();
  } catch (e) {
    console.error("apple token", e instanceof Error ? e.message : e);
  }
}

/** อ่านสิทธิ์ Apple ก่อนลบบัญชี (หลังลบค่าถูกล้างแล้ว) */
export async function appleGrantOf(env: Env, userId: string): Promise<{ token: string; client: string } | null> {
  if (!appleRevokeReady(env)) return null;
  const u = await env.DB.prepare("SELECT apple_refresh, apple_client FROM users WHERE id = ?")
    .bind(userId)
    .first<{ apple_refresh: string | null; apple_client: string | null }>();
  const token = await unseal(env, u?.apple_refresh).catch(() => null);
  return token && u?.apple_client ? { token, client: u.apple_client } : null;
}

export async function revokeAppleGrant(env: Env, g: { token: string; client: string } | null): Promise<void> {
  if (!g) return;
  try {
    const res = await applePost(env, "/auth/revoke", g.client, { token: g.token, token_type_hint: "refresh_token" });
    if (!res.ok) console.error("apple revoke", res.status);
  } catch (e) {
    console.error("apple revoke", e instanceof Error ? e.message : e);
  }
}
