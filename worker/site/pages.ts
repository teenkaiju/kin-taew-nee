import { LIST_PATH, listLd, shopCards, type Listing } from "./restaurants.ts";
import { jsonLd } from "../../shared/site-name.ts";
/** หน้าแรก ร้านค้า และดาวน์โหลด ของเว็บกลาง */
import { renderSVG } from "uqr";
import { PLATFORM_TIERS } from "../lib/platform-fee.ts";
import type { Post, SiteInfo } from "../services/site-posts.ts";
import { esc, JOIN_URL, keep, ORDER_URL, page, pinto, SHOP_URL, TOKEN_URL } from "./layout.ts";
import { DISH, GP, notebook, PER_DAY, plate, satang, type NoteCtx } from "./notes.ts";
import { postCards } from "./news.ts";

const img = (name: string, alt: string, cls = "", lazy = true) =>
  `<img class="${cls}" src="/site/img/${name}.webp" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ""} width="640" height="640" decoding="async">`;
const phone = (name: string, alt: string, cls = "", lazy = true) =>
  `<div class="phone ${cls}"><img src="/site/img/${name}.webp" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ""} width="640" height="1385" decoding="async"></div>`;
const board = `<div class="screen" data-in><img src="/site/img/orders.webp" alt="หน้าออเดอร์ของร้านบนคอมพิวเตอร์ แบ่งเป็นใหม่ กำลังทำ และพร้อมแล้ว" loading="lazy" width="1800" height="1125" decoding="async"></div>`;
const arrow =
  '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

const WAYS = [
  {
    id: "pickup",
    name: "รับที่ร้าน",
    head: keep("เสร็จแล้ว", "ค่อยเดินไป"),
    text: "บอกรหัสรับอาหารแล้วหยิบไปได้เลย บางร้านนัดเวลารับล่วงหน้าได้ด้วย",
    pic: "chicken",
    alt: "ข้าวมันไก่",
  },
  {
    id: "delivery",
    name: "ร้านส่ง",
    head: keep("ปักหมุดหอ", "หรือตึกเรียน"),
    text: "เห็นค่าส่งก่อนจ่ายเงิน คนของร้านเป็นคนมาส่ง และรู้ทันทีเมื่อมาถึง",
    pic: "noodle",
    alt: "ก๋วยเตี๋ยวน้ำข้น",
  },
  { id: "dinein", name: "กินที่ร้าน", head: keep("สแกน QR", "ที่โต๊ะ"), text: "สั่งจากมือถือ สั่งเพิ่มอีกรอบได้โดยไม่ต้องลุก", pic: "somtam", alt: "ส้มตำไทย" },
];

/** ร้านในหน้าแรก ที่เหลืออยู่หน้ารวม (เจ้าของสั่ง 28 ธ.ค. 2569: โชว์แค่ 3) */
const HOME_SHOPS = 3;
/** มีเกิน 3 ร้าน = เลื่อนไปชุดถัดไปทุกวันตอนเที่ยงคืนเวลาไทย ทุกร้านได้ขึ้นเท่ากัน */
export function shopsOfDay<T>(stores: T[], epochSec: number): T[] {
  if (stores.length <= HOME_SHOPS) return stores;
  const from = Math.floor((epochSec + 7 * 3600) / 86400) * HOME_SHOPS;
  return Array.from({ length: HOME_SHOPS }, (_, i) => stores[(from + i) % stores.length]);
}

