/**
 * worker บาง ๆ ของเว็บร้านค้า (kin-taew-nee-shop) และเว็บแอดมิน (kin-taew-nee-admin)
 * - หน้าเว็บ: ไฟล์ชุดเดียวกับเว็บลูกค้า (dist/client) เสิร์ฟจากเว็บนี้เอง
 * - /api/*: ส่งต่อไป worker หลักผ่าน service binding (ใช้ฐานข้อมูล ความลับ และ cron ที่เดียว)
 *   คำขอเดิมทั้งก้อน (ที่อยู่ คุกกี้ Origin) → คุกกี้เข้าสู่ระบบแยกตามเว็บ และกัน CSRF ได้เหมือนเดิม
 * - "/" → หน้าแรกของเว็บนี้ · หน้าของเว็บอื่น → ส่งไปเว็บนั้น
 * ตั้งค่าใน wrangler.shop.jsonc / wrangler.admin.jsonc
 */
import { SITE_HOME, hostMove, originFor, siteOfPath } from "../shared/sites.ts";

type EdgeEnv = { API: Fetcher; ASSETS: Fetcher; SITE: "shop" | "admin" };

export function edgeRoute(url: URL, site: EdgeEnv["SITE"]): { api: true } | { redirect: string } | { asset: true } {
  const p = url.pathname;
  if (p === "/api" || p.startsWith("/api/")) return { api: true };
  // ย้ายไปโดเมนของตัวเองแล้ว (redirectWorkersDev ใน shared/site-config.ts)
  const moved = hostMove(url);
  if (moved) return { redirect: moved };
  if (p === "/") return { redirect: SITE_HOME[site] + url.search };
  const owner = siteOfPath(p);
  if (owner !== "any" && owner !== site) return { redirect: originFor(url.origin, owner) + p + url.search };
  return { asset: true };
}

export default {
  async fetch(request, env) {
    const r = edgeRoute(new URL(request.url), env.SITE);
    if ("api" in r) return env.API.fetch(request);
    if ("redirect" in r) return new Response(null, { status: 302, headers: { Location: r.redirect, "Cache-Control": "no-store" } });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<EdgeEnv>;
