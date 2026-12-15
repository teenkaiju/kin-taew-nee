import type { Env } from "../types.ts";
import { APP_PLATFORMS, appVersionKeys, parseAppVersions, type AppVersions } from "../../shared/app-version.ts";

const KEYS = APP_PLATFORMS.flatMap((p) => Object.values(appVersionKeys(p)));

/** เวอร์ชันขั้นต่ำของแอป + ลิงก์สโตร์ (ดู shared/app-version.ts) */
export async function readAppVersions(env: Env): Promise<AppVersions> {
  const { results } = await env.DB.prepare(`SELECT key, value FROM platform_settings WHERE key IN (${KEYS.map(() => "?").join(",")})`)
    .bind(...KEYS)
    .all<{ key: string; value: string }>();
  return parseAppVersions(Object.fromEntries(results.map((r) => [r.key, r.value])));
}

export async function saveAppVersions(env: Env, v: AppVersions) {
  const put = (k: string, val: string) =>
    env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, val);
  await env.DB.batch(
    APP_PLATFORMS.flatMap((p) => {
      const k = appVersionKeys(p);
      return [put(k.min, v[p].min_version), put(k.store, v[p].store_url)];
    })
  );
}
