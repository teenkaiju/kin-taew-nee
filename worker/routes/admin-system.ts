import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { cleanMaintenance, liveMaintenance } from "../../shared/maintenance.ts";
import { readMaintenance, saveMaintenance } from "../services/maintenance.ts";
import { funnelDays } from "../services/funnel.ts";
import { FUNNEL_DAYS } from "../../shared/funnel.ts";
import { backupRuns } from "../services/backup.ts";
import { readAppFeatures, saveAppFeatures } from "../services/app-features.ts";
import { APP_FEATURES, cleanAppFeatures, type AppFeature } from "../../shared/app-features.ts";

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

// ฟีเจอร์ในแอปมือถือที่ทำไว้แต่ยังซ่อน (บันทึกการกระทำ kind = app_features)
admin.get("/app-features", async (c) => {
  const { results: history } = await c.env.DB.prepare(
    `SELECT a.created_at, a.detail, u.name AS admin_name FROM admin_audit a LEFT JOIN users u ON u.id = a.admin_id
     WHERE a.kind = 'app_features' AND a.status < 400 ORDER BY a.created_at DESC LIMIT 10`
  ).all();
  return c.json({ features: await readAppFeatures(c.env, true), history });
});

admin.put("/app-features", async (c) => {
  const change = cleanAppFeatures(await c.req.json().catch(() => null));
  if ("error" in change) return c.json(change, 400);
  const features = await saveAppFeatures(c.env, change);
  c.set("audit", {
    kind: "app_features",
    detail: (Object.entries(change) as [AppFeature, boolean][]).map(([f, on]) => `${on ? "เปิด" : "ปิด"}${APP_FEATURES[f].label}`).join(" · "),
  });
  return c.json({ features });
});

// สถิติลูกค้าหลุดตรงไหน 7 วันล่าสุด
admin.get("/funnel", async (c) => c.json({ days: await funnelDays(c.env, now(), FUNNEL_DAYS) }));

// สำรองข้อมูลทุกคืน: สถานะแต่ละวัน
admin.get("/backups", async (c) => c.json({ enabled: !!c.env.BACKUPS, runs: await backupRuns(c.env) }));

export default admin;
