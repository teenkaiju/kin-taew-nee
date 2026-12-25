/**
 * ตรวจ JWT แบบ RS256 (ID token ของ Google จากแอป Android/iOS) ด้วย Web Crypto
 * ไม่มี dependency · แยกจาก fetch เพื่อทดสอบได้ (ส่งกุญแจเข้ามาเอง)
 */

export type Jwk = JsonWebKey & { kid?: string; alg?: string };
export type JwtParts = { header: { alg?: string; kid?: string; typ?: string }; payload: Record<string, unknown>; signingInput: string; signature: Uint8Array };

export function b64urlDecode(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function b64urlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** แยก JWT เป็นส่วน ๆ (ยังไม่ตรวจลายเซ็น) · รูปแบบผิด = null */
export function decodeJwt(token: string): JwtParts | null {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return null;
  try {
    const dec = (p: string) => JSON.parse(new TextDecoder().decode(b64urlDecode(p)));
    const header = dec(parts[0]);
    const payload = dec(parts[1]);
    if (!header || typeof header !== "object" || !payload || typeof payload !== "object") return null;
    return { header, payload, signingInput: `${parts[0]}.${parts[1]}`, signature: b64urlDecode(parts[2]) };
  } catch {
    return null;
  }
}

/** ตรวจลายเซ็น RS256 กับกุญแจชุดที่ให้มา (เลือกตาม kid) · ผ่าน = คืน payload */
export async function verifyRs256(token: string, keys: Jwk[]): Promise<Record<string, unknown> | null> {
  const jwt = decodeJwt(token);
  if (!jwt || jwt.header.alg !== "RS256") return null;
  const candidates = keys.filter((k) => k.kty === "RSA" && (!jwt.header.kid || k.kid === jwt.header.kid));
  for (const jwk of candidates) {
    try {
      const { kid: _kid, alg: _alg, use: _use, ...material } = jwk as Jwk & { use?: string };
      const key = await crypto.subtle.importKey("jwk", { ...material, ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
      const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, jwt.signature as BufferSource, new TextEncoder().encode(jwt.signingInput));
      if (ok) return jwt.payload;
    } catch {
      // กุญแจใช้ไม่ได้ → ลองอันถัดไป
    }
  }
  return null;
}

export type GoogleIdClaims = { sub: string; email: string; name: string; picture: string | null };

const GOOGLE_ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);
/** เผื่อนาฬิกาเครื่องคลาดเคลื่อน */
const SKEW_SEC = 120;

/**
 * ตรวจเนื้อหา ID token ของ Google หลังลายเซ็นผ่านแล้ว
 * aud ต้องเป็น Client ID ของเรา (เว็บ / Android / iOS) · ยังไม่หมดอายุ · อีเมลยืนยันแล้ว · nonce ตรง (ถ้าแอปส่งมา)
 */
export function checkGoogleClaims(
  p: Record<string, unknown>,
  audiences: string[],
  nowSec: number,
  nonce?: string
): { ok: true; claims: GoogleIdClaims } | { ok: false; error: string } {
  if (!GOOGLE_ISSUERS.has(String(p.iss))) return { ok: false, error: "iss" };
  const aud = Array.isArray(p.aud) ? p.aud.map(String) : [String(p.aud)];
  if (!aud.some((a) => audiences.includes(a))) return { ok: false, error: "aud" };
  if (typeof p.exp !== "number" || p.exp + SKEW_SEC < nowSec) return { ok: false, error: "expired" };
  if (typeof p.iat === "number" && p.iat - SKEW_SEC > nowSec) return { ok: false, error: "iat" };
  if (nonce !== undefined && p.nonce !== nonce) return { ok: false, error: "nonce" };
  if (typeof p.sub !== "string" || !p.sub) return { ok: false, error: "sub" };
  if (typeof p.email !== "string" || !p.email) return { ok: false, error: "email" };
  if (p.email_verified !== true && p.email_verified !== "true") return { ok: false, error: "email" };
  return {
    ok: true,
    claims: { sub: p.sub, email: p.email, name: typeof p.name === "string" ? p.name : "", picture: typeof p.picture === "string" ? p.picture : null },
  };
}

/** aud = Bundle ID ของแอปที่ล็อกอินเข้ามา (ลูกค้าหรือร้านค้า) */
export type AppleIdClaims = { sub: string; email: string | null; is_private_email: boolean; aud: string };

const APPLE_ISSUER = "https://appleid.apple.com";
const truthy = (v: unknown) => v === true || v === "true";

/**
 * ตรวจเนื้อหา identity token ของ Sign in with Apple หลังลายเซ็นผ่านแล้ว
 * aud ต้องเป็น Bundle ID ของแอปเรา · ยังไม่หมดอายุ · nonce บังคับ: Apple ใส่ค่าที่แอปตั้งในคำขอ
 * (แอปตั้ง sha256 ของ nonce ดิบแบบ hex แล้วส่ง nonce ดิบมาที่เรา → เทียบ claim กับ nonceHash ที่คำนวณจาก nonce ดิบ)
 * อีเมลมีเฉพาะบางครั้ง (อาจเป็นอีเมลส่งต่อของ Apple) · ใช้เฉพาะที่ยืนยันแล้ว
 */
export function checkAppleClaims(
  p: Record<string, unknown>,
  audiences: string[],
  nowSec: number,
  nonceHash: string
): { ok: true; claims: AppleIdClaims } | { ok: false; error: string } {
  if (p.iss !== APPLE_ISSUER) return { ok: false, error: "iss" };
  const aud = Array.isArray(p.aud) ? p.aud.map(String) : [String(p.aud)];
  const app = aud.find((a) => audiences.includes(a));
  if (!app) return { ok: false, error: "aud" };
  if (typeof p.exp !== "number" || p.exp + SKEW_SEC < nowSec) return { ok: false, error: "expired" };
  if (typeof p.iat === "number" && p.iat - SKEW_SEC > nowSec) return { ok: false, error: "iat" };
  if (typeof p.nonce !== "string" || !nonceHash || p.nonce.toLowerCase() !== nonceHash.toLowerCase()) return { ok: false, error: "nonce" };
  if (typeof p.sub !== "string" || !p.sub || p.sub.length > 255) return { ok: false, error: "sub" };
  const email = typeof p.email === "string" && p.email && truthy(p.email_verified) ? p.email : null;
  return { ok: true, claims: { sub: p.sub, email, is_private_email: truthy(p.is_private_email), aud: app } };
}