export function homePage(info: SiteInfo, c: NoteCtx, posts: Post[], stores: Listing[] = []): string {
  const n = notebook(c);
  const p = plate();
  const today = shopsOfDay(stores, c.now);
  const body = `
<section class="hero">
<div class="wrap">
<div class="say">
<h1>${keep("วันนี้กินอะไรดี", "หลัง มจพ.")}</h1>
<p class="lead">สั่งอาหารจากร้านหลัง มจพ. จ่ายพร้อมเพย์เข้าบัญชีร้านโดยตรง${n.ref("direct")} แล้วเดินไปรับ ให้ร้านส่ง หรือนั่งกินที่ร้านก็ได้${n.ref("ways")}</p>
<div class="row"><a class="btn white" href="${ORDER_URL}">สั่งอาหารเลย</a><a class="btn line" href="/web/shops">เปิดร้านกับเรา</a></div>
<p>ใช้บนเว็บได้ทันที ดูเมนูได้โดยไม่ต้องสมัคร</p>
</div>
<div class="stage">
<div class="disc" aria-hidden="true"></div>
${phone("shop", "หน้าร้านข้าวมันไก่ในแอป แสดงโปรโมชัน จำนวนคิว ค่าส่ง และเมนู", "main", false)}
<div class="dish a" data-drift="-0.07">${img("kaprao", "ข้าวกะเพราไข่ดาว", "", false)}</div>
<div class="dish b" data-drift="-0.13">${img("noodle", "ก๋วยเตี๋ยวน้ำข้น", "", false)}</div>
<div class="live" data-live data-step="3" data-drift="-0.04">${pinto("fill")}<span><strong data-live-title>อาหารพร้อมแล้ว</strong><span data-live-sub>รหัสรับ 4821</span></span></div>
</div>
</div>
</section>

${
  stores.length
    ? `<section class="wrap nearby" id="restaurants">
<div class="between" data-in><div><h2 class="mid">ร้านอาหารหลัง มจพ.</h2><p class="lead">ร้านรอบหลังมหาวิทยาลัยเทคโนโลยีพระจอมเกล้าพระนครเหนือ เลือกร้านเพื่อดูเมนูและราคาก่อนสั่ง</p></div><a class="btn orange" href="${LIST_PATH}">ดูร้านอาหารทั้งหมด</a></div>
${shopCards(today)}
</section>`
    : ""
}
<section class="wrap ways">
<div class="head" data-in><h2>${keep("ปิ่นโตเดียว", "กินได้ 3 แบบ")}</h2><p>แต่ละร้านเลือกเปิดเองว่ารับแบบไหน แตะแต่ละชั้นเพื่อดู</p></div>
<div class="split" data-ways>
<div class="stack" data-in>
<svg class="handle" viewBox="0 0 190 80" aria-hidden="true"><path d="M12 80V54a14 14 0 0 1 14-14h138a14 14 0 0 1 14 14v26M64 38a31 28 0 0 1 62 0" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"/></svg>
<div class="tiers" role="group" aria-label="วิธีรับอาหาร">${WAYS.map((w, i) => `<button type="button" data-way="${w.id}" aria-pressed="${i === 0}" aria-controls="way-${w.id}"><span>${w.name}</span>${arrow}</button>`).join("")}</div>
</div>
<div class="shown" aria-live="polite">${WAYS.map((w, i) => `<div class="way${i === 0 ? " on" : ""}" id="way-${w.id}">${img(w.pic, w.alt)}<div><h3>${w.head}</h3><p>${w.text}</p></div></div>`).join("")}</div>
</div>
</section>

<section class="peach" id="how">
<div class="wrap">
<h2 data-in>${keep("สั่ง 4 ขั้น", "เงินเข้าร้านโดยตรง")}</h2>
<ol class="steps">
<li data-in><div class="toy" aria-hidden="true"><div class="t-menu">${img("chicken", "")}<span><strong>ข้าวมันไก่ต้ม</strong>40 บาท</span><i>+</i></div></div><h3>1. เลือกเมนู</h3><p>ใส่ตัวเลือกและหมายเหตุได้ เช่น ไม่เอาแตงกวา</p></li>
<li data-in><div class="toy" aria-hidden="true"><div class="t-qr"><svg width="84" height="84" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM14 14h3v3h-3zM20 14v3M14 20h2M19 20h2"/></svg><span>ยอดโอน<strong>40 บาท</strong></span></div></div><h3>2. สแกนจ่ายพร้อมเพย์</h3><p>QR ใส่ยอดไว้ให้แล้ว ใช้แอปธนาคารไหนก็ได้</p></li>
<li data-in><div class="toy" aria-hidden="true"><div class="t-slip"><i><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path class="tick" pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg></i><span><strong>โอนเงินสำเร็จ</strong>แนบสลิปแล้ว</span></div></div><h3>3. แนบสลิป</h3><p>ระบบช่วยตรวจ QR บนสลิป แล้วร้านกดรับออเดอร์</p></li>
<li data-in><div class="toy" aria-hidden="true"><div class="t-queue"><span>ก่อนหน้าคุณ<strong>2 คิว</strong></span><svg class="steam" width="46" height="60" viewBox="0 0 46 60" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M11 44c-8-9 7-14 0-25"/><path d="M24 44c-8-9 7-14 0-25"/><path d="M37 44c-8-9 7-14 0-25"/></svg></div></div><h3>4. รอตามคิว</h3><p>เห็นว่าก่อนหน้าคุณมีกี่คิว และแชทถามร้านได้</p></li>
</ol>
<p class="aside" data-in><strong>ถ้าร้านรับออเดอร์ไม่ได้</strong> ร้านโอนเงินคืนให้ภายใน 24 ชั่วโมงพร้อมสลิป${n.ref("refund")}</p>
</div>
</section>

<section class="wrap split toss" data-toss>
<div data-in><h2>${keep("คิดไม่ออก", "เขย่าปิ่นโตเลย")}</h2><p class="lead">ในแอป ปิ่นโตจะสุ่มจากร้านที่เปิดอยู่ตอนนี้ ลองเขย่าตรงนี้ดูก่อนได้</p><button class="btn dark" type="button" data-toss-go>เขย่าเลย</button></div>
<div class="box">${pinto("big", "ปิ่นโต")}<div class="got" role="status">${[
    ["chicken", "ข้าวมันไก่"],
    ["noodle", "ก๋วยเตี๋ยวน้ำข้น"],
    ["somtam", "ส้มตำไทย"],
    ["kaprao", "กะเพราไข่ดาว"],
  ]
    .map(([f, name]) => `<figure hidden>${img(f, "")}<figcaption>${name}</figcaption></figure>`)
    .join("")}</div></div>
</section>

<section class="wrap more">
<h2 class="mid" data-in>ยังมีอีกหลายอย่าง</h2>
<dl class="list">${[
    ["ค้นจากชื่อเมนู", "พิมพ์ว่าอยากกินอะไร แล้วเห็นทุกร้านที่มีเมนูนั้น"],
    ["สั่งเหมือนเดิม", "เมนูที่เคยสั่งอยู่หน้าแรก กดสั่งซ้ำได้ทันที"],
    ["แชทกับร้าน", "ถามก่อนสั่งได้ คุยต่อได้อีก 24 ชั่วโมงหลังออเดอร์จบ"],
    ["โค้ดและโปรของร้าน", "ชุดคอมโบ ซื้อครบลด และซื้อ 1 แถม 1 อยู่ในหน้าร้าน"],
    ["รีวิวจากคนที่สั่งจริง", "เขียนได้เฉพาะคนที่ออเดอร์สำเร็จแล้ว"],
    ["สถานะบนหน้าจอล็อก", `แอป iPhone โชว์คิวและรหัสรับโดยไม่ต้องปลดล็อก${n.ref("soon")}`],
  ]
    .map(([a, b]) => `<div data-in><dt>${a}</dt><dd>${b}</dd></div>`)
    .join("")}</dl>
</section>

<section class="brownband">
<div class="wrap">
<div class="between" data-in><div><h2>มีร้านอยู่แถวนี้ใช่ไหม</h2><p class="lead">ไม่หักเปอร์เซ็นต์จากยอดขาย เงินเข้าบัญชีร้านโดยตรง${c.free ? ` และใช้ฟรี ${c.free} เดือนแรก${n.ref("free")}` : ""}</p></div><a class="btn white" href="/web/shops">ดูรายละเอียดสำหรับร้าน</a></div>
<div class="facts"><p data-in><strong><span data-count="${satang(p.ours)}">${satang(p.ours)}</span> สตางค์</strong>ค่าบริการต่อออเดอร์ เมื่อขายวันละ ${PER_DAY} ออเดอร์${n.ref("fee")}</p><p data-in><strong>0%</strong>ที่หักจากยอดขายของร้าน</p><p data-in><strong>คิวเดียว</strong>รวมลูกค้าหน้าร้านและออนไลน์</p></div>
${board}
</div>
</section>
${posts.length ? `<section class="wrap latest"><div class="between" data-in><h2 class="mid">ข่าวล่าสุด</h2><a href="/web/news">ดูทั้งหมด</a></div><div class="cards">${postCards(posts.slice(0, 3))}</div></section>` : ""}
<section class="wrap split faq">
<h2 data-in>คำถามที่เจอบ่อย</h2>
<div class="qa" data-in>${[
    ["สั่งอาหารไว้แล้วไปรับที่ร้านได้ไหม", "เลือกร้านที่เปิดให้รับเอง สั่งและชำระเงิน แล้วดูคิวในหน้าออเดอร์ เมื่อร้านแจ้งว่าอาหารพร้อม ให้แสดงรหัสรับที่ร้าน"],
    ["อยากให้ร้านส่งอาหาร ต้องดูอะไรบ้าง", "เลือกร้านที่มีบริการส่ง ระบุจุดรับ แล้วตรวจสอบว่าร้านส่งถึงหรือไม่และค่าส่งเท่าไรก่อนจ่ายเงิน"],
    ["ต้องโหลดแอปก่อนไหม", "ไม่ต้อง เปิดเว็บแล้วสั่งได้เลย จะเพิ่มลงหน้าจอโฮมไว้กดเหมือนแอปก็ได้"],
    ["จ่ายเงินสดได้ไหม", "ตอนนี้จ่ายผ่านพร้อมเพย์ บางร้านเปิดให้จ่ายตรงด้วยเป๋าตัง เฉพาะตอนรับที่ร้านหรือกินที่ร้าน"],
    ["ยกเลิกแล้วได้เงินคืนไหม", "ถ้าร้านยังไม่กดรับ ยกเลิกได้และได้คืนเต็มจำนวน ถ้าร้านรับแล้วให้คุยกับร้านในแชท"],
    ["ใครเป็นคนมาส่ง", "คนของร้านเอง แต่ละร้านตั้งระยะและค่าส่งเอง"],
  ]
    .map(([q, a], i) => `<details${i ? "" : " open"}><summary>${q}</summary><p>${a}</p></details>`)
    .join("")}</div>
</section>`;
  return page({
    title: "กินแถวนี้ | สั่งอาหารหลัง มจพ. รับเองหรือให้ร้านส่ง",
    desc: "ดูเมนูและราคาร้านอาหารหลัง มจพ. สั่งผ่านเว็บ จ่ายพร้อมเพย์เข้าร้านโดยตรง เช็กคิวแล้วไปรับเอง ให้ร้านส่ง หรือนั่งกินที่ร้าน",
    path: "/web",
    ld: jsonLd({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "กินแถวนี้ | สั่งอาหารหลัง มจพ. รับเองหรือให้ร้านส่ง",
      url: ORDER_URL + "/web",
      inLanguage: "th",
      isPartOf: { "@id": ORDER_URL + "/#website" },
      mainEntity: stores.length ? listLd(today) : undefined,
    }),
    tone: "orange",
    body,
    notes: n.render("pics"),
    info,
  });
}

