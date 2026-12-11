/**
 * ตรวจ ID token ของ Google ที่แอป Android/iOS ได้จาก Google Sign-In แล้วส่งมาที่ /api/auth/app/google
 * Client ID ที่รับ: GOOGLE_CLIENT_ID (เว็บ — Android ใช้เป็น serverClientId ได้) + GOOGLE_APP_CLIENT_IDS (Android/iOS)
 */
import type { Env } from "../types.ts";
import { checkGoogleClaims, verifyRs256, type GoogleIdClaims, type Jwk } from "../lib/jwt.ts";
import { now } from "./auth.ts";

const CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
let certs: { keys: Jwk[]; until: number } | null = null;

export function googleAppAudiences(env: Env): string[] {
  return [env.GOOGLE_CLIENT_ID ?? "", ...(env.GOOGLE_APP_CLIENT_IDS ?? "").split(",")].map((s) => s.trim()).filter(Boolean);
}

/** กุญแจสาธารณะของ Google (แคชตาม Cache-Control · หา kid ไม่เจอ = โหลดใหม่ 1 ครั้ง) */
async function googleKeys(force = false): Promise<Jwk[]> {
  if (!force && certs && certs.until > Date.now()) return certs.keys;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error(`google certs ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("Cache-Control") ?? "")?.[1] ?? 3600);
  certs = { keys: body.keys ?? [], until: Date.now() + Math.min(maxAge, 86400) * 1000 };
  return certs.keys;
}

/** สำหรับเทสต์: ล้างแคชกุญแจ */
export function resetGoogleKeyCache() {
  certs = null;
}

export async function verifyGoogleIdToken(
  env: Env,
  idToken: string,
  nonce?: string
): Promise<{ ok: true; claims: GoogleIdClaims } | { ok: false; error: string }> {
  if (typeof idToken !== "string" || idToken.length > 4096) return { ok: false, error: "format" };
  let payload = await verifyRs256(idToken, await googleKeys());
  // Google เปลี่ยนกุญแจเป็นระยะ: แคชเก่าอาจยังไม่มีกุญแจใหม่
  if (!payload) payload = await verifyRs256(idToken, await googleKeys(true));
  if (!payload) return { ok: false, error: "signature" };
  return checkGoogleClaims(payload, googleAppAudiences(env), now(), nonce);
}
