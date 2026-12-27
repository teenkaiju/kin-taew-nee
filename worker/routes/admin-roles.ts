import { auditHistory } from "../services/pick.ts";
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { requireAdmin, requireUser } from "../services/auth.ts";
import { checkGrant, grantAdmin, listAdmins, revokeAdmin } from "../services/admin-roles.ts";

/**
 * แอดมิน: สิทธิ์แอดมิน — ดูรายชื่อ ให้สิทธิ์ (ตรวจอีเมลก่อน แล้วกดยืนยันอีกครั้ง) และถอดสิทธิ์
 * ทุกการให้/ถอดบันทึกใน admin_audit (kind = admin_roles) ผ่าน adminAudit
 */
const admin = new Hono<AppEnv>();
admin.use("*", requireUser, requireAdmin);

admin.get("/admins", async (c) => {
  const admins = await listAdmins(c.env);
  const history = await auditHistory(c.env, "kind = 'admin_roles'", [], 20);
  return c.json({ admins, me: c.var.user!.email.toLowerCase(), history });
});

/** ขั้นตรวจ (ยังไม่ให้สิทธิ์): บอกว่าอีเมลนี้มีบัญชีแล้วหรือยัง และให้สิทธิ์ได้ไหม */
admin.get("/admins/check", async (c) => {
  const r = await checkGrant(c.env, c.req.query("email") ?? "");
  if ("error" in r) return c.json({ error: r.error }, r.status);
  return c.json(r);
});

/** ขั้นยืนยัน: ให้สิทธิ์จริง */
admin.post("/admins", async (c) => {
  const b = await c.req.json<{ email?: string }>().catch(() => ({}) as { email?: string });
  const r = await grantAdmin(c.env, c.var.user!.id, b.email ?? "");
  if ("error" in r) return c.json({ error: r.error }, r.status);
  c.set("audit", {
    kind: "admin_roles",
    target_type: r.user ? "user" : undefined,
    target_id: r.user?.id,
    detail: `ให้สิทธิ์แอดมิน: ${r.email}`,
  });
  return c.json({ ok: true, email: r.email, signed_up: Boolean(r.user) });
});

admin.post("/admins/revoke", async (c) => {
  const b = await c.req.json<{ email?: string }>().catch(() => ({}) as { email?: string });
  const r = await revokeAdmin(c.env, c.var.user!, b.email ?? "");
  if ("error" in r) return c.json({ error: r.error }, r.status);
  c.set("audit", {
    kind: "admin_roles",
    target_type: r.user_id ? "user" : undefined,
    target_id: r.user_id ?? undefined,
    detail: `ถอดสิทธิ์แอดมิน: ${r.email}`,
  });
  return c.json({ ok: true });
});

export default admin;
