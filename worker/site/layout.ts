/** โครงหน้าของเว็บกลาง (/web): HTML จากเซิร์ฟเวอร์ ไม่ใช้ JS ของแอป · สไตล์และแอนิเมชันอยู่ที่ public/site/ */
import { SITE_ORIGINS } from "../../shared/sites.ts";
import type { SiteInfo } from "../services/site-posts.ts";

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

const LID =
  '<path d="M74 200V106a6 6 0 0 1 6-6h96a6 6 0 0 1 6 6v94M110 98V82a18 18 0 0 1 36 0v16" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>';
const tier = (y: number, n: number) => `<path class="tier t${n}" d="M85 ${y}h86a4 4 0 0 1 0 8v9a8 8 0 0 1-8 8H93a8 8 0 0 1-8-8v-9a4 4 0 0 1 0-8z"/>`;
/** ปิ่นโตของแบรนด์ (3 ชั้น) */
export const pinto = (cls: string, label = "") =>
  `<svg class="pinto ${cls}" viewBox="62 54 132 158" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${LID}${tier(177, 1)}${tier(149, 2)}${tier(120, 3)}</svg>`;

export const MARK = '<span class="mark">กินแถวนี้<sup>™</sup></span>';
/** วลีที่ไม่ให้ตัดกลางคำ (ภาษาไทยไม่มีช่องว่างระหว่างคำ) */
export const keep = (...parts: string[]) => parts.map((p) => `<span class="keep">${p}</span>`).join(" ");

export const ORDER_URL = SITE_ORIGINS.customer;
export const SHOP_URL = SITE_ORIGINS.shop;
export const JOIN_URL = `${SITE_ORIGINS.shop}/shop/register`;
/** เว็บเติม Token และจ่ายค่าบริการ · ยังไม่ล็อกอินจะถามก่อนแล้วกลับมาหน้านี้ */
export const TOKEN_URL = `${SITE_ORIGINS.shop}/shop/pay`;

/** ชื่อเป็น HTML ของเราเอง · .wide ซ่อนบนมือถือ ให้ 5 เมนูอยู่บรรทัดเดียว */
const NAV: [string, string][] = [
  ["/web", "หน้าแรก"],
  ["/web/restaurants", "ร้านอาหาร"],
  ["/web/shops", 'เปิดร้าน<span class="wide">กับเรา</span>'],
  ["/web/news", 'ข่าว<span class="wide">และบล็อก</span>'],
  ["/web/apps", "ดาวน์โหลด"],
];

export type PageOpt = {
  title: string;
  desc: string;
  path: string;
  /** สีแถบบน: orange = ลูกค้า · brown = ร้านค้า · plain = ขาว */
  tone: "orange" | "brown" | "plain";
  body: string;
  notes?: string;
  image?: string;
  type?: string;
  info: SiteInfo;
  noindex?: boolean;
  /** ข้อมูลให้ Google (แท็ก JSON-LD สำเร็จรูป) */
  ld?: string;
};

export function page(o: PageOpt): string {
  const url = SITE_ORIGINS.customer + o.path;
  const image = SITE_ORIGINS.customer + (o.image ?? "/site/img/share.jpg");
  const active = ["/web/news", "/web/restaurants"].find((p) => o.path.startsWith(p)) ?? o.path;
  const owner = o.info.owner ? esc(o.info.owner) : "ผู้ให้บริการกินแถวนี้";
  return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.desc)}">
<link rel="canonical" href="${esc(url)}">
${o.noindex ? '<meta name="robots" content="noindex">\n' : ""}<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.desc)}">
<meta property="og:type" content="${o.type ?? "website"}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:locale" content="th_TH">
<meta property="og:site_name" content="กินแถวนี้">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${{ orange: "#c2410c", brown: "#7c2d12", plain: "#ffffff" }[o.tone]}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="preload" href="/site/noto-thai-400-800.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site/site.css">
<script src="/site/site.js" defer></script>${o.ld ?? ""}
</head>
<body class="${o.tone}">
<a class="skip" href="#main">ข้ามไปที่เนื้อหา</a>
<header class="top">
<div class="wrap">
<a class="brand" href="/web">${pinto("small")}${MARK}</a>
<nav aria-label="เมนูหลัก">${NAV.map(([h, n]) => `<a href="${h}"${h === active ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>
</div>
</header>
<main id="main">
${o.body}
</main>
${o.notes ?? ""}
<footer class="foot">
<div class="wrap">
<div class="who"><strong>${MARK}</strong><span>สั่งอาหารจากร้านหลัง มจพ.</span>${o.info.email ? `<a href="mailto:${esc(o.info.email)}">${esc(o.info.email)}</a>` : ""}</div>
<nav aria-label="ลิงก์ท้ายหน้า"><a href="${ORDER_URL}">สั่งอาหาร</a><a href="/web/restaurants">ร้านอาหาร</a><a href="/web/shops">เปิดร้านกับเรา</a><a href="${SHOP_URL}">เข้าเว็บร้านค้า</a><a href="${TOKEN_URL}">เติม Token</a><a href="/web/news">ข่าวและบล็อก</a><a href="/web/apps">ดาวน์โหลด</a><a href="/terms">ข้อกำหนด</a><a href="/privacy">ความเป็นส่วนตัว</a></nav>
<p class="legal">© 2569 กินแถวนี้ · “กินแถวนี้” และโลโก้ปิ่นโตเป็นเครื่องหมายการค้าของ${owner}<br>iPhone, iPad, Dynamic Island, Safari และ App Store เป็นเครื่องหมายการค้าของ Apple Inc. · Android, Chrome และ Google Play เป็นเครื่องหมายการค้าของ Google LLC</p>
</div>
</footer>
</body>
</html>`;
}
