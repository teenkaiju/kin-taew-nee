/** หน้าร้านสาธารณะของเว็บกลาง: รายชื่อร้าน และเมนูกับราคาของแต่ละร้าน (ให้คนค้นเจอใน Google) */
import { listedSql } from "../../shared/shop-hold.ts";
import { DAY_TH, parseHours, slotsText, type Hours } from "../../shared/hours.ts";
import { jsonLd } from "../../shared/site-name.ts";
import type { Env } from "../types.ts";
import { imageUrl } from "../services/shops.ts";
import type { SiteInfo } from "../services/site-posts.ts";
import { ORDER_URL, esc, page, pinto } from "./layout.ts";

type Row = {
  id: string;
  name: string;
  cuisine: string | null;
  description: string | null;
  image_key: string | null;
  hours: string | null;
  lat: number | null;
  lng: number | null;
  accept_pickup: number;
  accept_delivery: number;
  accept_dinein: number;
};
export type Listing = Pick<Row, "id" | "name" | "cuisine" | "image_key" | "accept_pickup" | "accept_delivery" | "accept_dinein">;

/** ร้านที่ลูกค้าเห็นในแอปและมีเมนูแล้ว · ร้านตัวอย่างของเราไม่ขึ้น เพราะคนที่ค้นเจอจะนึกว่าสั่งได้จริง */
const visible = `status = 'approved' AND demo_only = 0 AND fee_overdue = 0 AND ${listedSql()}
  AND id NOT LIKE 'demo-%' AND name NOT LIKE '%[ตัวอย่าง]%'
  AND EXISTS (SELECT 1 FROM menu_items m WHERE m.shop_id = shops.id AND m.deleted_at IS NULL)`;
const CARD = "id, name, cuisine, image_key, accept_pickup, accept_delivery, accept_dinein";
const MENU_MAX = 40;
export const LIST_PATH = "/web/restaurants";
export const restaurantPath = (id: string) => `${LIST_PATH}/${encodeURIComponent(id)}`;

export async function listings(env: Env): Promise<Listing[]> {
  const { results } = await env.DB.prepare(`SELECT ${CARD} FROM shops WHERE ${visible} ORDER BY name, id LIMIT 1000`).all<Listing>();
  return results.filter(({ id }) => /^[a-zA-Z0-9_-]+$/.test(id));
}

const ways = (s: Listing) => [s.accept_pickup && "รับที่ร้าน", s.accept_delivery && "ร้านส่ง", s.accept_dinein && "กินที่ร้าน"].filter(Boolean).join(" · ");
/** รูปจากร้าน · ยังไม่มีรูป = ปิ่นโตของแบรนด์ */
const photo = (s: Listing) => (s.image_key ? `<img src="${esc(imageUrl(s.image_key)!)}" alt="" loading="lazy" decoding="async">` : pinto("none"));

export const shopCards = (stores: Listing[]) =>
  `<ul class="cards stores">${stores
    .map(
      (s) =>
        `<li><a class="post" href="${restaurantPath(s.id)}"><span class="pic" aria-hidden="true">${photo(s)}</span><h3>${esc(s.name)}</h3><span class="meta">${esc([s.cuisine, ways(s)].filter(Boolean).join(" · "))}</span></a></li>`
    )
    .join("")}</ul>`;

export const listLd = (stores: Listing[]) => ({
  "@type": "ItemList",
  itemListElement: stores.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: s.name, url: ORDER_URL + restaurantPath(s.id) })),
});

export function restaurantsPage(info: SiteInfo, stores: Listing[]): string {
  const title = "ร้านอาหารหลัง มจพ. ทั้งหมด | กินแถวนี้";
  return page({
    info,
    tone: "plain",
    path: LIST_PATH,
    title,
    desc: "รายชื่อร้านอาหารหลัง มจพ. ที่สั่งผ่านกินแถวนี้ได้ ดูเมนูและราคาก่อนสั่ง รับเอง ให้ร้านส่ง หรือกินที่ร้าน",
    // ยังไม่มีร้าน = ไม่ให้ Google เก็บหน้าเปล่า
    noindex: !stores.length,
    ld: jsonLd({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: title,
      url: ORDER_URL + LIST_PATH,
      inLanguage: "th",
      isPartOf: { "@id": `${ORDER_URL}/#website` },
      mainEntity: stores.length ? listLd(stores) : undefined,
    }),
    body: `<section class="wrap news">
<h1>ร้านอาหารหลัง มจพ.</h1>
${stores.length ? `<p class="lead">ร้านรอบหลังมหาวิทยาลัยเทคโนโลยีพระจอมเกล้าพระนครเหนือ เลือกร้านเพื่อดูเมนูและราคาก่อนสั่ง</p>${shopCards(stores)}` : `<p class="lead">ยังไม่มีร้านในหน้านี้ ร้านใหม่จะขึ้นที่นี่</p>`}
</section>`,
  });
}

