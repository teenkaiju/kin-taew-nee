/**
 * worker บาง ๆ ของเว็บร้านค้า (kin-taew-nee-shop) และเว็บแอดมิน (kin-taew-nee-admin)
 * - หน้าเว็บ: ไฟล์ชุดเดียวกับเว็บลูกค้า (dist/client) เสิร์ฟจากเว็บนี้เอง
 * - /api/*: ส่งต่อไป worker หลักผ่าน service binding (ใช้ฐานข้อมูล ความลับ และ cron ที่เดียว)
 *   คำขอเดิมทั้งก้อน (ที่อยู่ คุกกี้ Origin) → คุกกี้เข้าสู่ระบบแยกตามเว็บ และกัน CSRF ได้เหมือนเดิม
 * - "/" → หน้าแรกของเว็บนี้ · หน้าของเว็บอื่น → ส่งไปเว็บนั้น
 * ตั้งค่าใน wrangler.shop.jsonc / wrangler.admin.jsonc
 */
import { SITE_HOME, hostMove, originFor, siteOfPath } from "../shared/sites.ts";
import { ASSET_LINKS_PATH, SHOP_ANDROID_PACKAGE, assetLinks } from "../shared/android.ts";

type EdgeEnv = {
  API: Fetcher;
  ASSETS: Fetcher;
  SITE: "shop" | "admin";
  /** แอปร้านค้า Android: ลายนิ้วมือ SHA-256 ของกุญแจเซ็นแอป คั่นด้วยจุลภาค (ไม่ใช่ความลับ) · wrangler.shop.jsonc */
  ANDROID_CERT_SHA256?: string;
};

/**
 * ไอคอนและ manifest ที่แต่ละเว็บมีชุดของตัวเอง (ปิ่นโต + ป้ายร้าน/แอดมิน) อยู่ที่ public/icons/{shop,admin}/
 * ที่อยู่เดิมใช้ร่วมกับเว็บลูกค้า → worker สลับไปไฟล์ของเว็บนี้ · ต้องอยู่ใน run_worker_first ของ wrangler.*.jsonc ด้วย
 */
export const SITE_ICON_PATHS: Record<string, string> = {
  "/manifest.webmanifest": "manifest.webmanifest",
  "/favicon.ico": "favicon.ico",
  "/icons/favicon-32.png": "favicon-32.png",
  "/icons/apple-touch-icon.png": "apple-touch-icon.png",
  "/icons/icon-192.png": "icon-192.png",
  "/icons/icon-512.png": "icon-512.png",
  "/icons/maskable-192.png": "maskable-192.png",
  "/icons/maskable-512.png": "maskable-512.png",
  "/icons/logo-256.png": "logo-256.png",
};

export function edgeRoute(url: URL, site: EdgeEnv["SITE"]): { api: true } | { redirect: string } | { asset: true; path?: string } | { assetLinks: true } {
  const p = url.pathname;
  if (p === "/api" || p.startsWith("/api/")) return { api: true };
  // แอปร้านค้า Android (TWA) ยืนยันว่าแอปเป็นของเว็บนี้ → เปิดเต็มจอ · ตอบก่อนย้ายโดเมน (โดเมนเก่าและใหม่ต้องตอบได้ทั้งคู่)
  if (p === ASSET_LINKS_PATH && site === "shop") return { assetLinks: true };
  const icon = SITE_ICON_PATHS[p];
  if (icon) return { asset: true, path: `/icons/${site}/${icon}` };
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
    if ("assetLinks" in r)
      return new Response(JSON.stringify(assetLinks(SHOP_ANDROID_PACKAGE, env.ANDROID_CERT_SHA256)), {
        headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" },
      });
    if ("redirect" in r) return new Response(null, { status: 302, headers: { Location: r.redirect, "Cache-Control": "no-store" } });
    if (r.path) {
      const u = new URL(request.url);
      u.pathname = r.path;
      return env.ASSETS.fetch(new Request(u, request));
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<EdgeEnv>;
