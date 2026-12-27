import type { Env } from "../types.ts";
import { APP_PLATFORMS, appVersionKeys, parseAppVersions, type AppVersions, type MinVersionApp } from "../../shared/app-version.ts";

const keys = (app: MinVersionApp) => APP_PLATFORMS.flatMap((p) => Object.values(appVersionKeys(p, app)));

/** เวอร์ชันขั้นต่ำของแอป + ลิงก์สโตร์ (ดู shared/app-version.ts) */
export async function readAppVersions(env: Env, app: MinVersionApp = "customer"): Promise<AppVersions> {
  const k = keys(app);
  const { results } = await env.DB.prepare(`SELECT key, value FROM platform_settings WHERE key IN (${k.map(() => "?").join(",")})`)
    .bind(...k)
    .all<{ key: string; value: string }>();
  return parseAppVersions(Object.fromEntries(results.map((r) => [r.key, r.value])), app);
}

export async function saveAppVersions(env: Env, v: AppVersions, app: MinVersionApp = "customer") {
  const put = (k: string, val: string) =>
    env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, val);
  await env.DB.batch(
    APP_PLATFORMS.flatMap((p) => {
      const k = appVersionKeys(p, app);
      return [put(k.min, v[p].min_version), put(k.store, v[p].store_url), put(k.latest, v[p].latest_version), put(k.notes, v[p].notes)];
    })
  );
}
