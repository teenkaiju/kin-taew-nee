// เซิร์ฟเวอร์จำลองสำหรับวัดความลื่น (branch perf-lab เท่านั้น ไม่รวมเข้า main)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const PORT = Number(process.env.PORT ?? 8123);
const API_MS = Number(process.env.API_MS ?? 250);
const DIST = process.env.DIST;
const SIGNED_IN = process.env.SIGNED_IN === "1";
const IMG = path.join(import.meta.dirname, "img");
const CUISINES = ["ข้าวมันไก่", "ก๋วยเตี๋ยว", "ตามสั่ง", "ชานม กาแฟ", "ของหวาน", "ของทานเล่น"];
const tiers = { min_order: 5000, fee_tiers: [{ up_to_km: 1, fee: 1000 }, { up_to_km: 3, fee: 2000 }], rules: [{ type: "free_over", min_subtotal: 20000 }] };
const N = 40;
const shops = Array.from({ length: N }, (_, i) => ({
  id: `s${i}`, image_url: `/api/img/images/p${i}.jpeg`, name: `ร้านทดสอบ ${i + 1}`, cuisine: CUISINES[i % 6], lat: 13.8199 + i * 0.0004, lng: 100.513 + i * 0.0003,
  description: "อาหารจานเดียว ทำสดทุกจาน", is_open: i % 9 !== 8, sponsored: i < 2, methods: { pickup: true, delivery: i % 3 !== 2, dinein: i % 2 === 0 },
  delivery_summary: "", delivery: tiers, prep_minutes: 10 + (i % 4) * 5, rating: 4 + (i % 10) / 10, rating_count: 5 + i * 3, queue_count: i % 4, queue_minutes: 4, closure: null,
}));
const detail = (id) => {
  const s = shops.find((x) => x.id === id) ?? shops[0];
  return {
    shop: { ...s, hours: { auto: false, days: [[], [], [], [], [], [], []] }, pickup_slots: false, payshop: null, busy: { extra_min: 0, delivery_paused_until: null, delivery_offered: true } },
    categories: [{ id: "c1", name: "จานเดียว" }, { id: "c2", name: "เครื่องดื่ม" }],
    items: Array.from({ length: 40 }, (_, i) => ({ id: `${s.id}-m${i}`, category_id: i % 3 ? "c1" : "c2", name: `เมนู ${i + 1}`, description: "รสเข้มข้น", price: 4500 + i * 100, available: 1, image_url: `/api/img/images/m${i}.jpeg`, options: [] })),
    promos: [], deals: {},
  };
};
const orders = Array.from({ length: 12 }, (_, i) => ({ id: `o${i}`, code: `A${100 + i}`, status: i ? "completed" : "preparing", method: "pickup", total: 9000 + i * 500, shop_name: shops[i].name, created_at: 1797900000 - i * 86400, pickup_code: null, reject_reason: null, item_count: 2, item_summary: "ข้าวมันไก่ x2 · น้ำเปล่า x1", refund_status: null }));
function api(p) {
  if (p === "/shops") return { shops };
  if (p === "/banners") return { banners: [0, 1, 3, 4].map((i) => ({ id: `b${i}`, shop_id: `s${i}`, shop_name: shops[i].name, image_url: `/api/img/images/b${i}.jpeg`, weight: 40, new_shop: false })) };
  if (p === "/status") return { maintenance: { on: false } };
  if (p === "/auth/config") return { google: true, app: { google: true, line: false } };
  if (p === "/me") return SIGNED_IN ? { user: { id: "u1", email: "test@example.com", name: "ผู้ทดสอบ", nickname: "ทดสอบ", role: "customer", avatar_url: null, is_demo: false }, shop: null, unread: 0 } : { user: null, shop: null };
  if (p === "/favorites") return { shop_ids: ["s1", "s4"] };
  if (p === "/account/favorites") return { shops: [], menus: [] };
  if (p === "/account/addresses") return { max: 10, addresses: [{ id: "a1", label: "หอพัก", note: "ตึก 3 ห้อง 512", lat: 13.8221, lng: 100.5122, is_default: true, created_at: 1 }, { id: "a2", label: "ที่ทำงาน", note: "ชั้น 1", lat: 13.8175, lng: 100.516, is_default: false, created_at: 2 }] };
  if (p === "/account/codes") return { codes: [{ id: "c1", code: "RICE20", source: "shop", state: "available", shop_id: "s0", shop_name: shops[0].name, discount: { kind: "amount", value: 2000 } }] };
  if (p === "/places") return { places: [{ name: "หอพักทดสอบ", detail: "ซอยวงศ์สว่าง 11 · บางซื่อ", lat: 13.8252, lng: 100.5189 }, { name: "ตึก 81", detail: "มจพ.", lat: 13.8209, lng: 100.5139 }] };
  if (p === "/quote") return { subtotal: 9100, delivery_fee: 1000, discount: 0, total: 10100, distance_m: 450, promos: [] };
  if (p === "/orders/again") return { orders: [] };
  if (p === "/orders") return { orders };
  if (p === "/orders/o0") return { order: { ...orders[0], subtotal: 9000, delivery_fee: 0, discount: 0, pay_method: "promptpay", qr_expires_at: 0, qr_active: false, has_slip: true }, queue: { no: 5, ahead: 1, wait_min: 8, calling: 4 }, items: [{ id: "i1", menu_item_id: "s0-m1", name: "ข้าวมันไก่", price: 4500, qty: 2 }], chat_unread: 0, shop: { id: "s0", name: shops[0].name, phone: "" }, promptpay_hint: "", refund: null };
  if (p === "/chats") return { chats: [] };
  if (p === "/chats/unread") return { chats: 0, latest: null };
  let m;
  if ((m = /^\/shops\/([^/]+)$/.exec(p))) return detail(m[1]);
  if (/\/codes$/.test(p)) return { codes: [] };
  if (/\/reviews$/.test(p)) return { reviews: [] };
  return {};
}
let log = [];
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2", ".webmanifest": "application/json" };
// อ่านกติกา Cache-Control จาก _headers เหมือน Cloudflare (ค่าเริ่มต้นของ Cloudflare = max-age=0, must-revalidate)
function cacheFor(p) {
  let cc = "public, max-age=0, must-revalidate";
  try {
    let on = false;
    for (const line of fs.readFileSync(path.join(DIST, "_headers"), "utf8").split("\n")) {
      if (/^\//.test(line)) on = new RegExp("^" + line.trim().replaceAll(".", "\\.").replaceAll("*", ".*") + "$").test(p);
      else if (on && /^\s+cache-control:/i.test(line)) cc = line.split(":").slice(1).join(":").trim();
    }
  } catch {}
  return cc;
}
http
  .createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    const p = u.pathname;
    if (p === "/__log") return res.end(JSON.stringify(log));
    if (p === "/__reset") return (log = []), res.end("ok");
    log.push({ at: Date.now(), m: req.method, p: p + u.search });
    if (p.startsWith("/api/img/")) {
      const n = Number(/(\d+)\./.exec(p)?.[1] ?? 0) % 12;
      const buf = fs.readFileSync(path.join(IMG, u.searchParams.get("s") === "sm" ? `${n}-sm.jpg` : `${n}.jpg`));
      return setTimeout(() => (res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" }), res.end(buf)), 60);
    }
    if (p.startsWith("/api/")) return setTimeout(() => (res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "private, no-store" }), res.end(JSON.stringify(api(p.slice(4))))), API_MS);
    if (!DIST) return (res.statusCode = 404), res.end();
    let f = path.join(DIST, p);
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, "index.html");
    const st = fs.statSync(f);
    const etag = `"${st.size}-${st.mtimeMs}"`;
    const h = { "Content-Type": TYPES[path.extname(f)] ?? "application/octet-stream", "Cache-Control": cacheFor(p), ETag: etag };
    if (req.headers["if-none-match"] === etag) return res.writeHead(304, h), res.end();
    res.writeHead(200, h);
    fs.createReadStream(f).pipe(res);
  })
  .listen(PORT, "0.0.0.0", () => console.log("mock on", PORT));
