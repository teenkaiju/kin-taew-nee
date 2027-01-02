import { auditHistory } from "../services/pick.ts";
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { cleanMaintenance, liveMaintenance } from "../../shared/maintenance.ts";
import { readMaintenance, saveMaintenance } from "../services/maintenance.ts";
import { readSweep } from "../services/stale-images.ts";
import { funnelDays } from "../services/funnel.ts";
import { FUNNEL_DAYS } from "../../shared/funnel.ts";
import { quotaUse } from "../services/quota.ts";
import { backupRuns } from "../services/backup.ts";
import { askPhotoRestore, photoBackup } from "../services/photo-backup.ts";
import { MIN_VERSION_APPS, cleanAppVersions, type MinVersionApp } from "../../shared/app-version.ts";
import { readAppVersions, saveAppVersions } from "../services/app-version.ts";

/** แอดมิน: หน้าสถานะระบบ — โหมดปิดปรับปรุง (บันทึกการกระทำผ่าน adminAudit kind = maintenance) */
const admin = new Hono<AppEnv>();
admin.use("*", requireUser, requireAdmin);

admin.get("/maintenance", async (c) => {
  const m = liveMaintenance(await readMaintenance(c.env, true), now());
  const history = await auditHistory(c.env, "kind = 'maintenance' AND status < 400", [], 10);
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

// ลบรูปที่ไม่มีใครใช้: รอบล่าสุด
admin.get("/image-sweep", async (c) => c.json({ sweep: await readSweep(c.env) }));

// สถิติลูกค้าหลุดตรงไหน 7 วันล่าสุด
admin.get("/funnel", async (c) => c.json({ days: await funnelDays(c.env, now(), FUNNEL_DAYS) }));

// สำรองข้อมูลทุกคืน: สถานะแต่ละวัน
admin.get("/backups", async (c) => {
  const [runs, photos] = await Promise.all([backupRuns(c.env), photoBackup(c.env)]);
  return c.json({ enabled: !!c.env.BACKUPS, runs, photos: photos && { ...photos, after: undefined } });
});

// กู้รูปที่หายจากสำเนา: cron ทยอยทำ ไม่ทับรูปที่มีอยู่
admin.post("/backups/photos/restore", async (c) => {
  if (!c.env.BACKUPS || !c.env.SLIPS) return c.json({ error: "ยังไม่ได้ผูกที่เก็บไฟล์สำรอง" }, 503);
  const s = await photoBackup(c.env);
  if (s?.restore && !s.done_at) return c.json({ ok: true });
  if (!s?.missing) return c.json({ error: "ไม่มีรูปที่ต้องกู้" }, 409);
  await askPhotoRestore(c.env, now());
  c.set("audit", { kind: "photo_restore", detail: `สั่งกู้รูปที่หาย ${s.missing} รูป` });
  return c.json({ ok: true });
});

// พื้นที่และโควตาฟรีของ Cloudflare
admin.get("/quota", async (c) => c.json(await quotaUse(c.env, now())));

export default admin;
