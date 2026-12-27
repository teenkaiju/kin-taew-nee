/** ข่าวและบล็อกของเว็บกลาง: อ่านเฉพาะที่ขึ้นเว็บแล้ว และข้อมูลติดต่อที่แอดมินตั้ง */
import type { Env } from "../types.ts";
import type { PostBlock, PostCategory } from "../../shared/site-posts.ts";

export type PostRow = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: PostCategory;
  cover_key: string | null;
  cover_big: string;
  cover_small: string;
  blocks: string;
  status: "draft" | "published";
  publish_at: number | null;
  pinned: number;
  updated_at: number;
};
export type Post = Omit<PostRow, "blocks"> & { blocks: PostBlock[] };

export const readPost = (r: PostRow): Post => ({ ...r, blocks: JSON.parse(r.blocks) as PostBlock[] });

const LIVE = "status = 'published' AND publish_at <= ?";

export async function livePosts(env: Env, t: number, limit = 60): Promise<Post[]> {
  const { results } = await env.DB.prepare(`SELECT * FROM site_posts WHERE ${LIVE} ORDER BY pinned DESC, publish_at DESC LIMIT ?`)
    .bind(t, limit)
    .all<PostRow>();
  return results.map(readPost);
}

export async function livePost(env: Env, slug: string, t: number): Promise<Post | null> {
  const r = await env.DB.prepare(`SELECT * FROM site_posts WHERE slug = ? AND ${LIVE}`).bind(slug, t).first<PostRow>();
  return r ? readPost(r) : null;
}

/** ชื่อเจ้าของเครื่องหมายการค้าและอีเมล (ว่าง = เว็บใช้ข้อความกลาง) */
export type SiteInfo = { owner: string; email: string; press: string; google: string };
export async function siteInfo(env: Env): Promise<SiteInfo> {
  const { results } = await env.DB.prepare(
    "SELECT key, value FROM platform_settings WHERE key IN ('site_owner', 'site_email', 'site_press', 'site_google')"
  ).all<{
    key: string;
    value: string;
  }>();
  const m = Object.fromEntries(results.map((r) => [r.key, r.value]));
  return { owner: m.site_owner ?? "", email: m.site_email ?? "", press: m.site_press ?? "", google: m.site_google ?? "" };
}

/** ชื่อไฟล์ยืนยันเจ้าของเว็บของ Google Search Console (ไม่ใช่ความลับ) */
export const googleFile = async (env: Env): Promise<string> =>
  (await env.DB.prepare("SELECT value FROM platform_settings WHERE key = 'site_google'").first<{ value: string }>())?.value ?? "";
