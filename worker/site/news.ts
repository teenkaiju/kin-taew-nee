/** ข่าวและบล็อกของเว็บกลาง: หน้ารวม และหน้าอ่าน */
import { POST_CATEGORIES, postSummary, type PostBlock } from "../../shared/site-posts.ts";
import type { Post, SiteInfo } from "../services/site-posts.ts";
import { imageUrl } from "../services/shops.ts";
import { bkkDay, thaiMonthShort } from "../lib/bkk-time.ts";
import { esc, page } from "./layout.ts";
import { articleLd } from "./seo.ts";

export const postDate = (t: number) => {
  const d = bkkDay(t);
  return `${Number(d.slice(8))} ${thaiMonthShort(d.slice(0, 7))} ${Number(d.slice(0, 4)) + 543}`;
};
const meta = (p: Post) => `${POST_CATEGORIES[p.category]} · <time datetime="${bkkDay(p.publish_at!)}">${postDate(p.publish_at!)}</time>`;

const cover = (p: Post) =>
  p.cover_key
    ? `<img src="${esc(imageUrl(p.cover_key)!)}" alt="" loading="lazy" decoding="async">`
    : `<span class="big">${esc(p.cover_big || POST_CATEGORIES[p.category])}${p.cover_small ? `<small>${esc(p.cover_small)}</small>` : ""}</span>`;

export const postCards = (posts: Post[]) =>
  posts
    .map(
      (p) =>
        `<a class="post" data-in data-cat="${p.category}" href="/web/news/${esc(p.slug)}"><span class="pic ${p.category}" aria-hidden="true">${cover(p)}</span><span class="meta">${meta(p)}</span><h3>${esc(p.title)}</h3></a>`
    )
    .join("");

export function newsPage(info: SiteInfo, posts: Post[]): string {
  const [first, ...rest] = posts;
  const cats = [...new Set(posts.map((p) => p.category))];
  const press = `<section class="peach press"><div class="wrap split"><div data-in><h2 class="mid">สำหรับสื่อและผู้เขียน</h2><p class="lead">ใช้โลโก้และภาพหน้าจอประกอบข่าวได้ กรุณาอย่าเปลี่ยนสีหรือสัดส่วนโลโก้</p>${info.press ? `<p>ติดต่อสื่อ <a href="mailto:${esc(info.press)}">${esc(info.press)}</a></p>` : ""}</div><ul data-in><li><span><img src="/icons/icon-192.png" alt="" width="52" height="52"><strong>โลโก้แอปลูกค้า</strong></span><a href="/icons/icon-512.png" download="kintaewnee-logo.png">ดาวน์โหลด PNG</a></li><li><span><img src="/icons/shop/icon-192.png" alt="" width="52" height="52"><strong>โลโก้แอปร้านค้า</strong></span><a href="/icons/shop/icon-512.png" download="kintaewnee-shop-logo.png">ดาวน์โหลด PNG</a></li><li><strong>โลโก้ทุกแบบ</strong><a href="/site/logo-kit.zip" download="kintaewnee-logos.zip">ดาวน์โหลด SVG</a></li><li><strong>ภาพหน้าจอทั้งสองแอป</strong><a href="/site/press.zip" download="kintaewnee-screens.zip">ดาวน์โหลด ZIP</a></li></ul></div></section>`;
  const body = `
<section class="wrap news">
<h1>ข่าวจากกินแถวนี้</h1>
${
  first
    ? `<a class="lead-post" href="/web/news/${esc(first.slug)}"><span class="pic ${first.category}" aria-hidden="true">${cover(first)}</span><span class="txt"><span class="meta">${meta(first)}</span><h2>${esc(first.title)}</h2><p>${esc(postSummary(first))}</p></span></a>`
    : `<p class="lead">ยังไม่มีข่าว เรื่องใหม่จะขึ้นที่หน้านี้</p>`
}
${
  rest.length
    ? `${cats.length > 1 ? `<div class="chips" role="group" aria-label="เลือกหมวด" data-filter hidden><button type="button" data-cat="" aria-pressed="true">ทั้งหมด</button>${cats.map((c) => `<button type="button" data-cat="${c}" aria-pressed="false">${POST_CATEGORIES[c]}</button>`).join("")}</div>` : ""}<div class="cards">${postCards(rest)}</div>`
    : ""
}
</section>
${press}`;
  return page({ title: "ข่าวและบล็อก กินแถวนี้", desc: "อัปเดตแอป เรื่องสำหรับร้านค้า และข่าวประชาสัมพันธ์จากกินแถวนี้", path: "/web/news", tone: "plain", body, info });
}

const lines = (s: string) => esc(s).replace(/\n/g, "<br>");
export function blockHtml(b: PostBlock): string {
  switch (b.t) {
    case "h":
      return b.text ? `<h2>${esc(b.text)}</h2>` : "";
    case "p":
      return b.text ? `<p>${lines(b.text)}</p>` : "";
    case "quote":
      return b.text ? `<blockquote>${lines(b.text)}</blockquote>` : "";
    case "img":
      return `<figure data-in><img src="${esc(imageUrl(b.key)!)}" alt="${esc(b.alt)}" loading="lazy" decoding="async"></figure>`;
    case "btn":
      return b.text && b.url ? `<a class="btn orange" href="${esc(b.url)}">${esc(b.text)}</a>` : "";
  }
}

export function articlePage(info: SiteInfo, p: Post, others: Post[]): string {
  const body = `
<article class="article">
<p class="meta">${meta(p)}</p>
<h1>${esc(p.title)}</h1>
${p.cover_key ? `<figure><img src="${esc(imageUrl(p.cover_key)!)}" alt="" decoding="async"></figure>` : ""}
${p.blocks.map(blockHtml).join("\n")}
</article>
${others.length ? `<section class="peach"><div class="wrap"><h2 class="mid">อ่านต่อ</h2><div class="cards">${postCards(others)}</div></div></section>` : ""}`;
  const image = p.cover_key ? imageUrl(p.cover_key)! : undefined;
  return page({
    title: `${p.title} · กินแถวนี้`,
    desc: postSummary(p),
    path: `/web/news/${p.slug}`,
    tone: "plain",
    type: "article",
    image,
    ld: articleLd(p, postSummary(p), image),
    body,
    info,
  });
}
