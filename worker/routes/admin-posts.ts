import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { newId, now, requireAdmin, requireUser } from "../services/auth.ts";
import { deleteImage, putSlip, readImageUpload } from "../services/storage.ts";
import { imageUrl } from "../services/shops.ts";
import { readPost, siteInfo, type PostRow } from "../services/site-posts.ts";
import { cleanPost, postMissing } from "../../shared/site-posts.ts";

/** แอดมิน: เขียนข่าวและบล็อกของเว็บกลาง */
const admin = new Hono<AppEnv>();
admin.use("*", requireUser, requireAdmin);

const MAX_AHEAD = 90 * 86400;

admin.get("/posts", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, slug, title, category, status, publish_at, pinned, updated_at FROM site_posts ORDER BY status = 'draft' DESC, COALESCE(publish_at, updated_at) DESC LIMIT 200"
  ).all();
  return c.json({ posts: results, info: await siteInfo(c.env), now: now() });
});

admin.put("/site-info", async (c) => {
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const text = (k: string, max: number) => (typeof b[k] === "string" ? (b[k] as string).trim().slice(0, max) : "");
  const v: Record<string, string> = { site_owner: text("owner", 120), site_email: text("email", 120), site_press: text("press", 120) };
  for (const e of [v.site_email, v.site_press]) if (e && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(e)) return c.json({ error: "อีเมลไม่ถูกต้อง" }, 400);
  // ไม่ส่งช่องนี้มา = คงของเดิม
  if (typeof b.google === "string") {
    const g = text("google", 80).toLowerCase();
    const file = /^google[0-9a-f]{8,40}$/.test(g) ? `${g}.html` : g;
    if (file && !/^google[0-9a-f]{8,40}\.html$/.test(file)) return c.json({ error: "ชื่อไฟล์ต้องเป็นแบบ google1234abcd.html" }, 400);
    v.site_google = file;
  }
  await c.env.DB.batch(
    Object.entries(v).map(([k, val]) =>
      c.env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, val)
    )
  );
  c.set("audit", { detail: "แก้ข้อมูลเว็บกลาง" });
  return c.json({ info: await siteInfo(c.env) });
});

