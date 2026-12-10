/**
 * Web Push แบบไม่แนบข้อมูล (RFC 8292 VAPID) — ไม่ต้องเข้ารหัสเนื้อหา
 * service worker รับสัญญาณแล้วไปดึงข้อความจาก /api/push/inbox เอง
 */

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const textB64url = (s: string) => b64url(new TextEncoder().encode(s));

let cachedKey: { jwk: string; key: CryptoKey } | null = null;

async function signingKey(privateJwk: string): Promise<CryptoKey> {
  if (cachedKey?.jwk === privateJwk) return cachedKey.key;
  const key = await crypto.subtle.importKey("jwk", JSON.parse(privateJwk), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  cachedKey = { jwk: privateJwk, key };
  return key;
}

/** JWT ES256 สำหรับ origin ของ push service (อายุ 12 ชม.) */
export async function vapidJwt(privateJwk: string, audience: string, subject: string, nowSec: number): Promise<string> {
  const header = textB64url(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const payload = textB64url(JSON.stringify({ aud: audience, exp: nowSec + 12 * 3600, sub: subject }));
  const data = `${header}.${payload}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await signingKey(privateJwk), new TextEncoder().encode(data));
  return `${data}.${b64url(sig)}`;
}

export type PushResult = "ok" | "gone" | "error";

/** ส่งสัญญาณ push หนึ่งครั้ง — "gone" = เครื่องนั้นยกเลิกแล้ว ให้ลบ subscription */
export async function sendTickle(
  endpoint: string,
  keys: { publicKey: string; privateJwk: string; subject: string },
  nowSec: number,
  urgency: "normal" | "high" = "high"
): Promise<PushResult> {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return "gone";
  }
  if (url.protocol !== "https:") return "gone";
  const jwt = await vapidJwt(keys.privateJwk, url.origin, keys.subject, nowSec);
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `vapid t=${jwt}, k=${keys.publicKey}`, TTL: "3600", Urgency: urgency, "Content-Length": "0" },
  });
  if (res.status === 404 || res.status === 410) return "gone";
  return res.ok ? "ok" : "error";
}
