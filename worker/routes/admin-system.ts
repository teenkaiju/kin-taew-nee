import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { cleanMaintenance, liveMaintenance } from "../../shared/maintenance.ts";
import { readMaintenance, saveMaintenance } from "../services/maintenance.ts";
import { funnelDays } from "../services/funnel.ts";
import { FUNNEL_DAYS } from "../../shared/funnel.ts";
import { quotaUse } from "../services/quota.ts";
import { backupRuns } from "../services/backup.ts";
import { MIN_VERSION_APPS, cleanAppVersions, type MinVersionApp } from "../../shared/app-version.ts";
import { readAppVersions, saveAppVersions } from "../services/app-version.ts";

/** แอดมิน: หน้าสถานะระบบ — โหมดปิดปรับปรุง (บันทึกการกระทำผ่าน adminAudit kind = maintenance) */
const admin = new Hono<AppEnv>();
admin.use("*", requireUser, requireAdmin);

admin.get("/maintenance", async (c) => {
  const m = liveMaintenance(await readMaintenance(c.env, true), now());
  const { results: history } = await c.env.DB.prepare(
    `SELECT a.created_at, a.detail, u.name AS admin_name FROM admin_audit a LEFT JOIN users u ON u.id = a.admin_id
     WHERE a.kind = 'maintenance' AND a.status < 400 ORDER BY a.created_at DESC LIMIT 10`
  ).all();
  return c.json({ maintenance: m, now: now(), history });
});

admin.put("/maintenance", async (c) => {
  const m = cleanMaintenance(await c.req.json().catch(() => null), now());
  if ("error" in m) return c.json(m, 400);
  await saveMaintenance(c.env, m);
  const until = m.until ? new Date((m.until + 7 * 3600) * 1000).toISOString().slice(11, 16) : null;
  c.set("audit", {
    kind: "maintenance",
    detail: m.on ? `เปิดโหมดปิดปรับปรุง${until ? ` ถึง ${until}` : " (จนกว่าจะปิดเอง)"}${m.note ? ` · ${m.note}` : ""}` : "ปิดโหมดปิดปรับปรุง",
  });
  return c.json({ maintenance: m });
});

// เวอร์ชันขั้นต่ำของแอปมือถือ (แอปเก่ากว่านี้ขึ้นหน้าให้อัปเดต) + ลิงก์หน้าแอปในสโตร์ · แยกแอปลูกค้า (customer) กับแอปร้านค้า (shop)
const APP_NAME: Record<MinVersionApp, string> = { customer: "แอปลูกค้า", shop: "แอปร้านค้า" };
const appParam = (s: string): MinVersionApp | null => (MIN_VERSION_APPS.includes(s as MinVersionApp) ? (s as MinVersionApp) : null);

admin.get("/app-version/:app", async (c) => {
  const app = appParam(c.req.param("app"));
  if (!app) return c.json({ error: "ไม่รู้จักแอปนี้" }, 404);
  return c.json({ versions: await readAppVersions(c.env, app) });
});

admin.put("/app-version/:app", async (c) => {
  const app = appParam(c.req.param("app"));
  if (!app) return c.json({ error: "ไม่รู้จักแอปนี้" }, 404);
  const v = cleanAppVersions(await c.req.json().catch(() => null));
  if ("error" in v) return c.json(v, 400);
  await saveAppVersions(c.env, v, app);
  const show = (p: "ios" | "android", name: string) =>
    `${name} ขั้นต่ำ ${v[p].min_version || "ไม่บังคับ"}${v[p].latest_version ? ` ล่าสุด ${v[p].latest_version}` : ""}${v[p].store_url ? "" : " (ยังไม่มีลิงก์สโตร์)"}`;
  c.set("audit", { kind: "app_version", detail: `ตั้งเวอร์ชัน${APP_NAME[app]} · ${show("ios", "iOS")} · ${show("android", "Android")}` });
  return c.json({ versions: v });
});

// สถิติลูกค้าหลุดตรงไหน 7 วันล่าสุด
admin.get("/funnel", async (c) => c.json({ days: await funnelDays(c.env, now(), FUNNEL_DAYS) }));

// สำรองข้อมูลทุกคืน: สถานะแต่ละวัน
admin.get("/backups", async (c) => c.json({ enabled: !!c.env.BACKUPS, runs: await backupRuns(c.env) }));

// พื้นที่และโควตาฟรีของ Cloudflare
admin.get("/quota", async (c) => c.json(await quotaUse(c.env, now())));

export default admin;
