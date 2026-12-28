/** ค้นหาสถานที่ด้วยชื่อ — mount ที่ / · ใช้ POST เพื่อไม่ให้คำค้นไปอยู่ในลิงก์/log */
import { Hono } from "hono";
import { cleanQuery, searchPlaces, type Place } from "../services/places.ts";
import { homeNames, nearPlaces, searchPlacesOf } from "../services/campus-places.ts";
import { rateLimit } from "../services/ratelimit.ts";
import type { AppEnv } from "../types.ts";

const places = new Hono<AppEnv>();

places.post("/places", rateLimit("places", 60, 300), async (c) => {
  const body = await c.req.json<{ q?: unknown }>().catch(() => null);
  const q = cleanQuery(body?.q);
  if (!q) return c.json({ places: [] });
  // แผนที่กลางช้าหรือล่ม: ไม่ให้รอนาน ใช้รายชื่อของเรา
  const [more, ok] = await Promise.race([
    searchPlaces(q).then(
      (l) => [l, true] as const,
      () => [[], false] as const
    ),
    new Promise<readonly [Place[], boolean]>((done) => setTimeout(() => done([[], true]), 1800)),
  ]);
  const places = await searchPlacesOf(c.env, q, [...more]).catch(() => [...more]);
  if (!places.length && !ok) return c.json({ error: "ค้นหาไม่ได้ตอนนี้ เลื่อนแผนที่ปักหมุดได้เลย", code: "search_down" }, 503);
  return c.json({ places });
});

/** ลากหมุดไปตรงไหน → ชื่อตรงนั้น · POST เพื่อไม่ให้พิกัดไปอยู่ในลิงก์หรือ log · ไม่บันทึกพิกัด */
places.post("/places/near", rateLimit("places-near", 120, 300), async (c) => {
  const b = await c.req.json<{ lat?: unknown; lng?: unknown }>().catch(() => null);
  const lat = Number(b?.lat ?? NaN);
  const lng = Number(b?.lng ?? NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return c.json({ auto: null, list: [] });
  return c.json(await nearPlaces(c.env, { lat, lng }).catch(() => ({ auto: null, list: [] })));
});

places.get("/places/names", async (c) => {
  const names = await homeNames(c.env).catch(() => null);
  if (!names) return c.json({ names: [] });
  c.header("Cache-Control", "public, max-age=3600");
  return c.json({ names });
});

export default places;
