/** ร้านในสายตาลูกค้า: เมนูที่ขึ้นก่อน เมนูแนะนำ และสรุปรีวิว · ใช้คำถามชุดเดียวกันทั้งหน้าลูกค้าและหน้าของร้าน ตัวเลขจึงตรงกัน */
import type { Env, Shop } from "../types.ts";
import { parseReviewTags, type ReviewTag } from "../../shared/review-tags.ts";
import { listedSql } from "../../shared/shop-hold.ts";
import { parseHours } from "../../shared/hours.ts";
import { now } from "./auth.ts";
import { topItems, type TopItem } from "./food-index.ts";
import { imageUrl } from "./shops.ts";
import { stockItem } from "./stock.ts";

/** เมนูในรีวิว: ชื่อเมนูแรก และจำนวนเมนูทั้งหมดในออเดอร์ (ต่อท้าย SELECT ที่ตาราง reviews ชื่อ r) */
export const REVIEW_MENU_SQL = `(SELECT i.name FROM order_items i WHERE i.order_id = r.order_id ORDER BY i.rowid LIMIT 1) AS menu,
         (SELECT COUNT(DISTINCT i.menu_item_id) FROM order_items i WHERE i.order_id = r.order_id) AS menus`;

/** จำนวนดาวและป้าย นับจากรีวิวที่แสดงอยู่ทั้งหมด ไม่ใช่แค่ที่ส่งมา */
export const reviewCounts = (db: Env["DB"], shop: string) => [
  db.prepare("SELECT rating, COUNT(*) AS n FROM reviews WHERE shop_id = ? AND hidden_at IS NULL GROUP BY rating").bind(shop),
  db.prepare("SELECT tags, COUNT(*) AS n FROM reviews WHERE shop_id = ? AND hidden_at IS NULL AND tags IS NOT NULL GROUP BY tags").bind(shop),
];

/** stars[0] = 1 ดาว … stars[4] = 5 ดาว */
export function reviewSummary(stars: unknown[], tagRows: unknown[]) {
  const count = new Map((stars as { rating: number; n: number }[]).map((r) => [r.rating, r.n]));
  const tags: Partial<Record<ReviewTag, number>> = {};
  for (const r of tagRows as { tags: string; n: number }[]) for (const k of parseReviewTags(r.tags)) tags[k] = (tags[k] ?? 0) + r.n;
  return { stars: [1, 2, 3, 4, 5].map((n) => count.get(n) ?? 0), tags };
}

/** เมนูแนะนำ = เมนูในออเดอร์ที่ได้ 4–5 ดาว และยังขายอยู่ */
export const likedMenus = (db: Env["DB"], shop: string) =>
  db
    .prepare(
      `SELECT i.menu_item_id AS id, COUNT(DISTINCT i.order_id) AS n FROM reviews r JOIN order_items i ON i.order_id = r.order_id
       JOIN menu_items m ON m.id = i.menu_item_id AND m.deleted_at IS NULL AND m.available = 1
       WHERE r.shop_id = ? AND r.hidden_at IS NULL AND r.rating >= 4 GROUP BY i.menu_item_id ORDER BY n DESC, m.sort LIMIT 6`
    )
    .bind(shop);

/** เมนูแนะนำที่ลูกค้าเห็นในหน้ารายละเอียดร้าน (ShopInfoPage) */
const SHOWN = 3;

/** ให้เจ้าของร้านดู: อะไรขึ้นการ์ดหน้าแรก อะไรเป็นเมนูแนะนำ และยังขาดอะไร */
export async function shopFront(env: Env, s: Shop) {
  const t = now();
  const [menuRes, outRes, soldRes, likedRes, listedRes] = await env.DB.batch([
    env.DB.prepare(
      "SELECT id, name, price, image_key, available, options, ingredients FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL ORDER BY sort"
    ).bind(s.id),
    env.DB.prepare("SELECT id FROM ingredients WHERE shop_id = ? AND available = 0").bind(s.id),
    env.DB.prepare(
      `SELECT i.menu_item_id AS id, SUM(i.qty) AS n FROM orders o JOIN order_items i ON i.order_id = o.id
       WHERE o.shop_id = ? AND o.status = 'completed' AND o.created_at > ? GROUP BY i.menu_item_id`
    ).bind(s.id, t - 30 * 86400),
    likedMenus(env.DB, s.id),
    env.DB.prepare(`SELECT 1 AS ok FROM shops s WHERE s.id = ? AND s.status = 'approved' AND s.fee_overdue = 0 AND ${listedSql("s")}`).bind(s.id),
  ]);
  const out = new Set((outRes.results as { id: string }[]).map((r) => r.id));
  const sold = new Map((soldRes.results as { id: string; n: number }[]).map((r) => [r.id, r.n]));
  const rows = (
    menuRes.results as { id: string; name: string; price: number; image_key: string | null; available: number; options: string; ingredients: string }[]
  ).map((m) => ({
    id: m.id,
    shop_id: s.id,
    name: m.name,
    price: m.price,
    image_url: imageUrl(m.image_key),
    available: Boolean(stockItem(m, out).available),
  }));
  const by = new Map(rows.map((r) => [r.id, r]));
  const show = ({ id, name, price, image_url }: TopItem) => ({ id, name, price, image_url });
  const top = (topItems(rows, sold).get(s.id) ?? []).map((m) => ({ ...show(m), sold: sold.get(m.id) ?? 0 }));
  const liked = (likedRes.results as { id: string; n: number }[]).filter((r) => by.get(r.id)?.available).slice(0, SHOWN);
  const first = new Set([...top, ...liked].map((m) => m.id));
  const bare = rows.filter((r) => !r.image_url);
  return {
    /** ลูกค้าเห็นร้านในรายการอยู่ไหม (ไม่เกี่ยวกับร้านเปิดหรือปิด) */
    listed: listedRes.results.length > 0,
    rating: s.rating_count ? Math.round(((s.rating_sum ?? 0) / s.rating_count) * 10) / 10 : null,
    rating_count: s.rating_count ?? 0,
    top,
    /** reviews = จำนวนออเดอร์ 4–5 ดาวที่สั่งเมนูนี้ · 0 = ยังไม่มีรีวิว ใช้เมนูขายดีแทน */
    recommended: liked.length ? liked.map((r) => ({ ...show(by.get(r.id)!), reviews: r.n })) : top.map((m) => ({ ...show(m), reviews: 0 })),
    menus: rows.length,
    /** เมนูที่ยังไม่มีรูป · เมนูที่ลูกค้าเห็นก่อนอยู่บนสุด */
    no_photo: [...bare.filter((r) => first.has(r.id)), ...bare.filter((r) => !first.has(r.id))].map((r) => ({
      id: r.id,
      name: r.name,
      first: first.has(r.id),
    })),
    has: { cover: Boolean(s.image_key), about: Boolean(s.description?.trim()), pin: s.lat != null && s.lng != null, hours: parseHours(s.hours ?? null).auto },
  };
}
