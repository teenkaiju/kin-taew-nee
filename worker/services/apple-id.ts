/**
 * ตรวจ identity token ของ Sign in with Apple ที่แอป iOS ส่งมาที่ /api/auth/app/apple
 * Bundle ID ที่รับเป็น aud: APPLE_APP_CLIENT_IDS (คั่นด้วยจุลภาค ไม่ใช่ความลับ) · กุญแจของ Apple แคชเหมือน Google (google-id.ts)
 */
import type { Env } from "../types.ts";
import { checkAppleClaims, verifyRs256, type AppleIdClaims, type Jwk } from "../lib/jwt.ts";
import { now } from "./auth.ts";

const KEYS_URL = "https://appleid.apple.com/auth/keys";
/** Apple ไม่บอกอายุแคชที่แน่นอน: เก็บ 1 ชม. · หา kid ไม่เจอ = โหลดใหม่ 1 ครั้ง */
const DEFAULT_MAX_AGE = 3600;
let cache: { keys: Jwk[]; until: number } | null = null;

export function appleAppAudiences(env: Env): string[] {
  return (env.APPLE_APP_CLIENT_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function appleKeys(force = false): Promise<Jwk[]> {
  if (!force && cache && cache.until > Date.now()) return cache.keys;
  const res = await fetch(KEYS_URL);
  if (!res.ok) throw new Error(`apple keys ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("Cache-Control") ?? "")?.[1] ?? DEFAULT_MAX_AGE);
  cache = { keys: body.keys ?? [], until: Date.now() + Math.min(maxAge || DEFAULT_MAX_AGE, 86400) * 1000 };
  return cache.keys;
}

/** สำหรับเทสต์: ล้างแคชกุญแจ */
export function resetAppleKeyCache() {
  cache = null;
}

/** sha256 ของข้อความแบบ hex ตัวเล็ก (Apple ใส่ค่านี้ของ nonce ดิบไว้ใน claim nonce) */
export async function sha256HexOf(text: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verifyAppleIdToken(
  env: Env,
  identityToken: string,
  rawNonce: string
): Promise<{ ok: true; claims: AppleIdClaims } | { ok: false; error: string }> {
  if (typeof identityToken !== "string" || identityToken.length > 4096) return { ok: false, error: "format" };
  if (typeof rawNonce !== "string" || !rawNonce || rawNonce.length > 256) return { ok: false, error: "nonce" };
  let payload = await verifyRs256(identityToken, await appleKeys());
  // Apple หมุนกุญแจเป็นระยะ: แคชเก่าอาจยังไม่มีกุญแจใหม่
  if (!payload) payload = await verifyRs256(identityToken, await appleKeys(true));
  if (!payload) return { ok: false, error: "signature" };
  return checkAppleClaims(payload, appleAppAudiences(env), now(), await sha256HexOf(rawNonce));
}