/** จันทร์ก่อน · วันติดกันที่เวลาเท่ากันรวมเป็นบรรทัดเดียว */
function openLines(h: Hours): string[] {
  const out: { from: number; to: number; time: string }[] = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const time = h.days[d].length ? slotsText(h.days[d]) : "หยุด";
    const last = out.at(-1);
    if (last?.time === time) last.to = d;
    else out.push({ from: d, to: d, time });
  }
  return out.map((x) => `${x.from === x.to ? DAY_TH[x.from] : `${DAY_TH[x.from]}–${DAY_TH[x.to]}`} ${x.time}`);
}
const EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const baht = (satang: number) => (satang / 100).toLocaleString("th-TH");

export async function restaurantPage(env: Env, info: SiteInfo, id: string): Promise<string | null> {
  const shop = await env.DB.prepare(`SELECT ${CARD}, description, hours, lat, lng FROM shops WHERE id = ? AND ${visible}`).bind(id).first<Row>();
  if (!shop) return null;
  const { results } = await env.DB.prepare(
    "SELECT name, description, price, image_key FROM menu_items WHERE shop_id = ? AND deleted_at IS NULL ORDER BY sort, name LIMIT ?"
  )
    .bind(id, MENU_MAX + 1)
    .all<{ name: string; description: string | null; price: number; image_key: string | null }>();
  const more = results.length > MENU_MAX;
  const menu = results.slice(0, MENU_MAX);
  const names = menu
    .slice(0, 3)
    .map((m) => m.name)
    .join(", ");
  const hours = parseHours(shop.hours);
  const open = hours.auto && hours.days.some((d) => d.length);
  const url = ORDER_URL + restaurantPath(id);
  const image = imageUrl(shop.image_key) ?? undefined;
  const order = `<a class="btn orange" href="/s/${encodeURIComponent(id)}">สั่งอาหารจากร้านนี้</a>`;
  return page({
    info,
    tone: "plain",
    path: restaurantPath(id),
    title: `${shop.name} เมนูและราคา | กินแถวนี้`,
    desc: `เมนูและราคาของ${shop.name} หลัง มจพ. เช่น ${names} สั่งผ่านกินแถวนี้ได้เลย`,
    image,
    ld: jsonLd({
      "@context": "https://schema.org",
      "@type": "Restaurant",
      "@id": `${url}#restaurant`,
      name: shop.name,
      url,
      image: image && ORDER_URL + image,
      description: shop.description || undefined,
      servesCuisine: shop.cuisine || undefined,
      geo: shop.lat != null && shop.lng != null ? { "@type": "GeoCoordinates", latitude: shop.lat, longitude: shop.lng } : undefined,
      openingHoursSpecification: open
        ? hours.days.flatMap((slots, d) =>
            slots.map(([a, b]) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: EN[d], opens: clock(a), closes: b >= 1440 ? "23:59" : clock(b) }))
          )
        : undefined,
      hasMenu: {
        "@type": "Menu",
        hasMenuItem: menu.map((m) => ({
          "@type": "MenuItem",
          name: m.name,
          offers: { "@type": "Offer", price: (m.price / 100).toFixed(2), priceCurrency: "THB" },
        })),
      },
    }),
    body: `<section class="wrap news store">
<a class="up" href="${LIST_PATH}">ร้านอาหารทั้งหมด</a>
<div class="split">
<div class="about">
<h1>${esc(shop.name)}</h1>
<p class="meta">${esc([shop.cuisine, ways(shop)].filter(Boolean).join(" · "))}</p>
${shop.description ? `<p class="lead">${esc(shop.description)}</p>` : ""}
${open ? `<p>${openLines(hours).map(esc).join("<br>")}</p>` : ""}
<div class="row">${order}</div>
</div>
${shop.image_key ? `<span class="pic"><img src="${esc(image!)}" alt="${esc(shop.name)}" decoding="async"></span>` : ""}
</div>
<h2 class="mid">เมนูและราคา</h2>
<ul class="menu">${menu
      .map(
        (m) =>
          `<li>${m.image_key ? `<img src="${esc(imageUrl(m.image_key)!)}" alt="" width="72" height="72" loading="lazy" decoding="async">` : ""}<span class="n"><strong>${esc(m.name)}</strong>${m.description ? `<small>${esc(m.description)}</small>` : ""}</span><span class="p">${m.price ? `${baht(m.price)} บาท` : "ฟรี"}</span></li>`
      )
      .join("")}</ul>
<p class="meta">${more ? "ยังมีเมนูอีก ดูครบได้ที่หน้าสั่งอาหาร · " : ""}ราคาเพิ่มได้ตามตัวเลือกที่เลือก</p>
</section>`,
  });
}
