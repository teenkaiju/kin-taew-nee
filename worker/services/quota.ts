import type { Env } from "../types.ts";
import { QUOTA_MAX, quotaLevel, quotaPct, type QuotaKey, type QuotaUse } from "../../shared/quota.ts";
import { notifyAdmins } from "./admin-alerts.ts";

/** worker บาง ๆ ที่ส่ง /api ต่อผ่าน service binding: คำขอเดียวกันนับที่ worker หลักแล้ว และ Cloudflare ไม่คิดซ้ำ */
const FORWARDERS = ["kin-taew-nee-admin", "kin-taew-nee-shop"];

const QUERY = `query($a:string!,$d:Date!){viewer{accounts(filter:{accountTag:$a}){
  d1AnalyticsAdaptiveGroups(limit:1,filter:{date:$d}){sum{rowsRead rowsWritten}}
  workersInvocationsAdaptive(limit:100,filter:{date:$d}){sum{requests} dimensions{scriptName}}}}}`;

type Answer = {
  data?: {
    viewer?: {
      accounts?: {
        d1AnalyticsAdaptiveGroups?: { sum: { rowsRead: number; rowsWritten: number } }[];
        workersInvocationsAdaptive?: { sum: { requests: number }; dimensions: { scriptName: string } }[];
      }[];
    };
  };
};

export const quotaLinked = (env: Env) => !!(env.CF_ANALYTICS_TOKEN && env.CF_ACCOUNT_ID);

/** โควตารายวันจาก Cloudflare (วันนับตาม UTC = เริ่ม 07:00 เวลาไทย) · ยังไม่ผูกกุญแจหรือถามไม่ได้ = null */
async function dailyUse(env: Env, t: number, ask: typeof fetch): Promise<QuotaUse | null> {
  if (!quotaLinked(env)) return null;
  try {
    const res = await ask("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: QUERY, variables: { a: env.CF_ACCOUNT_ID, d: new Date(t * 1000).toISOString().slice(0, 10) } }),
      signal: AbortSignal.timeout(8000),
    });
    const a = ((await res.json()) as Answer).data?.viewer?.accounts?.[0];
    if (!a) return null;
    const d1 = a.d1AnalyticsAdaptiveGroups?.[0]?.sum;
    return {
      requests: (a.workersInvocationsAdaptive ?? []).reduce((n, w) => n + (FORWARDERS.includes(w.dimensions.scriptName) ? 0 : w.sum.requests), 0),
      reads: d1?.rowsRead ?? 0,
      writes: d1?.rowsWritten ?? 0,
    };
  } catch (e) {
    console.error("quota failed", String(e));
    return null;
  }
}

/** ใช้ไปเท่าไรตอนนี้: ขนาดฐานข้อมูลมากับทุกคำตอบของ D1 อยู่แล้ว ไม่ต้องใช้กุญแจ */
export async function quotaUse(env: Env, t: number, ask: typeof fetch = fetch) {
  const [r, daily] = await Promise.all([env.DB.prepare("SELECT 1").run(), dailyUse(env, t, ask)]);
  return { linked: quotaLinked(env), use: { size: (r.meta as { size_after?: number }).size_after ?? 0, ...daily } as QuotaUse };
}

const NAME: Record<QuotaKey, [string, string]> = {
  size: ["พื้นที่ฐานข้อมูล", "Database storage"],
  requests: ["จำนวนครั้งที่เรียกเซิร์ฟเวอร์วันนี้", "Server requests today"],
  reads: ["การอ่านฐานข้อมูลวันนี้", "Database reads today"],
  writes: ["การเขียนฐานข้อมูลวันนี้", "Database writes today"],
};
const SEEN_KEY = "quota_alerted";

/** cron ชั่วโมงละครั้ง: ถึง 60% หรือ 90% → เตือนแอดมิน ระดับละครั้งต่อวัน (พื้นที่ = ครั้งต่อ 7 วัน) */
export async function warnQuota(env: Env, t: number, ask: typeof fetch = fetch) {
  const { use } = await quotaUse(env, t, ask);
  const hot = (Object.keys(QUOTA_MAX) as QuotaKey[])
    .map((k) => ({ k, level: quotaLevel(k, use[k] ?? 0), pct: Math.floor(quotaPct(k, use[k] ?? 0)) }))
    .filter((x) => x.level > 0);
  if (!hot.length) return { warned: 0 };
  const row = await env.DB.prepare("SELECT value FROM platform_settings WHERE key = ?").bind(SEEN_KEY).first<{ value: string }>();
  let seen: Record<string, string> = {};
  try {
    seen = JSON.parse(row?.value ?? "{}") ?? {};
  } catch {
    // ค่าเสีย = ถือว่ายังไม่เคยเตือน
  }
  const day = Math.floor(t / 86400);
  const round = (k: QuotaKey, level: number) => `${level}@${k === "size" ? Math.floor(day / 7) : day}`;
  const fresh = hot.filter((x) => seen[x.k] !== round(x.k, x.level));
  if (!fresh.length) return { warned: 0 };
  for (const x of fresh) seen[x.k] = round(x.k, x.level);
  await env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(SEEN_KEY, JSON.stringify(seen))
    .run();
  await notifyAdmins(env, "quota", {
    title: ["โควตาฟรีใกล้เต็ม", "Free quota running out"],
    body: [fresh.map((x) => `${NAME[x.k][0]} ${x.pct}%`).join(" · "), fresh.map((x) => `${NAME[x.k][1]} ${x.pct}%`).join(" · ")],
    url: "/admin/system",
  });
  return { warned: fresh.length };
}
