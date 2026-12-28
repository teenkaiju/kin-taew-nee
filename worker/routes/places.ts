/** ค้นหาสถานที่ด้วยชื่อ — mount ที่ / · ใช้ POST เพื่อไม่ให้คำค้นไปอยู่ในลิงก์/log */
import { Hono } from "hono";
import { cleanQuery, searchPlaces } from "../services/places.ts";
import { mergePlaces, searchCampus } from "../services/campus-places.ts";
import { rateLimit } from "../services/ratelimit.ts";
import type { AppEnv } from "../types.ts";

const places = new Hono<AppEnv>();

places.post("/places", rateLimit("places", 60, 300), async (c) => {
  const body = await c.req.json<{ q?: unknown }>().catch(() => null);
  const q = cleanQuery(body?.q);
  if (!q) return c.json({ places: [] });
  // ของเราเองมาก่อน · แผนที่กลางล่มก็ยังมีรายชื่อของเรา
  const ours = await searchCampus(c.env, q).catch(() => []);
  try {
    return c.json({ places: mergePlaces(ours, await searchPlaces(q)) });
  } catch {
    if (ours.length) return c.json({ places: mergePlaces(ours, []) });
    return c.json({ error: "ค้นหาไม่ได้ตอนนี้ เลื่อนแผนที่ปักหมุดได้เลย", code: "search_down" }, 503);
  }
});

export default places;
