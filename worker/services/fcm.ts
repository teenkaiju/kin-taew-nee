import type { Env } from "../types.ts";

/** แจ้งเตือนแอป Android ผ่าน Firebase Cloud Messaging (HTTP v1)
 *  เปิดเมื่อตั้ง secret FCM_SERVICE_ACCOUNT = JSON ของ service account (Firebase → Project settings → Service accounts)
 *  ไม่ตั้ง = ไม่ทำอะไร · ไม่ throw (แจ้งเตือนพลาดต้องไม่ทำให้งานหลักพัง) */

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

let cached: { token: string; until: number; email: string } | null = null;

function account(env: Env): ServiceAccount | null {
  if (!env.FCM_SERVICE_ACCOUNT) return null;
  try {
    const a = JSON.parse(env.FCM_SERVICE_ACCOUNT) as ServiceAccount;
    return a.project_id && a.client_email && a.private_key ? a : null;
  } catch {
    return null;
  }
}

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = "";
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** ขอ access token จาก Google ด้วย JWT ที่เซ็นด้วยกุญแจของ service account (แคชไว้จนใกล้หมดอายุ) */
async function accessToken(a: ServiceAccount): Promise<string> {
  const t = Math.floor(Date.now() / 1000);
  if (cached && cached.email === a.client_email && cached.until > t + 60) return cached.token;
  const pem = a.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: a.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: t,
      exp: t + 3600,
    })
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new Error(`fcm oauth ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, until: t + j.expires_in, email: a.client_email };
  return j.access_token;
}

export const fcmConfigured = (env: Env) => account(env) !== null;

/** ส่งแจ้งเตือนไปทุกเครื่อง Android ของผู้ใช้ · token ที่ FCM บอกว่าใช้ไม่ได้แล้ว = ลบทิ้ง */
export async function sendFcmToUser(env: Env, userId: string, msg: { title: string; body: string; url: string }): Promise<void> {
  const a = account(env);
  if (!a) return;
  try {
    const { results } = await env.DB.prepare("SELECT token FROM fcm_tokens WHERE user_id = ?").bind(userId).all<{ token: string }>();
    if (!results.length) return;
    const bearer = await accessToken(a);
    const gone: string[] = [];
    await Promise.all(
      results.map(async ({ token }) => {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
          method: "POST",
          headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
          body: JSON.stringify({
            message: { token, data: { title: msg.title, body: msg.body, url: msg.url }, android: { priority: "high" } },
          }),
        }).catch(() => null);
        if (res && (res.status === 404 || res.status === 400)) {
          const err = await res.text().catch(() => "");
          if (res.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(err)) gone.push(token);
        }
      })
    );
    if (gone.length)
      await env.DB.prepare(`DELETE FROM fcm_tokens WHERE token IN (${gone.map(() => "?").join(",")})`)
        .bind(...gone)
        .run();
  } catch (e) {
    console.error("fcm failed", e);
  }
}
