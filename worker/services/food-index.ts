/**
 * ข้อมูลสำหรับค้นหา: ร้านและเมนูที่ลูกค้าเห็นได้ทั้งหมด เก็บในหน่วยความจำของ worker 30 วินาที (เท่าแคชคำตอบที่ edge)
 * พิมพ์ทีละตัวจึงไม่อ่านฐานข้อมูลซ้ำ · ร้านทดลองไม่อยู่ในนี้
 */
import type { Env, Shop } from "../types.ts";
import type { MenuDoc, ShopDoc } from "../../shared/food-search.ts";
import { groupsOf } from "../../shared/dishes.ts";
import { isShopOpen } from "../../shared/hours.ts";
import { listedSql } from "../../shared/shop-hold.ts";
import { now } from "./auth.ts";
import { imageUrl } from "./shops.ts";
import { stockItem } from "./stock.ts";

const KEEP_SEC = 30;
/** ยอดสั่ง 30 วันใช้ช่วยเรียงเท่านั้น นับใหม่ทุก 10 นาที (อ่านหลายแถว) */
const SOLD_SEC = 600;
type Row = {
  id: string;
  name: string;
  price: number;
  image_url: string | null;
  available: boolean;
  shop_id: string;
  shop_name: string;
  lat: number | null;
  lng: number | null;
  shop_open: boolean;
};
type Index = { at: number; soldAt: number; sold: Map<string, number>; shops: ShopDoc[]; menus: MenuDoc[]; rows: Map<string, Row> };
const CACHE = new WeakMap<object, Index>();

export async function foodIndex(env: Env): Promise<Index> {
  const t = now();
  const old = CACHE.get(env.DB);
  if (old && t - old.at < KEEP_SEC && t >= old.at) return old;
  const shown = `s.status = 'approved' AND s.fee_overdue = 0 AND s.demo_only = 0 AND ${listedSql("s")}`;
  const keepSold = old && t - old.soldAt < SOLD_SEC;
  const [shopRes, menuRes, outRes, soldRes] = await env.DB.batch([
    env.DB.prepare(`SELECT s.* FROM shops s WHERE ${shown}`),
    env.DB.prepare(
      `SELECT m.id, m.shop_id, m.name, m.description, m.price, m.image_key, m.available, m.options, m.ingredients
       FROM menu_items m JOIN shops s ON s.id = m.shop_id WHERE ${shown} AND m.deleted_at IS NULL ORDER BY m.shop_id, m.sort LIMIT 5000`
    ),
    env.DB.prepare("SELECT id FROM ingredients WHERE available = 0"),
    ...(keepSold
      ? []
      : [env.DB.prepare("SELECT shop_id, COUNT(*) AS n FROM orders WHERE status = 'completed' AND created_at > ? GROUP BY shop_id").bind(t - 30 * 86400)]),
  ]);
  const out = new Set((outRes.results as { id: string }[]).map((r) => r.id));
  const sold = keepSold ? old.sold : new Map((soldRes.results as { shop_id: string; n: number }[]).map((r) => [r.shop_id, r.n]));
  const names = new Map<string, string[]>();
  const menuRows = menuRes.results as {
    id: string;
    shop_id: string;
    name: string;
    description: string;
    price: number;
    image_key: string | null;
    available: number;
    options: string;
    ingredients: string;
  }[];
  for (const m of menuRows) names.set(m.shop_id, [...(names.get(m.shop_id) ?? []), m.name]);
  const raw = shopRes.results as unknown as Shop[];
  const shopOf = new Map(raw.map((s) => [s.id, { s, open: Boolean(isShopOpen(s, t)) }]));
  const rows = new Map<string, Row>();
  const menus = menuRows.map((m): MenuDoc => {
    const { s, open } = shopOf.get(m.shop_id)!;
    const available = Boolean(stockItem(m, out).available);
    rows.set(m.id, {
      id: m.id,
      name: m.name,
      price: m.price,
      image_url: imageUrl(m.image_key),
      available,
      shop_id: s.id,
      shop_name: s.name,
      lat: s.lat,
      lng: s.lng,
      shop_open: open,
    });
    return { id: m.id, shop_id: m.shop_id, name: m.name, description: m.description, ready: open && available };
  });
  const shops = raw.map((s): ShopDoc => ({
    id: s.id,
    name: s.name,
    groups: groupsOf(s, names.get(s.id) ?? []),
    ready: shopOf.get(s.id)!.open,
    rating: s.rating_count ? (s.rating_sum ?? 0) / s.rating_count : null,
    orders: sold.get(s.id) ?? 0,
  }));
  const next = { at: t, soldAt: keepSold ? old.soldAt : t, sold, shops, menus, rows };
  CACHE.set(env.DB, next);
  return next;
}

/** หมวดของร้านในรายการร้าน · ร้านทดลองไม่อยู่ในดัชนี ใช้หมวดที่ร้านเลือกไว้ */
export async function groupsByShop(env: Env) {
  const { shops } = await foodIndex(env);
  const by = new Map(shops.map((s) => [s.id, s.groups]));
  return (s: Shop) => by.get(s.id) ?? groupsOf(s, []);
}
