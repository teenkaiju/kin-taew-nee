import { LIST_PATH, listings, restaurantPage, restaurantsPage } from "./restaurants.ts";
/** เว็บกลาง /web: แนะนำบริการ ชวนร้าน ดาวน์โหลด และข่าว (ไม่ต้องล็อกอิน) */
import type { Env } from "../types.ts";
import { getSettings } from "../services/tokens.ts";
import { livePost, livePosts, siteInfo } from "../services/site-posts.ts";
import { page } from "./layout.ts";
import { appsPage, homePage, shopsPage } from "./pages.ts";
import { articlePage, newsPage } from "./news.ts";

/** ชุดเดียวกับ public/_headers (ไฟล์ static) แต่เข้มกว่า: หน้านี้ใช้แค่ไฟล์ของเราเอง */
const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

export const isSitePath = (p: string) => p === "/web" || p.startsWith("/web/");

export async function siteFetch(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  const url = new URL(request.url);
  if (url.pathname.endsWith("/")) return new Response(null, { status: 301, headers: { Location: url.pathname.replace(/\/+$/, "") + url.search } });
  const t = Math.floor(Date.now() / 1000);
  const [settings, info] = await Promise.all([getSettings(env), siteInfo(env)]);
  const c = { free: settings.free_months, grace: settings.fee_grace_days, now: t, billing: !!settings.billing_from };
  let html: string | null = null;
  const slug = /^\/web\/news\/([a-z0-9-]{1,60})$/.exec(url.pathname)?.[1];
  const restaurant = /^\/web\/restaurants\/([a-zA-Z0-9_-]+)$/.exec(url.pathname)?.[1];
  if (url.pathname === "/web") {
    const [posts, stores] = await Promise.all([livePosts(env, t, 3), listings(env)]);
    html = homePage(info, c, posts, stores);
  } else if (url.pathname === LIST_PATH) html = restaurantsPage(info, await listings(env));
  else if (restaurant) html = await restaurantPage(env, info, restaurant);
  else if (url.pathname === "/web/shops") html = shopsPage(info, c);
  else if (url.pathname === "/web/apps") html = appsPage(info, c);
  else if (url.pathname === "/web/news") html = newsPage(info, await livePosts(env, t));
  else if (slug) {
    const post = await livePost(env, slug, t);
    if (post) html = articlePage(info, post, (await livePosts(env, t, 4)).filter((p) => p.id !== post.id).slice(0, 3));
  }
  if (html) return new Response(request.method === "HEAD" ? null : html, { headers: { ...HEADERS, "Cache-Control": "public, max-age=60" } });
  const missing = page({
    title: "ไม่พบหน้านี้ · กินแถวนี้",
    desc: "ไม่พบหน้านี้",
    path: "/web",
    tone: "plain",
    noindex: true,
    info,
    body: `<section class="wrap news"><h1>ไม่พบหน้านี้</h1><p class="lead">ลิงก์อาจเก่าหรือโพสต์ถูกเอาลงแล้ว</p><div class="row"><a class="btn orange" href="/web">กลับหน้าแรก</a></div></section>`,
  });
  return new Response(missing, { status: 404, headers: { ...HEADERS, "Cache-Control": "no-store" } });
}
