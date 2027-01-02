import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../types.ts";

/**
 * แคช API สาธารณะที่ไม่ขึ้นกับผู้ใช้ไว้ที่ edge ของ Cloudflare (ใกล้ผู้ใช้ ไม่ต้องถาม D1 ทุกครั้ง)
 * ใช้กับ GET ที่ไม่อ่าน c.var.user เท่านั้น — วางไว้ก่อน loadUser เพื่อไม่ต้องอ่าน session ด้วย
 * คนเปิดหน้าแรกพร้อมกันหลายพันคน = ถาม D1 แค่ไม่กี่ครั้งต่อนาทีต่อจุดให้บริการ
 */
const RULES: [RegExp, number][] = [
  [/^\/api\/img\//, 31536000], // รูป: ชื่อไฟล์เป็น hash เปลี่ยนรูป = เปลี่ยนชื่อ
  [/^\/api\/shops$/, 15],
  [/^\/api\/shops\/[^/]+$/, 15],
  [/^\/api\/shops\/[^/]+\/reviews$/, 60],
  [/^\/api\/banners$/, 30],
  [/^\/api\/home\/(extras|groups\/[^/]+)$/, 30],
  [/^\/api\/search$/, 30],
  [/^\/api\/spin\/menu$/, 30],
  [/^\/api\/app\/version(\/shop)?$/, 60], // แอปเช็กทุกครั้งที่เปิด · แอดมินเปลี่ยนแล้วมีผลภายใน 1 นาที
];

/**
 * 2 ชั้น: (1) หน่วยความจำของ isolate — ใช้ได้ทุกโดเมน (2) Cache API ของ Cloudflare — ใช้ได้เมื่อมีโดเมนของตัวเอง
 * (บน *.workers.dev ชั้นที่ 2 ไม่ทำงาน แต่ไม่เสียหาย)
 */
const MEMORY_MAX_BYTES = 256 * 1024; // ไม่เก็บคำตอบใหญ่ (เช่นรูป) ในหน่วยความจำ
const memory = new Map<string, { until: number; body: ArrayBuffer; headers: [string, string][] }>();

export const edgeCache: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.method !== "GET") return next();
  const url = new URL(c.req.url);
  const rule = RULES.find(([re]) => re.test(url.pathname));
  if (!rule) return next();
  const ttl = rule[1];
  const keyUrl = url.toString();
  const t = Date.now();

  const mem = memory.get(keyUrl);
  if (mem && mem.until > t) return new Response(mem.body, { status: 200, headers: mem.headers });

  const cache = typeof caches !== "undefined" ? (caches as unknown as { default?: Cache }).default : undefined;
  // key ไม่รวมคุกกี้/ header ใด ๆ: ทุกคนได้คำตอบเดียวกัน
  const key = new Request(keyUrl, { method: "GET" });
  const hit = cache ? await cache.match(key).catch(() => undefined) : undefined;
  if (hit) return new Response(hit.body, hit);

  await next();
  if (c.res.status !== 200) return;
  const headers = new Headers(c.res.headers);
  headers.set("Cache-Control", `public, max-age=${ttl}`);
  headers.delete("Set-Cookie");
  const body = await c.res.arrayBuffer();
  c.res = new Response(body, { status: 200, headers });
  if (body.byteLength <= MEMORY_MAX_BYTES) {
    if (memory.size > 500) memory.clear();
    memory.set(keyUrl, { until: t + Math.min(ttl, 60) * 1000, body, headers: [...headers] });
  }
  if (cache) c.executionCtx.waitUntil(cache.put(key, new Response(body, { status: 200, headers })).catch(() => {}));
};
