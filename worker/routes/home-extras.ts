import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now } from "../services/auth.ts";
import { homeSettings, liveGroups, livePopups, oneGroup } from "../services/home-extras.ts";
import { livePin } from "../../shared/home-extras.ts";
import { hit } from "../services/ratelimit.ts";
import { viewerOf } from "./ads.ts";

/** ลูกค้า: ของเสริมหน้าแรกที่แอดมินตั้ง — mount ที่ / */
const home = new Hono<AppEnv>();

/** ทุกคนได้เหมือนกัน แคชที่ edge 30 วิ · แอปตัดร้านที่ปิดเองจาก /shops */
home.get("/home/extras", async (c) => {
  const t = now();
  const [set, groups] = await Promise.all([homeSettings(c.env), liveGroups(c.env, t)]);
  return c.json({ pin: livePin(set.customer, t), groups });
});

home.get("/home/groups/:id", async (c) => {
  const group = await oneGroup(c.env, c.req.param("id"), now());
  return group ? c.json({ group }) : c.json({ error: "ชุดนี้หมดเวลาแล้ว" }, 404);
});

home.get("/home/popups", async (c) => {
  const t = now();
  const set = await homeSettings(c.env);
  c.header("Cache-Control", "private, no-store");
  if (!set.popups) return c.json({ popups: [] });
  return c.json({ popups: await livePopups(c.env, c.var.user?.id ?? null, livePin(set.customer, t)?.level === "urgent", t) });
});

/** คนเห็น/คนกด: { id, tap? } · นับคนละครั้งต่ออัน */
home.post("/home/seen", async (c) => {
  const b = await c.req.json<{ id?: unknown; tap?: unknown }>().catch(() => ({}) as { id?: unknown; tap?: unknown });
  if (typeof b.id !== "string" || b.id.length > 64) return c.json({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
  const viewer = await viewerOf(c);
  if (!(await hit(c.env, `homeseen:${viewer}`, 120, 3600))) return c.body(null, 204);
  // อันที่ไม่มีจริงไม่บันทึก
  await c.env.DB.prepare(
    `INSERT INTO home_seen (item, viewer, tapped, seen_at)
     SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM home_popups WHERE id = ?1) OR EXISTS (SELECT 1 FROM home_groups WHERE id = ?1)
     ON CONFLICT(item, viewer) DO UPDATE SET tapped = 1 WHERE excluded.tapped = 1 AND tapped = 0`
  )
    .bind(b.id, viewer, b.tap === true ? 1 : 0, now())
    .run();
  return c.body(null, 204);
});

export default home;
