import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { newId, now, requireAdmin, requireUser } from "../services/auth.ts";
import { AUDIENCES, cleanBroadcast, type Audience } from "../../shared/broadcast.ts";
import { countAudience, deliverBroadcast, type BroadcastRow } from "../services/broadcast.ts";

/** แอดมิน: ประกาศถึงผู้ใช้ (ลงบันทึกการกระทำ kind = broadcast) */
const admin = new Hono<AppEnv>();
admin.use("*", requireUser, requireAdmin);

const AUD_TH: Record<Audience, string> = { shops: "ร้านทั้งหมด", customers: "ลูกค้าทั้งหมด", selected: "ร้านที่เลือก" };

admin.get("/broadcasts", async (c) => {
  const [list, shops] = await Promise.all([
    c.env.DB.prepare(
      `SELECT b.id, b.audience, b.shop_ids, b.title, b.body, b.push, b.send_at, b.sent_at, b.recipients, b.push_done, b.cancelled_at, b.created_at, u.name AS admin_name
       FROM broadcasts b LEFT JOIN users u ON u.id = b.admin_id ORDER BY b.created_at DESC LIMIT 30`
    ).all(),
    c.env.DB.prepare("SELECT id, name FROM shops WHERE status = 'approved' AND demo_only = 0 ORDER BY name").all<{ id: string; name: string }>(),
  ]);
  return c.json({ broadcasts: list.results, shops: shops.results, now: now() });
});

/** จำนวนผู้รับก่อนกดส่ง (GET ไม่ลงบันทึก) */
admin.get("/broadcasts/preview", async (c) => {
  const audience = c.req.query("audience") as Audience;
  if (!AUDIENCES.includes(audience)) return c.json({ error: "เลือกกลุ่มผู้รับ" }, 400);
  const ids = (c.req.query("shops") ?? "").split(",").filter(Boolean).slice(0, 200);
  return c.json({ count: await countAudience(c.env, audience, JSON.stringify(ids)) });
});

admin.post("/broadcasts", async (c) => {
  const t = now();
  const v = cleanBroadcast(await c.req.json().catch(() => null), t);
  if ("error" in v) return c.json(v, 400);
  const shopIds = v.audience === "selected" ? JSON.stringify(v.shop_ids) : null;
  const count = await countAudience(c.env, v.audience, shopIds);
  if (!count) return c.json({ error: "ยังไม่มีผู้รับในกลุ่มนี้" }, 409);
  const row: BroadcastRow = {
    id: newId(),
    audience: v.audience,
    shop_ids: shopIds,
    title: v.title,
    body: v.body,
    push: v.push ? 1 : 0,
    send_at: v.send_at,
    sent_at: null,
    recipients: null,
    push_cursor: null,
    push_done: 0,
    cancelled_at: null,
  };
  await c.env.DB.prepare("INSERT INTO broadcasts (id, admin_id, audience, shop_ids, title, body, push, send_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(row.id, c.var.user!.id, row.audience, row.shop_ids, row.title, row.body, row.push, row.send_at, t)
    .run();
  const later = v.send_at > t + 60;
  const sent = later ? count : await deliverBroadcast(c.env, row, t);
  c.set("audit", {
    target_type: "other",
    target_id: row.id,
    detail: `${later ? "ตั้งเวลาประกาศ" : "ส่งประกาศ"} ถึง${AUD_TH[v.audience]}${v.audience === "selected" ? ` ${v.shop_ids.length} ร้าน` : ""} (${count} คน): ${v.title}`,
  });
  return c.json({ id: row.id, count: sent, scheduled: later });
});

admin.post("/broadcasts/:id/cancel", async (c) => {
  const r = await c.env.DB.prepare("UPDATE broadcasts SET cancelled_at = ? WHERE id = ? AND sent_at IS NULL AND cancelled_at IS NULL")
    .bind(now(), c.req.param("id"))
    .run();
  if (!r.meta.changes) return c.json({ error: "ประกาศนี้ส่งไปแล้วหรือยกเลิกไปแล้ว" }, 409);
  c.set("audit", { target_type: "other", target_id: c.req.param("id"), detail: "ยกเลิกประกาศที่ตั้งเวลาไว้" });
  return c.json({ ok: true });
});

export default admin;
