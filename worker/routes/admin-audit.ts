import { names, pick } from "../services/pick.ts";
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";

/** ประเภทในบันทึกการกระทำ (ตัวกรองหน้าแอดมิน) */
export const AUDIT_KINDS = [
  "shop_approve",
  "shop_hold",
  "help_edit",
  "help_request",
  "support",
  "user_flag",
  "dispute",
  "dispute_slip",
  "tokens",
  "codes",
  "order_lookup",
  "admin_roles",
  "maintenance",
  "app_version",
  "photo_restore",
  "broadcast",
  "review",
  "other",
] as const;

const admin = new Hono<AppEnv>();
admin.use("*", requireUser, requireAdmin);

type Row = {
  id: string;
  created_at: number;
  admin_id: string;
  admin_name: string | null;
  kind: string | null;
  method: string;
  path: string;
  target_type: string | null;
  target_id: string | null;
  target_name: string | null;
  detail: string | null;
};

/** บันทึกการกระทำของแอดมิน: กรองตามแอดมิน ประเภท ช่วงเวลา · ?format=csv ส่งออกไฟล์ · ไม่มี API แก้หรือลบ */
admin.get("/audit", async (c) => {
  const days = Math.min(90, Math.max(1, Number(c.req.query("days")) || 7));
  const since = c.req.query("days") === "today" ? now() - ((now() + 7 * 3600) % 86400) : now() - days * 86400;
  const who = c.req.query("admin") ?? "";
  const kind = c.req.query("kind") ?? "";
  const where = ["a.created_at >= ?"];
  const vals: unknown[] = [since];
  if (who) (where.push("a.admin_id = ?"), vals.push(who));
  if (kind && (AUDIT_KINDS as readonly string[]).includes(kind)) {
    if (kind === "other") where.push("(a.kind IS NULL OR a.kind = 'other')");
    else (where.push("a.kind = ?"), vals.push(kind));
  }
  const csv = c.req.query("format") === "csv";
  const { results: rows } = await c.env.DB.prepare(
    `SELECT a.id, a.created_at, a.admin_id, a.kind, a.method, a.path, a.target_type, a.target_id, a.detail
     FROM admin_audit a WHERE ${where.join(" AND ")} ORDER BY a.created_at DESC LIMIT ${csv ? 5000 : 300}`
  )
    .bind(...vals)
    .all<Omit<Row, "admin_name" | "target_name">>();
  // ชื่ออยู่คนละฐาน → ถามทีเดียวทุกประเภทแล้วจับคู่
  const of = (type: string) => rows.filter((r) => r.target_type === type).map((r) => r.target_id);
  const IN = "IN (SELECT value FROM json_each(?))";
  const [users, shops, orders, disputes] = await Promise.all([
    names(c.env, "users", [...rows.map((r) => r.admin_id), ...of("user")]),
    names(c.env, "shops", of("shop")),
    pick<{ name: string }>(c.env, `SELECT id, '#' || code AS name FROM orders WHERE id ${IN}`, of("order")),
    pick<{ name: string }>(c.env, `SELECT d.id, '#' || o.code AS name FROM disputes d JOIN orders o ON o.id = d.order_id WHERE d.id ${IN}`, of("dispute")),
  ]);
  const target = (r: { target_type: string | null; target_id: string | null }) => {
    const id = r.target_id ?? "";
    if (r.target_type === "shop") return shops.get(id) ?? null;
    if (r.target_type === "user") return users.get(id) ?? null;
    if (r.target_type === "order") return orders.get(id)?.name ?? null;
    return r.target_type === "dispute" ? (disputes.get(id)?.name ?? null) : null;
  };
  const results: Row[] = rows.map((r) => ({ ...r, admin_name: users.get(r.admin_id) ?? null, target_name: target(r) }));
  if (csv) {
    const esc = (v: unknown) => {
      const s = String(v ?? "");
      // กันสูตรใน Excel/Sheets
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const lines = [
      ["time_utc", "admin", "kind", "target", "detail", "request"].join(","),
      ...results.map((r) =>
        [
          new Date(r.created_at * 1000).toISOString(),
          r.admin_name,
          r.kind ?? "other",
          r.target_name ?? r.target_id ?? "",
          r.detail ?? "",
          `${r.method} ${r.path}`,
        ]
          .map(esc)
          .join(",")
      ),
    ];
    return c.body("﻿" + lines.join("\n"), 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="admin-audit-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    });
  }
  const admins = await c.env.DB.prepare("SELECT id, name FROM users WHERE role = 'admin' ORDER BY name").all<{ id: string; name: string }>();
  return c.json({ rows: results, admins: admins.results, kinds: AUDIT_KINDS });
});

export default admin;