admin.post("/posts", async (c) => {
  const id = newId();
  const t = now();
  const slug = `post-${id
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 8)
    .toLowerCase()}`;
  await c.env.DB.prepare("INSERT INTO site_posts (id, slug, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, slug, c.var.user!.id, t, t)
    .run();
  c.set("audit", { target_type: "other", target_id: id, detail: "เริ่มโพสต์ใหม่บนเว็บกลาง" });
  return c.json({ id });
});

admin.post("/posts/image", async (c) => {
  const img = await readImageUpload(c);
  if ("error" in img) return c.json(img, 400);
  const key = `images/posts/${img.hash.slice(0, 32)}.${img.type.split("/")[1]}`;
  await putSlip(c.env, key, img.buf, img.type);
  return c.json({ key, url: imageUrl(key) });
});

admin.get("/posts/:id", async (c) => {
  const r = await c.env.DB.prepare("SELECT * FROM site_posts WHERE id = ?").bind(c.req.param("id")).first<PostRow>();
  return r ? c.json({ post: readPost(r) }) : c.json({ error: "ไม่พบโพสต์นี้" }, 404);
});

/** บันทึก: ส่ง base = updated_at ที่เปิดมา ถ้ามีคนอื่นบันทึกไปก่อน = 409 (ไม่เขียนทับกัน) */
admin.put("/posts/:id", async (c) => {
  const id = c.req.param("id");
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const p = cleanPost(b);
  if ("error" in p) return c.json(p, 400);
  const cur = await c.env.DB.prepare("SELECT * FROM site_posts WHERE id = ?").bind(id).first<PostRow>();
  if (!cur) return c.json({ error: "ไม่พบโพสต์นี้" }, 404);
  // โพสต์ที่ขึ้นเว็บแล้วต้องครบเสมอ
  const missing = cur.status === "published" ? postMissing(p) : null;
  if (missing) return c.json({ error: missing }, 409);
  if (await c.env.DB.prepare("SELECT 1 FROM site_posts WHERE slug = ? AND id != ?").bind(p.slug, id).first()) return c.json({ error: "มีโพสต์อื่นใช้ที่อยู่นี้แล้ว" }, 409);
  const t = Math.max(now(), cur.updated_at + 1);
  const r = await c.env.DB.prepare(
    `UPDATE site_posts SET title = ?, slug = ?, excerpt = ?, category = ?, cover_key = ?, cover_big = ?, cover_small = ?, pinned = ?, blocks = ?, updated_at = ?
     WHERE id = ? AND updated_at = ?`
  )
    .bind(p.title, p.slug, p.excerpt, p.category, p.cover_key, p.cover_big, p.cover_small, p.pinned ? 1 : 0, JSON.stringify(p.blocks), t, id, Number(b.base))
    .run();
  if (!r.meta.changes) return c.json({ error: "มีคนบันทึกโพสต์นี้จากที่อื่น โหลดหน้าใหม่ก่อนแก้ต่อ" }, 409);
  c.set("audit", { target_type: "other", target_id: id, detail: `แก้โพสต์: ${p.title}` });
  return c.json({ updated_at: t });
});

/** ขึ้นเว็บ: { publish_at } วินาที หรือไม่ใส่ = ทันที (โพสต์ที่เคยขึ้นแล้วคงวันที่เดิม) */
admin.post("/posts/:id/publish", async (c) => {
  const id = c.req.param("id");
  const { publish_at } = await c.req.json<{ publish_at?: unknown }>().catch(() => ({}) as { publish_at?: unknown });
  const r = await c.env.DB.prepare("SELECT * FROM site_posts WHERE id = ?").bind(id).first<PostRow>();
  if (!r) return c.json({ error: "ไม่พบโพสต์นี้" }, 404);
  const missing = postMissing(readPost(r));
  if (missing) return c.json({ error: missing }, 409);
  const t = now();
  let at = r.publish_at && r.publish_at <= t ? r.publish_at : t;
  if (publish_at != null) {
    at = Math.floor(Number(publish_at));
    if (!Number.isFinite(at) || at < t - 60 || at > t + MAX_AHEAD) return c.json({ error: "ตั้งเวลาได้ตั้งแต่ตอนนี้ถึง 90 วันข้างหน้า" }, 400);
  }
  await c.env.DB.prepare("UPDATE site_posts SET status = 'published', publish_at = ? WHERE id = ?").bind(at, id).run();
  c.set("audit", { target_type: "other", target_id: id, detail: `${at > t ? "ตั้งเวลาขึ้นเว็บ" : "ขึ้นเว็บ"}: ${r.title}` });
  return c.json({ status: "published", publish_at: at });
});

admin.post("/posts/:id/unpublish", async (c) => {
  const id = c.req.param("id");
  const r = await c.env.DB.prepare("UPDATE site_posts SET status = 'draft' WHERE id = ? AND status = 'published' RETURNING title")
    .bind(id)
    .first<{ title: string }>();
  if (!r) return c.json({ error: "โพสต์นี้ไม่ได้อยู่บนเว็บ" }, 409);
  c.set("audit", { target_type: "other", target_id: id, detail: `เอาลงจากเว็บ: ${r.title}` });
  return c.json({ status: "draft" });
});

admin.delete("/posts/:id", async (c) => {
  const id = c.req.param("id");
  const r = await c.env.DB.prepare("DELETE FROM site_posts WHERE id = ? AND status = 'draft' RETURNING *").bind(id).first<PostRow>();
  if (!r) return c.json({ error: "เอาโพสต์ลงจากเว็บก่อนลบ" }, 409);
  // รูปที่โพสต์อื่นไม่ได้ใช้แล้ว
  const keys = new Set([r.cover_key, ...readPost(r).blocks.map((b) => (b.t === "img" ? b.key : null))].filter((k): k is string => !!k));
  for (const k of keys)
    if (!(await c.env.DB.prepare("SELECT 1 FROM site_posts WHERE cover_key = ?1 OR instr(blocks, ?1) > 0 LIMIT 1").bind(k).first()))
      c.executionCtx.waitUntil(deleteImage(c.env, k));
  c.set("audit", { target_type: "other", target_id: id, detail: `ลบโพสต์: ${r.title || "ยังไม่มีชื่อ"}` });
  return c.json({ ok: true });
});

export default admin;
