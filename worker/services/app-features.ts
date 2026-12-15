import type { Env } from "../types.ts";
import { APP_FEATURES, APP_FEATURE_KEYS, parseAppFeatures, type AppFeature, type AppFeatures } from "../../shared/app-features.ts";

/** อ่านซ้ำได้ไม่เกินทุก 30 วิต่อ isolate (แอปเรียก /auth/config ตอนเปิด) */
const TTL_MS = 30_000;
let cached: { at: number; value: AppFeatures } | null = null;

export async function readAppFeatures(env: Env, fresh = false): Promise<AppFeatures> {
  const t = Date.now();
  if (!fresh && cached && t - cached.at < TTL_MS) return cached.value;
  const { results } = await env.DB.prepare(`SELECT key, value FROM platform_settings WHERE key IN (${APP_FEATURE_KEYS.map(() => "?").join(",")})`)
    .bind(...APP_FEATURE_KEYS)
    .all<{ key: string; value: string }>();
  const value = parseAppFeatures(Object.fromEntries(results.map((r) => [r.key, r.value])));
  cached = { at: t, value };
  return value;
}

export async function saveAppFeatures(env: Env, change: Partial<AppFeatures>): Promise<AppFeatures> {
  const entries = Object.entries(change) as [AppFeature, boolean][];
  await env.DB.batch(
    entries.map(([f, on]) =>
      env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(
        APP_FEATURES[f].key,
        on ? "1" : "0"
      )
    )
  );
  return readAppFeatures(env, true);
}
