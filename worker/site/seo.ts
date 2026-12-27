import { LIST_PATH, listings, restaurantPath, type Listing } from "./restaurants.ts";
/** ข้อมูลให้ Google: แผนผังเว็บ ไฟล์ยืนยันเจ้าของ และข้อมูลชื่อเว็บ (JSON-LD) */
import { SITE_ORIGINS } from "../../shared/sites.ts";
import { jsonLd } from "../../shared/site-name.ts";
import type { Env } from "../types.ts";
import { googleFile, livePosts, type Post } from "../services/site-posts.ts";
import { bkkDay } from "../lib/bkk-time.ts";

const HOME = SITE_ORIGINS.customer;
const GOOGLE_FILE = /^\/(google[0-9a-f]{8,40}\.html)$/;

/** ตอบ /sitemap.xml /robots.txt และไฟล์ยืนยันของ Google · ไม่ใช่ทั้งสามอย่าง = null */
export async function seoFetch(request: Request, env: Env): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const path = new URL(request.url).pathname;
  const send = (body: string, type: string, maxAge: number) =>
    new Response(request.method === "HEAD" ? null : body, {
      headers: { "Content-Type": `${type}; charset=utf-8`, "X-Content-Type-Options": "nosniff", "Cache-Control": `public, max-age=${maxAge}` },
    });
  if (path === "/robots.txt") {
    const file = await env.ASSETS.fetch(new Request(request.url));
    return send(`${(await file.text()).trimEnd()}\n\nSitemap: ${HOME}/sitemap.xml\n`, "text/plain", 3600);
  }
  if (path === "/sitemap.xml") {
    const [posts, stores] = await Promise.all([livePosts(env, Math.floor(Date.now() / 1000), 1000), listings(env)]);
    return send(sitemap(posts, stores), "application/xml", 300);
  }
  const file = GOOGLE_FILE.exec(path)?.[1];
  if (file && file === (await googleFile(env))) return send(`google-site-verification: ${file}`, "text/html", 0);
  return null;
}

function sitemap(posts: Post[], stores: Listing[]): string {
  const row = (path: string, day?: string) => `<url><loc>${HOME}${path}</loc>${day ? `<lastmod>${day}</lastmod>` : ""}</url>`;
  const day = (p: Post) => bkkDay(Math.max(p.publish_at!, p.updated_at));
  const newest = posts.map(day).sort().at(-1);
  const rows = [
    row("/"),
    row("/web"),
    row("/web/shops"),
    row("/web/apps"),
    row("/web/news", newest),
    ...(stores.length ? [row(LIST_PATH)] : []),
    ...stores.map((s) => row(restaurantPath(s.id))),
    ...posts.map((p) => row(`/web/news/${p.slug}`, day(p))),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows.join("\n")}
</urlset>
`;
}

/** หน้าอ่านข่าว: ชื่อเรื่อง วันที่ และภาพ */
export const articleLd = (p: Post, desc: string, image?: string) =>
  jsonLd({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: p.title,
    description: desc,
    datePublished: new Date(p.publish_at! * 1000).toISOString(),
    dateModified: new Date(Math.max(p.publish_at!, p.updated_at) * 1000).toISOString(),
    image: HOME + (image ?? "/site/img/share.jpg"),
    mainEntityOfPage: `${HOME}/web/news/${p.slug}`,
    author: { "@type": "Organization", name: "กินแถวนี้", url: `${HOME}/web` },
    publisher: { "@type": "Organization", name: "กินแถวนี้", logo: `${HOME}/icons/icon-512.png` },
  });