const tierName = (i: number) => {
  const from = i ? PLATFORM_TIERS[i - 1].max + 1 : 0;
  const to = PLATFORM_TIERS[i].max;
  const f = (v: number) => v.toLocaleString("en-US");
  return Number.isFinite(to) ? `${f(from)} ถึง ${f(to)}` : `มากกว่า ${f(from - 1)}`;
};

export function shopsPage(info: SiteInfo, c: NoteCtx): string {
  const n = notebook(c);
  const p = plate();
  const cut = ((p.gpCut / DISH) * 360).toFixed(1);
  const body = `
<section class="hero shop">
<div class="wrap">
<div class="say">
<h1>${keep("ออเดอร์เข้าจอเดียว", "เงินเข้าบัญชีร้าน")}</h1>
<p class="lead">ใช้กับมือถือ แท็บเล็ต หรือคอมที่มีอยู่แล้ว ไม่ต้องซื้อเครื่องเพิ่ม และไม่หักเปอร์เซ็นต์จากยอดขาย${n.ref("direct")}</p>
<div class="row"><a class="btn white" href="${JOIN_URL}">สมัครเปิดร้าน</a>${c.free ? `<strong class="free">ใช้ฟรี ${c.free} เดือนแรก${n.ref("free")}</strong>` : ""}</div>
</div>
${board}
</div>
</section>

<section class="wrap split tools">
${phone("ordersm", "แอปร้านค้าบนมือถือ แสดงออเดอร์ใหม่และปุ่มตรวจสลิป", "side")}
<div><h2 data-in>${keep("ช่วงเที่ยงคนเยอะ", "ก็รู้ว่าต้องทำอะไรก่อน")}</h2>
<dl class="list one">${[
    ["ออเดอร์ใหม่มีเสียงเตือน", "เห็นหมายเหตุและอาหารที่แพ้บนการ์ดทันที พร้อมเวลาที่ลูกค้ารอมาแล้ว"],
    ["ช่วยตรวจสลิปก่อนรับ", "เช็ก QR บนสลิป ยอดเงิน เวลา และสลิปซ้ำ ร้านดูยอดในแอปธนาคารแล้วกดรับเอง"],
    ["วัตถุดิบหมด กดครั้งเดียว", "ไก่หมด ทุกเมนูที่ใช้ไก่ก็ปิดให้พร้อมกัน"],
    ["ขายหน้าร้านก็ลงคิวเดียวกัน", "คนที่เดินมาสั่งกับคนที่สั่งผ่านแอป เรียงอยู่ในกระดานเดียว"],
  ]
    .map(([a, b]) => `<div data-in><dt>${a}</dt><dd>${b}</dd></div>`)
    .join("")}</dl></div>
</section>

<section class="wrap plates" id="fee">
<h2 data-in>${keep(`ขายจานละ ${DISH} บาท`, "ร้านได้กี่บาท")}</h2>
<div class="pair">
<div class="plate ours" data-in><strong>กินแถวนี้</strong>${img("kaprao", "จานข้าวกะเพราไข่ดาวเต็มจาน")}<b data-count="${p.get.toFixed(2)}">${p.get.toFixed(2)}</b><span>บาท ได้เกือบเต็มจาน</span><em>ค่าบริการแค่ ${satang(p.ours)} สตางค์${n.ref("fee")}</em></div>
<div class="plate gp" data-in style="--cut:${cut}deg"><strong>แอปที่หัก GP ${GP}%${n.ref("gp")}</strong><div class="pie" role="img" aria-label="จานเดียวกัน หายไปเกือบหนึ่งในสาม">${img("kaprao", "", "rest")}${img("kaprao", "", "slice")}</div><b data-count="${p.gpGet.toFixed(2)}">${p.gpGet.toFixed(2)}</b><span>บาท</span><em>หายไป ${p.gpCut.toFixed(2)} บาท</em></div>
</div>
<details class="tiertable"><summary>ดูค่าบริการทุกขั้น</summary><table><thead><tr><th scope="col">ออเดอร์สำเร็จต่อเดือน</th><th scope="col">ค่าบริการ</th></tr></thead><tbody>${PLATFORM_TIERS.map((t, i) => `<tr><th scope="row">${tierName(i)}</th><td>${t.fee} บาท</td></tr>`).join("")}</tbody></table></details>
</section>

<section class="peach">
<div class="wrap">
<h2 data-in>${keep("เรื่องที่ร้านเจอทุกวัน", "แอปช่วยได้")}</h2>
<ul class="help">${[
    ["ลูกค้าโทรมาถามว่าเสร็จหรือยัง", "ลูกค้าเห็นคิวเอง", "จำนวนคิวลดลงทุกครั้งที่ร้านกดเสร็จ"],
    ["ออเดอร์ถล่มตอนเที่ยง", "เปิดโหมดร้านยุ่ง", "บวกเวลาทำ 10 หรือ 20 นาที หรือพักส่งชั่วคราว แล้วกลับเป็นปกติเอง"],
    ["จดออเดอร์โต๊ะผิด", "แปะ QR ที่โต๊ะ", "ลูกค้าสั่งและจ่ายจากมือถือ ครัวเห็นเลขโต๊ะบนการ์ด"],
    ["ตอบแชทซ้ำๆ", "ใช้ข้อความด่วน", "เก็บได้ 8 ข้อความ และตอบเองเมื่อร้านปิด"],
    ["อยากขายช่วงบ่ายให้ได้มากขึ้น", "ตั้งโปรเองได้ 4 แบบ", "ชุดคอมโบ ลดราคา ซื้อครบลด และซื้อ 1 แถม 1"],
    ["ไม่รู้ว่าเมนูไหนขายดี", "ดูรายงานยอดขาย", "รายชั่วโมงของวันนี้ 7 วัน และเดือนนี้ พร้อมเมนูขายดี"],
  ]
    .map(([a, b, d]) => `<li data-in><span>${a}</span><h3>${b}</h3><p>${d}</p></li>`)
    .join("")}</ul>
<h2 class="mid" data-in>${keep("แต่ละคนเห็นเฉพาะ", "งานของตัวเอง")}</h2>
<ul class="help roles"><li class="owner" data-in><h3>เจ้าของร้าน</h3><p>เห็นทุกอย่าง ยอดขาย โปรโมชัน รีวิว พร้อมเพย์ และจัดการพนักงาน</p></li><li data-in><h3>หน้าร้านและครัว</h3><p>รับออเดอร์ ตรวจสลิป แชท และกดของหมด ไม่เห็นยอดขายรวม</p></li><li data-in><h3>คนส่ง</h3><p>เห็นเฉพาะงานที่ได้รับมอบ พร้อมแผนที่ แชท และปุ่มส่งถึงแล้ว</p></li></ul>
</div>
</section>

<section class="wrap join">
<h2 data-in>เปิดร้านใน 3 ขั้น</h2>
<ol class="steps three"><li data-in><h3>1. กรอกข้อมูลร้าน</h3><p>ชื่อร้าน พร้อมเพย์ และตำแหน่งบนแผนที่ ถ้ามีโค้ดจากทีมงานหรือร้านเพื่อน ใส่ได้ในขั้นนี้</p></li><li data-in><h3>2. รอทีมงานตรวจ</h3><p>ปกติไม่เกิน 1 วันทำการ${n.ref("review")} ระหว่างรอ ลงเมนูและตั้งเวลาเปิดปิดไว้ก่อนได้</p></li><li data-in><h3>3. เปิดรับออเดอร์</h3><p>ร้านขึ้นให้ลูกค้าแถวนี้เห็น${c.free ? " ช่วงใช้ฟรีเริ่มนับตั้งแต่ทีมงานอนุมัติ" : ""}</p></li></ol>
<a class="btn brown" href="${JOIN_URL}">สมัครเปิดร้าน</a>
<p class="have">มีร้านอยู่แล้ว <a href="${SHOP_URL}">เข้าเว็บร้านค้า</a> <a href="${TOKEN_URL}">เติม Token</a></p>
</section>`;
  return page({
    title: "เปิดร้านกับกินแถวนี้ | ระบบรับออเดอร์ออนไลน์สำหรับร้านอาหารหลัง มจพ.",
    desc: `รับออเดอร์จากลูกค้าหลัง มจพ. เงินเข้าบัญชีร้านโดยตรง ไม่หักเปอร์เซ็นต์จากยอดขาย${c.free ? ` ใช้ฟรี ${c.free} เดือนแรก` : ""}`,
    path: "/web/shops",
    tone: "brown",
    body,
    notes: n.render("pics"),
    info,
  });
}

