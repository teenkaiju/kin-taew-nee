import { listedSql } from "../../shared/shop-hold.ts";
import type { Env } from "../types.ts";
import type { SiteInfo } from "../services/site-posts.ts";
import { esc, page } from "./layout.ts";

export type Listing = { id: string; name: string };
const visible = `status = 'approved' AND demo_only = 0 AND fee_overdue = 0 AND ${listedSql()}
  AND EXISTS (SELECT 1 FROM menu_items m WHERE m.shop_id = shops.id AND m.deleted_at IS NULL)`;
export const restaurantPath = (id: string) => "/web/restaurants/" + encodeURIComponent(id);

export async function listings(env: Env) {
  const rows = await env.DB.prepare(`SELECT id, name FROM shops WHERE ${visible} ORDER BY name, id`).all<Listing>();
  return rows.results.filter(({ id }) => /^[a-zA-Z0-9_-]+$/.test(id));
}

export async function restaurantPage(env: Env, info: SiteInfo, id: string) {
  const shop = await env.DB.prepare(`SELECT id, name FROM shops WHERE id = ? AND ${visible}`).bind(id).first<Listing>();
  if (!shop) return null;
  const menu = env.DB.prepare("SELECT name, price FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL ORDER BY sort, name LIMIT 20");
  const { results } = await menu.bind(id).all<{ name: string; price: number }>();
  if (!results.length) return null;
  const names = results.slice(0, 3).map((item) => item.name);
  const examples = names.join(" • ");
  return page({
    info,
    tone: "plain",
    path: restaurantPath(id),
    title: `${shop.name} เมนูและราคา | กินแถวนี้`,
    desc: `ดูเมนูร้าน${shop.name} เช่น ${examples} ตรวจสอบคิวและวิธีรับอาหารก่อนสั่งผ่านกินแถวนี้`,
    body: `<section class="wrap news">
<a href="/web#restaurants">ดูร้านอาหารทั้งหมด</a>
<h1>${esc(shop.name)}</h1>
<h2>ตัวอย่างเมนูและราคาเริ่มต้น</h2>
<ul>${results.map((item) => `<li>${esc(item.name)} · ${(item.price / 100).toLocaleString("th-TH")} บาท</li>`).join("")}</ul>
<p>ราคาอาจเปลี่ยนตามตัวเลือก เปิดหน้าร้านเพื่อเช็กเมนูที่สั่งได้ตอนนี้และวิธีรับอาหาร</p>
<div class="row"><a class="btn orange" href="/s/${encodeURIComponent(id)}">ดูเมนูทั้งหมดและสั่งอาหาร</a></div>
</section>`,
  });
}
