import type { Env } from "../types.ts";

/** ส่งแจ้งเตือนสดเข้า iPhone ผ่าน Apple Push (ActivityKit)
 *  เปิดเมื่อตั้ง secret ครบ 3 ตัว: APNS_KEY (เนื้อไฟล์ .p8) APNS_KEY_ID APNS_TEAM_ID · ไม่ครบ = ไม่ส่งอะไร
 *  https://developer.apple.com/documentation/activitykit/starting-and-updating-live-activities-with-activitykit-push-notifications */
const TOPIC = "com.kintaewnee.customer.push-type.liveactivity";

export const apnsConfigured = (env: Env) => Boolean(env.APNS_KEY && env.APNS_KEY_ID && env.APNS_TEAM_ID);

let cached: { jwt: string; at: number; key: string } | null = null;

const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};

/** Apple ให้ใช้ token เดิม 20–60 นาที ขอใหม่ถี่กว่านั้นจะถูกปฏิเสธ */
export async function apnsJwt(env: Env, t: number): Promise<string> {
  if (cached && cached.key === env.APNS_KEY && t - cached.at < 40 * 60 && t >= cached.at) return cached.jwt;
  const der = Uint8Array.from(atob(env.APNS_KEY!.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const data = `${b64url(JSON.stringify({ alg: "ES256", kid: env.APNS_KEY_ID }))}.${b64url(JSON.stringify({ iss: env.APNS_TEAM_ID, iat: t }))}`;
  const jwt = `${data}.${b64url(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(data)))}`;
  cached = { jwt, at: t, key: env.APNS_KEY! };
  return jwt;
}

export type LiveAps = {
  timestamp: number;
  event: "update" | "end";
  "content-state": object;
  "dismissal-date"?: number;
  alert?: { title: string; body: string };
};

/** "gone" = การ์ดนั้นปิดไปแล้ว ให้ลบ token */
export async function sendLive(env: Env, token: string, sandbox: boolean, aps: LiveAps): Promise<"ok" | "gone" | "error"> {
  const res = await fetch(`https://${sandbox ? "api.sandbox" : "api"}.push.apple.com/3/device/${token}`, {
    method: "POST",
    headers: {
      authorization: `bearer ${await apnsJwt(env, aps.timestamp)}`,
      "apns-topic": TOPIC,
      "apns-push-type": "liveactivity",
      // 10 = ทันที ใช้เฉพาะเรื่องที่ต้องรู้เลย · 5 = ไม่กินโควตาการอัปเดตของ Apple
      "apns-priority": aps.alert || aps.event === "end" ? "10" : "5",
      "apns-expiration": String(aps.timestamp + 3600),
    },
    body: JSON.stringify({ aps: aps.alert ? { ...aps, alert: { ...aps.alert, sound: "default" } } : aps }),
  }).catch(() => null);
  if (!res) return "error";
  if (res.ok) return "ok";
  const reason = await res.text().catch(() => "");
  if (res.status === 410 || /BadDeviceToken|DeviceTokenNotForTopic|Unregistered|ExpiredToken/.test(reason)) return "gone";
  console.error("apns live", res.status, reason.slice(0, 200));
  return "error";
}