const qr = (url: string, label: string) =>
  `<div class="qr" role="img" aria-label="${label}">${renderSVG(url, { border: 1, blackColor: "#1c1917", whiteColor: "#ffffff" })}</div>`;

export function appsPage(info: SiteInfo, c: NoteCtx): string {
  const n = notebook(c);
  const app = (cls: string, icon: string, name: string, who: string, url: string) =>
    `<article class="app ${cls}" data-in><img class="icon" src="${icon}" alt="" width="124" height="124"><div><h2>${name}</h2><p>${who}</p></div><div class="get"><div><a class="btn white" href="${url}">เปิดบนเว็บ</a><span>iPhone และ iPad <strong>เร็วๆ นี้</strong>${n.ref("soon")}</span><span>Android <strong>เร็วๆ นี้</strong></span></div>${qr(url, `QR เปิดเว็บ${name}`)}</div></article>`;
  const body = `
<section class="wrap apps">
<div class="head"><h1>เลือกแอปของคุณ</h1><p class="lead">ใช้บนเว็บได้เลยวันนี้ ส่วนแอปบนสโตร์กำลังเตรียมส่งตรวจ</p></div>
<div class="pair">${app("cust", "/icons/icon-512.png", "กินแถวนี้", "สำหรับคนสั่งอาหาร", ORDER_URL)}${app("shop", "/icons/shop/icon-512.png", "กินแถวนี้ ร้านค้า", "สำหรับเจ้าของร้าน พนักงาน และคนส่ง", SHOP_URL)}</div>
<article class="app token" data-in>${pinto("big")}<div><h2>เติม Token และจ่ายค่าบริการ</h2><p>สำหรับเจ้าของร้าน เติมไว้ลงโฆษณา ดูบิล และโหลดใบเสร็จ ล็อกอินด้วยบัญชีร้านค้าเดิม</p><a class="btn brown" href="${TOKEN_URL}">เปิดหน้าเติม Token</a></div>${qr(TOKEN_URL, "QR เปิดหน้าเติม Token")}</article>
</section>
<section class="peach"><div class="wrap split">
<h2 data-in>${keep("ระหว่างรอ", "ใส่ไว้บนหน้าจอโฮมได้")}</h2>
<div class="qa" data-in><details open><summary>iPhone และ iPad</summary><ol><li>เปิดเว็บด้วย Safari</li><li>แตะปุ่มแชร์</li><li>เลือก “เพิ่มไปยังหน้าจอโฮม”</li></ol></details><details><summary>Android</summary><ol><li>เปิดเว็บด้วย Chrome</li><li>แตะเมนูจุดสามจุด</li><li>เลือก “เพิ่มลงในหน้าจอหลัก”</li></ol></details></div>
</div></section>
<section class="wrap extra">
<h2 data-in>${keep("แอป iPhone", "จะมีเพิ่มจากเว็บ")}</h2>
<div class="trio"><div data-in><div class="toy tall dark" aria-hidden="true"><div class="t-ready">อาหารพร้อมแล้ว<strong>4821</strong></div></div><h3>สถานะบนหน้าจอล็อก</h3><p>ดูคิวและรหัสรับได้จากหน้าจอล็อกและ Dynamic Island</p></div><div data-in><div class="toy tall tint" aria-hidden="true"><div class="t-widget">ออเดอร์ใหม่<strong>3</strong></div></div><h3>วิดเจ็ตบนหน้าจอโฮม</h3><p>ลูกค้าดูออเดอร์ล่าสุด ร้านดูออเดอร์ที่รออยู่ โดยไม่ต้องเปิดแอป</p></div><div data-in><div class="toy tall deep" aria-hidden="true"><svg class="bell" width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7zM10 20a2 2 0 0 0 4 0"/></svg></div><h3>แจ้งเตือนจากแอปโดยตรง</h3><p>อนุญาตครั้งเดียว ไม่ต้องเพิ่มเว็บลงหน้าจอโฮมก่อน${n.ref("push")}</p></div></div>
</section>`;
  return page({
    title: "ดาวน์โหลดกินแถวนี้และเปิดใช้บนเว็บ สำหรับลูกค้าและร้านค้า",
    desc: "เปิดใช้กินแถวนี้สำหรับลูกค้าและร้านค้าบนเว็บได้ทันที แอป iPhone และ Android กำลังมา",
    path: "/web/apps",
    tone: "plain",
    body,
    notes: n.render(),
    info,
  });
}
