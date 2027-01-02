/**
 * กันแอปรุ่นเก่าพัง: เรียกคำสั่งที่แอปมือถือใช้ผ่าน API จริงด้วยข้อมูลจำลอง แล้วเทียบช่องในคำตอบกับ tests/shapes/
 * - ช่องหายหรือเปลี่ยนชนิด = ไม่ผ่าน · ช่องใหม่ = ผ่านและเตือนให้จดเพิ่มด้วย `npm run api:shapes`
 * - คำขอในไฟล์นี้คือสิ่งที่แอปรุ่นที่ออกไปแล้วส่งมา ถ้าคำสั่งเริ่มบังคับช่องใหม่ เทสต์จะไม่ผ่าน อย่าแก้ด้วยการเติมช่องในคำขอ
 */
import { after, before, mock, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeD1 } from "./helpers/d1.ts";
import { fakeSlipReader } from "./helpers/slip-reader.ts";
import { addToShape, compareShape, shapeOf, type Shape } from "./helpers/shape.ts";
import worker from "../../worker/index.ts";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { bkkDate } from "../../shared/slip.ts";

const DIR = join(import.meta.dirname, "../shapes");
const UPDATE = process.env.UPDATE_SHAPES === "1";
const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
/** เที่ยงวันอังคาร เวลาไทย: ร้านเปิด และผลไม่เปลี่ยนตามเวลาที่รันเทสต์ */
const NOON = Date.UTC(2027, 0, 5, 5);

const db = makeD1();
const raw = db.raw;
const files = new Map<string, { body: ArrayBuffer; type?: string }>();
let inImage = "";
const pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p.catch(() => {})), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const env = {
  DB: db.d1,
  APP_URL: ORIGIN,
  ADMIN_EMAILS: "boss@example.com",
  DEV_LOGIN: "true",
  DEMO_LOGIN: "true",
  QR_TTL_MIN: "15",
  ROAD_FACTOR: "1.3",
  ASSETS: { fetch: async () => new Response("asset") },
  SLIPS: {
    put: async (k: string, body: ArrayBuffer, o?: { httpMetadata?: { contentType?: string } }) =>
      void files.set(k, { body, type: o?.httpMetadata?.contentType }),
    get: async (k: string) => {
      const f = files.get(k);
      return f ? { body: f.body, httpMetadata: { contentType: f.type }, arrayBuffer: async () => f.body } : null;
    },
    delete: async (k: string | string[]) => [k].flat().forEach((x) => files.delete(x)),
    list: async (o: { prefix: string }) => ({ objects: [...files.keys()].filter((key) => key.startsWith(o.prefix)).map((key) => ({ key })), truncated: false }),
  },
  SLIP_QR: fakeSlipReader(() => inImage),
  AI: { run: async () => ({ response: JSON.stringify({ amount: slipBaht, date: bkkNow().slice(0, 10), time: bkkNow().slice(11, 16) }) }) },
};
let slipBaht = 50;
const bkkNow = () => new Date(Date.now() + 7 * 3600_000).toISOString();
const t = () => Math.floor(Date.now() / 1000);

type Who = "guest" | "owner" | "front" | "rider" | "cust" | "friend";
const people: Record<Who, { token: string; id: string }> = {} as never;
const refresh: Record<string, string> = {};
const seen = new Map<string, unknown[]>();
let calls = 0;

/** เรียก API · จดคำตอบไว้ใต้ชื่อคำสั่ง (`GET /orders/:id`) */
async function call(who: Who, route: string, params: Record<string, string> = {}, body?: unknown, query = "") {
  const [method, template] = route.split(" ") as [string, string];
  wait(1);
  const path = template.replace(/:(\w+)(\{[^}]*\})?/g, (_, k: string) => params[k] ?? assert.fail(`${route} ขาด ${k}`));
  const form = body instanceof FormData;
  const headers: Record<string, string> = { "CF-Connecting-IP": `10.1.${Math.floor(++calls / 200)}.${calls % 200}`, "X-Client": "app" };
  if (route === "GET /widget") headers["X-Widget-Token"] = params.token;
  if (people[who]) headers.Authorization = `Bearer ${people[who].token}`;
  if (!form && body !== undefined) headers["Content-Type"] = "application/json";
  const res = await worker.fetch(
    new Request(`${ORIGIN}/api${path}${query}`, { method, headers, body: form ? body : body === undefined ? undefined : JSON.stringify(body) }) as never,
    env as never,
    ctx
  );
  const text = await res.text();
  while (pending.length) await Promise.all(pending.splice(0));
  assert.ok(res.status < 300, `${who} ${method} ${path} → ${res.status} ${text.slice(0, 300)}`);
  const json = text.startsWith("{") ? JSON.parse(text) : null;
  // รูปและไฟล์: จดแค่ว่าเป็นไฟล์ · ตอบว่าง (204) ไม่มีอะไรให้จด
  const answer = json ?? (text ? { "(ไฟล์)": res.headers.get("Content-Type") } : null);
  if (answer) seen.set(route, [...(seen.get(route) ?? []), answer]);
  return json as Record<string, any>;
}

const sql = (q: string, ...args: unknown[]) => raw.prepare(q).run(...(args as never[]));
const one = (q: string, ...args: unknown[]) => raw.prepare(q).get(...(args as never[])) as Record<string, any>;
const wait = (sec: number) => mock.timers.setTime(Date.now() + sec * 1000);

const png = (tag: string) => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...new TextEncoder().encode(tag)])], "p.png", { type: "image/png" });
function photo(tag: string) {
  const f = new FormData();
  f.append("file", png(tag));
  return f;
}
function slip(ref: string, baht: number) {
  slipBaht = baht;
  const body =
    tlv("00", tlv("00", "000001") + tlv("01", "014") + tlv("02", `${bkkDate(t()).replaceAll("-", "")}${ref}xxxxxxxxxxxxxxx`)) + tlv("51", "TH") + "9104";
  inImage = body + crc16(body);
  const f = photo(ref);
  f.append("qr", inImage);
  return f;
}

async function login(who: Exclude<Who, "guest">, name: string) {
  const email = `${who}@example.com`;
  const r = await call("guest", "POST /auth/dev", {}, { email, name, device_name: "test", platform: "ios" });
  refresh[who] = r.refresh_token;
  people[who] = { token: r.access_token, id: one("SELECT id FROM users WHERE email = ?", email).id };
}

before(async () => {
  mock.timers.enable({ apis: ["Date"], now: NOON });
  await story();
});
after(() => mock.timers.reset());

/** หนึ่งวันของร้านและลูกค้า: สมัคร ตั้งร้าน สั่ง จ่าย แชท ส่ง คืนเงิน รีวิว */
async function story() {
  sql("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('topup_promptpay_id', '0800000000'), ('topup_promptpay_name', 'กินแถวนี้')");
  await login("owner", "แดง ใจดี");
  await login("front", "นิด ขยัน");
  await login("rider", "โต้ง ไวมาก");
  await login("cust", "สมชาย หิวข้าว");
  await login("friend", "สมหญิง อิ่มแล้ว");

  sql(
    "INSERT INTO shop_codes (code, months, tokens, title, max_shops, expires_at, active, created_by, created_at) VALUES ('NEWSHOP', 3, 50, 'ร้านใหม่', 100, NULL, 1, ?, ?)",
    people.owner.id,
    t()
  );

  // ---------- เปิดแอป ----------
  for (const r of ["GET /auth/config", "GET /app/version", "GET /app/version/shop", "GET /me", "GET /status"]) await call("guest", r);
  for (const who of ["owner", "front", "rider", "cust", "friend"] as const) {
    await call(who, "POST /account/terms", {}, { accept: true, privacy: true, promo: true });
    await call(who, "POST /account/profile", {}, { name: "ชื่อ ทดสอบ", nickname: `เล่น${who}`, home_note: "หอ A ห้อง 101" });
  }

  // ---------- สมัครและตั้งร้าน ----------
  for (const who of ["owner", "front", "rider"] as const) await call(who, "POST /account/terms", {}, { kind: "shop", accept: true, customer_data: true });
  await call("owner", "GET /shop");
  await call("owner", "GET /shop/signup-offer");
  await call("owner", "POST /shop/code-check", {}, { ref_code: "NEWSHOP" });
  const { id: shop } = await call("owner", "POST /shop", {}, { name: "ร้านป้าแดง", promptpay_id: "0800000000", promptpay_name: "แดง ใจดี", phone: "0800000001" });
  await call("owner", "GET /shop/signup-code");
  await call("owner", "PUT /shop/signup-code", {}, { ref_code: "NEWSHOP" });
  sql("UPDATE shops SET status = 'approved', approved_at = ?, token_balance = 5000, ref_code = 'PADAENG' WHERE id = ?", t(), shop);
  const allDay = Array.from({ length: 7 }, () => [[0, 1440]]);
  await call(
    "owner",
    "PATCH /shop",
    {},
    {
      description: "อาหารตามสั่ง",
      lat: 13.8199,
      lng: 100.5146,
      hours: { auto: true, days: allDay },
      accept_pickup: true,
      accept_delivery: true,
      accept_dinein: true,
      cuisine: "ตามสั่ง",
      prep_minutes: 10,
      slot_capacity: 5,
      food_groups: ["ตามสั่ง"],
      closures: [
        { from: "2027-01-08", to: "2027-01-09", note: "ไปต่างจังหวัด" },
        { from: "2027-01-06", to: "2027-01-06", at: [600, 720], only: ["delivery"] },
      ],
      delivery_config: { min_order: 3000, fee_tiers: [{ up_to_km: 3.5, fee: 1500 }], rules: [{ type: "free_over", min_subtotal: 100000 }] },
    }
  );
  await call("owner", "POST /shop/image", {}, photo("shop"));
  await call("owner", "POST /shop/payshop-qr", {}, photo("payshop"));
  await call("owner", "PATCH /shop", {}, { payshop_enabled: true, payshop_pickup: true });
  await call("owner", "PUT /shop/chat-settings", {}, { quick: ["รอสักครู่นะคะ"], auto_reply: "ร้านปิดแล้วค่ะ" });
  await call("owner", "GET /shop/chat-settings");

  const { id: cat } = await call("owner", "POST /shop/menu/categories", {}, { name: "ข้าว" });
  const { id: cat2 } = await call("owner", "POST /shop/menu/categories", {}, { name: "เส้น" });
  await call("owner", "PATCH /shop/menu/categories/:id", { id: cat2 }, { name: "ก๋วยเตี๋ยว" });
  const options = [{ id: "g1", name: "ความเผ็ด", min: 0, max: 1, choices: [{ id: "c1", name: "เผ็ดมาก", price: 500 }] }];
  const { id: rice } = await call("owner", "POST /shop/menu/items", {}, { name: "ข้าวกะเพรา", price: 5000, category_id: cat, description: "หมูสับ", options });
  const { id: noodle } = await call("owner", "POST /shop/menu/items", {}, { name: "ก๋วยเตี๋ยวหมู", price: 5000, category_id: cat2, ingredient_names: ["เส้นเล็ก"] });
  await call("owner", "POST /shop/menu/items/:id/image", { id: rice }, photo("rice"));
  await call("owner", "PATCH /shop/menu/items/:id", { id: rice }, { available: true });
  await call("owner", "PUT /shop/menu/order", {}, { items: [rice, noodle] });
  await call("owner", "PATCH /shop/menu/bulk", {}, { ids: [noodle], available: true });
  await call("owner", "POST /shop/menu/reopen", {}, {});
  await call("owner", "GET /shop/ingredient-names", {}, undefined, "?for=" + encodeURIComponent("ข้าวกะเพราหมู"));
  const { id: pork } = await call("owner", "POST /shop/ingredients", {}, { name: "หมูสับ", item_ids: [rice] });
  await call("owner", "PATCH /shop/ingredients/:id", { id: pork }, { available: true });
  const { id: promo } = await call(
    "owner",
    "POST /shop/promotions",
    {},
    {
      kind: "item",
      name: "ลดข้าวกะเพรา",
      config: { item_ids: [rice], mode: "baht", value: 500 },
      schedule: { days: [0, 1, 2, 3, 4, 5, 6], from: 0, to: 1440 },
    }
  );
  await call("owner", "PATCH /shop/promotions/:id", { id: promo }, { active: true });
  await call("owner", "GET /shop/promotions");
  const until = t() + 30 * 86400;
  await call(
    "owner",
    "POST /shop/promotions",
    {},
    { kind: "spend", name: "ครบ 100 ลด 10%", config: { min: 10000, mode: "percent", value: 10, max: 2000 }, ends_at: until }
  );
  await call("owner", "POST /shop/promotions", {}, { kind: "combo", name: "ชุดอิ่ม", config: { items: [{ id: noodle, qty: 2 }], price: 9000 } });
  const { id: code } = await call("owner", "POST /shop/discount-codes", {}, { code: "HELLO10", kind: "baht", value: 1000, min_order: 0, per_user_limit: 5 });
  await call(
    "owner",
    "POST /shop/discount-codes",
    {},
    {
      code: "PCT10",
      kind: "percent",
      value: 10,
      max_discount: 2000,
      min_order: 5000,
      total_limit: 50,
      ends_at: until,
    }
  );
  await call("owner", "PATCH /shop/discount-codes/:id", { id: code }, { active: true });

  for (const who of ["front", "rider"] as const) {
    const inv = await call("owner", "POST /shop/staff/invites", {}, { role: who === "front" ? "front" : "delivery" });
    await call(who, "POST /staff/preview", {}, { code: inv.code });
    await call(who, "POST /staff/join", {}, { code: inv.code });
    await call(who, "POST /shop/duty", {}, { on: true });
  }
  await call("owner", "POST /shop/staff/invites", {}, { role: "front" });
  await call("owner", "GET /shop/staff");
  await call("front", "GET /shop/staff/couriers");
  await call("owner", "GET /shop/setup");
  await call("owner", "GET /shop/front");
  for (const who of ["owner", "front", "rider"] as const) for (const r of ["GET /shop", "GET /me", "GET /shop/inbox"]) await call(who, r);
  await call("owner", "GET /shop/menu");

  // ---------- โฆษณาและ Token ----------
  sql("INSERT INTO token_ledger (id, shop_id, delta, kind, note, created_at) VALUES ('l1', ?, 5000, 'topup', 'เติม Token', ?)", shop, t());
  sql(
    "INSERT INTO token_topups (id, shop_id, amount, qr_payload, status, pay, bonus, created_at) VALUES ('tu1', ?, 100, 'x', 'approved', 90, 10, ?)",
    shop,
    t()
  );
  sql(
    "INSERT INTO platform_fees (id, shop_id, month, completed_orders, tier, fee, status, due_at, created_at) VALUES ('fee1', ?, '2026-12', 40, 1, 25000, 'unpaid', ?, ?)",
    shop,
    t() + 86400,
    t()
  );
  sql(
    "INSERT INTO paybacks (id, shop_id, amount, order_count, cutoff_at, slip_ref, paid_by, paid_at) VALUES ('pb1', ?, 2000, 1, ?, 'REF1', ?, ?)",
    shop,
    t(),
    people.owner.id,
    t()
  );
  await call("owner", "PUT /shop/ads/search", {}, { active: true, daily_budget: 100 });
  await call("owner", "POST /shop/ads/banner", {}, photo("banner"), "?daily_budget=100");
  await call("owner", "PUT /shop/ads/banner/budget", {}, { daily_budget: 120 }).catch(() => null);
  sql("UPDATE ad_banners SET review = 'approved', status = 'active'");
  await call("owner", "GET /shop/tokens");
  await call("owner", "GET /shop/referral");

  // ---------- ลูกค้าดูร้าน ----------
  await call("guest", "GET /shops");
  await call("guest", "GET /shops/:id", { id: shop });
  await call("guest", "GET /shops/:id/slots", { id: shop });
  await call("guest", "GET /shops/:id/codes", { id: shop });
  await call("guest", "GET /banners");
  await call("guest", "GET /spin/menu");
  await call("guest", "GET /search", {}, undefined, "?q=" + encodeURIComponent("กะเพรา"));
  await call("cust", "PUT /favorites/:shopId", { shopId: shop });
  await call("cust", "GET /favorites");
  await call("cust", "PUT /account/favorite-menus/:id", { id: rice });
  await call("cust", "GET /account/favorites");

  // ---------- บัญชี ----------
  const { id: home } = await call(
    "cust",
    "POST /account/addresses",
    {},
    { label: "หอ", place: "หอ A", note: "ชั้น 1", lat: 13.82, lng: 100.515, is_default: true }
  );
  await call("cust", "PATCH /account/addresses/:id", { id: home }, { label: "หอพัก", lat: 13.82, lng: 100.515, note: "ชั้น 1", is_default: true });
  await call("cust", "GET /account/addresses");
  await call("cust", "PUT /account/diet", {}, { spice: "mild", allergies: ["ไข่"], diets: ["ไม่ใส่ผักชี"], note: "ขอช้อนส้อม" });
  await call("cust", "GET /account/diet");
  await call("cust", "PUT /account/notify-prefs", {}, { promo: true });
  await call("cust", "GET /account/notify-prefs");
  await call("cust", "POST /account/codes", {}, { code: "HELLO10", shop_id: shop });
  await call("cust", "GET /account/codes");
  await call("cust", "GET /account/invite");

  // ---------- ออเดอร์ 1: รับที่ร้าน จ่ายพร้อมเพย์ ขอเพิ่มเมนู เปลี่ยนเมนู รีวิว ----------
  const items = [
    { id: rice, qty: 1, choices: ["g1:c1"], note: "ไม่ใส่ถั่ว" },
    { id: noodle, qty: 1 },
  ];
  const quote = await call("cust", "POST /quote", {}, { shopId: shop, items, method: "pickup", discountCode: "HELLO10" });
  await call("cust", "POST /quote", {}, { shopId: shop, items, method: "delivery", lat: 13.821, lng: 100.516 });
  const { id: a } = await call("cust", "POST /orders", {}, { shopId: shop, items, method: "pickup", discountCode: "HELLO10", sendDiet: true, note: "ขอด่วน" });
  await call("cust", "GET /orders/:id", { id: a });
  await call("cust", "POST /orders/:id/new-qr", { id: a }, {});
  await call("cust", "GET /orders/:id/qr.svg", { id: a });
  await call("cust", "POST /orders/:id/slip", { id: a }, slip("AA", quote.total / 100));
  await call("cust", "GET /orders/:id", { id: a });
  for (const who of ["owner", "front"] as const) for (const r of ["GET /shop/orders", "GET /shop/badges"]) await call(who, r);
  await call("front", "POST /shop/orders/:id/confirm-payment", { id: a }, {});
  await call("cust", "POST /orders/:id/messages", { id: a }, { body: "ขอช้อนด้วยครับ" });
  await call("cust", "POST /orders/:id/messages", { id: a }, { kind: "order", order_id: a });
  await call("cust", "POST /orders/:id/messages/photo", { id: a }, photo("chat"));
  await call("front", "POST /orders/:id/messages", { id: a }, { body: "ได้ค่ะ" });
  await call("cust", "POST /orders/:id/typing", { id: a }, {});
  await call("cust", "POST /orders/:id/chat/mute", { id: a }, { muted: false });
  await call("cust", "GET /orders/:id/chat/shareable", { id: a });
  const { id: extra } = await call("cust", "POST /orders/:id/extras", { id: a }, { items: [{ item_id: noodle, qty: 1 }], note: "เส้นใหญ่" });
  await call("front", "POST /orders/:id/extras/:eid/answer", { id: a, eid: extra }, { accept: true });
  await call("cust", "GET /orders/:id/extras/:eid/qr", { id: a, eid: extra });
  await call("cust", "POST /orders/:id/extras/:eid/slip", { id: a, eid: extra }, slip("AB", 50));
  await call("front", "POST /orders/:id/extras/:eid/confirm", { id: a, eid: extra }, { ok: true });
  await call("front", "GET /orders/:id/extras/:eid/slip", { id: a, eid: extra });
  await call("front", "GET /orders/:id/slip", { id: a });
  const { id: extra2 } = await call("cust", "POST /orders/:id/extras", { id: a }, { items: [{ item_id: noodle, qty: 1 }] });
  await call("cust", "POST /orders/:id/extras/:eid/cancel", { id: a, eid: extra2 }, {});
  const line = one("SELECT id FROM order_items WHERE order_id = ? AND menu_item_id = ?", a, noodle).id;
  await call("owner", "POST /shop/menu/items", {}, { name: "ข้าวผัด", price: 5000, category_id: cat });
  const fried = one("SELECT id FROM menu_items WHERE name = 'ข้าวผัด'").id;
  const { id: offer } = await call("front", "POST /orders/:id/swaps", { id: a }, { line_id: line, menu_item_id: fried });
  await call("cust", "POST /orders/:id/swaps/:mid/answer", { id: a, mid: offer }, { accept: true });
  await call("front", "GET /orders/:id/swaps", { id: a });
  for (const who of ["cust", "front"] as const) await call(who, "GET /orders/:id/messages", { id: a });
  await call("cust", "GET /orders/:id", { id: a });
  await call("cust", "GET /chats");
  await call("cust", "GET /chats/unread");
  await call("front", "POST /shop/orders/:id/advance", { id: a }, {});
  await call("cust", "GET /orders/:id", { id: a });
  await call("cust", "POST /orders/:id/messages", { id: a }, { kind: "arrived" });
  await call("cust", "POST /orders/:id/live", { id: a }, { token: "ab".repeat(32), environment: "sandbox" });
  wait(600);
  await call("cust", "POST /orders/:id/received", { id: a }, {});
  await call("cust", "GET /orders/:id/review", { id: a });
  await call("cust", "POST /orders/:id/review", { id: a }, { rating: 5, body: "อร่อย", tags: ["tasty"] });
  await call("cust", "PATCH /orders/:id/review", { id: a }, { rating: 4, body: "อร่อยมาก" });
  await call("owner", "POST /shop/reviews/:orderId/reply", { orderId: a }, { reply: "ขอบคุณค่ะ" });
  sql("UPDATE reviews SET team_reply = 'ขอบคุณสำหรับรีวิวครับ' WHERE order_id = ?", a);
  await call("cust", "GET /orders/:id/review", { id: a });
  await call("cust", "GET /account/reviews");
  await call("guest", "GET /shops/:id/reviews", { id: shop });
  await call("cust", "POST /orders/:id/problem", { id: a }, { category: "missing", body: "ไม่ได้ช้อน" });
  await call("cust", "GET /orders/:id/problem", { id: a });
  await call("cust", "GET /account/problems");
  await call("owner", "GET /shop/problems");

  // ---------- ออเดอร์ 2: ร้านส่ง คนส่งเริ่ม ถึง และส่งรูป ----------
  const two = [{ id: rice, qty: 2 }];
  const q2 = await call("cust", "POST /quote", {}, { shopId: shop, items: two, method: "delivery", lat: 13.821, lng: 100.516 });
  const { id: b } = await call(
    "cust",
    "POST /orders",
    {},
    {
      shopId: shop,
      items: two,
      method: "delivery",
      lat: 13.821,
      lng: 100.516,
      phone: "0800000002",
      note: "หอ A",
    }
  );
  await call("cust", "POST /orders/:id/slip", { id: b }, slip("BA", q2.total / 100));
  await call("owner", "POST /shop/orders/:id/confirm-payment", { id: b }, {});
  await call("owner", "POST /shop/orders/:id/assign", { id: b }, { courier_id: people.rider.id });
  await call("cust", "POST /orders/:id/messages", { id: b }, { kind: "pickup", note: "หน้าหอ", lat: 13.821, lng: 100.516 });
  await call("rider", "GET /shop/deliveries");
  await call("rider", "POST /shop/deliveries/:id/:step{out|done}", { id: b, step: "out" }, {});
  await call("cust", "GET /orders/:id", { id: b });
  await call("rider", "POST /shop/deliveries/:id/here", { id: b }, {});
  await call("rider", "GET /shop/deliveries");
  await call("rider", "GET /orders/:id/messages", { id: b });
  await call("cust", "GET /orders/:id", { id: b });
  await call("rider", "POST /shop/deliveries/:id/:step{out|done}", { id: b, step: "done" }, photo("door"));
  await call("rider", "POST /shop/deliveries/:id/photo", { id: b }, photo("door2"));
  await call("cust", "GET /orders/:id", { id: b });
  await call("cust", "POST /orders/:id/received", { id: b }, {});

  // ---------- ออเดอร์ 3: ร้านยกเลิก คืนเงิน ลูกค้าแจ้งไม่ได้รับ ----------
  const { slots } = await call("cust", "GET /shops/:id/slots", { id: shop });
  const { id: d } = await call("cust", "POST /orders", {}, { shopId: shop, items: [{ id: noodle, qty: 1 }], method: "pickup", pickupAt: slots[0].at });
  await call("cust", "POST /orders/:id/slip", { id: d }, slip("DA", 50));
  await call("owner", "POST /shop/orders/:id/confirm-payment", { id: d }, {});
  await call("owner", "POST /shop/orders/:id/reject", { id: d }, { reason: "ของหมด" });
  await call("cust", "GET /orders/:id", { id: d });
  await call("cust", "POST /orders/:id/refund-info", { id: d }, { channel: "promptpay", account_no: "0800000003", account_name: "สมชาย หิวข้าว", save: true });
  await call("cust", "GET /account/refund-account");
  await call("owner", "GET /shop/refunds");
  const refund = one("SELECT id FROM refunds WHERE order_id = ?", d).id;
  await call("owner", "POST /shop/refunds/:id/slip", { id: refund }, slip("RA", 50));
  await call("owner", "GET /shop/refunds");
  await call("cust", "GET /orders/:id", { id: d });
  await call("cust", "POST /orders/:id/refund-not-received", { id: d }, { note: "ยังไม่เข้า" });
  await call("owner", "GET /orders/:id/dispute", { id: d });
  await call("owner", "POST /orders/:id/dispute/share-slip", { id: d }, {});
  await call("cust", "GET /orders/:id/messages", { id: d });
  await call("cust", "GET /orders/:id/refund-slip", { id: d });

  // ---------- ออเดอร์ 4: จ่ายตรงกับร้าน และออเดอร์ที่ลูกค้ายกเลิกเองก่อนจ่าย ----------
  const { id: e } = await call("cust", "POST /orders", {}, { shopId: shop, items: [{ id: noodle, qty: 1 }], method: "pickup", payMethod: "payshop" });
  await call("cust", "GET /orders/:id/payshop-qr", { id: e });
  await call("cust", "POST /orders/:id/paid-at-shop", { id: e }, {});
  await call("owner", "GET /shop/orders");
  const { id: gone } = await call("cust", "POST /orders", {}, { shopId: shop, items: [{ id: noodle, qty: 1 }], method: "pickup" });
  await call("cust", "POST /orders/:id/cancel", { id: gone }, { reason: "เปลี่ยนใจ" });

  // ---------- ออเดอร์ 5: กินที่ร้าน ยังรอร้านตรวจ (ค้างในคิวของร้าน) ----------
  const { id: f } = await call("cust", "POST /orders", {}, { shopId: shop, items, method: "dinein", tableLabel: "3", tableSession: "table-0001" });
  await call("cust", "POST /orders/:id/slip", { id: f }, slip("FA", 1));
  await call("cust", "GET /orders/:id", { id: f });
  await call("front", "GET /shop/orders");
  await call("friend", "POST /orders", {}, { shopId: shop, items: [{ id: noodle, qty: 1 }], method: "pickup" });
  const { id: g } = one("SELECT id FROM orders WHERE customer_id = ?", people.friend.id);
  await call("friend", "POST /orders/:id/slip", { id: g }, slip("GA", 50));
  await call("front", "POST /shop/orders/:id/confirm-payment", { id: g }, {});
  await call("friend", "GET /orders/:id", { id: g });
  await call("friend", "GET /me");

  await call("cust", "GET /orders");
  await call("cust", "GET /orders/again");
  await call("cust", "GET /orders/history");
  await call("cust", "GET /account/summary");
  await call("cust", "GET /account/delete-check");
  await call("cust", "GET /me");

  // ---------- คิวหน้าร้านและหน้าของร้าน ----------
  const { walkin } = await call("front", "POST /shop/walkins", {}, { items: [{ id: rice, qty: 1 }], dine_in: true, note: "โต๊ะ 2" });
  await call("front", "POST /shop/walkins/:id/advance", { id: walkin.id }, {});
  const w2 = await call("front", "POST /shop/walkins", {}, { items: [{ id: rice, qty: 1 }], dine_in: false });
  await call("front", "POST /shop/walkins/:id/cancel", { id: w2.walkin.id }, {});
  await call("owner", "POST /shop/busy", {}, { action: "extra", minutes: 10 });
  for (const who of ["owner", "front"] as const) for (const r of ["GET /shop/orders", "GET /shop/orders/done", "GET /shop/badges"]) await call(who, r);
  for (const r of ["GET /shop/reviews", "GET /shop/report", "GET /shop/payback", "GET /shop/payout-history", "GET /shop/slip-bank", "GET /shop/discount-codes"])
    await call("owner", r);
  await call("owner", "GET /shop/discount-codes/:id/stats", { id: code });
  await call("owner", "PATCH /shop", {}, { promptpay_id: "0800000009", promptpay_name: "แดง มีสุข" });
  await call("owner", "GET /shop/payout-history");

  // ---------- ถามร้านก่อนสั่ง ----------
  await call("friend", "GET /shops/:id/ask", { id: shop });
  await call("friend", "POST /shops/:id/ask", { id: shop }, { body: "มีข้าวผัดไหมคะ" });
  await call("owner", "GET /shop/orders");
  const ask = one("SELECT id FROM ask_chats").id;
  await call("front", "POST /shop/asks/:id/messages", { id: ask }, { body: "มีค่ะ" });
  await call("front", "GET /shop/asks/:id", { id: ask });
  await call("friend", "GET /shops/:id/ask", { id: shop });
  await call("owner", "POST /shop/asks/:id/report", { id: ask }, { reason: "ทดสอบ" });
  await call("owner", "POST /shop/orders/:id/report-customer", { id: g }, { reason: "ทดสอบ" });
  await call("friend", "GET /chats");
  await call("friend", "GET /chats/unread");
  await call("friend", "GET /account/invite");
  sql(
    "INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('invite_enabled', '1'), ('invite_friend_amount', '2000'), ('invite_reward_amount', '2000'), ('invite_monthly_budget', '1000000')"
  );
  sql("UPDATE orders SET invited_by = ? WHERE id = ?", people.cust.id, g);
  await call("cust", "GET /account/invite");
  await call("friend", "POST /shops/:id/ask/report", { id: shop }, { reason: "ทดสอบ" });

  // ---------- คุยกับทีมงาน ----------
  await call("cust", "POST /team-chat/messages", {}, { body: "ใช้โค้ดไม่ได้" });
  await call("cust", "GET /team-chat");
  await call("owner", "POST /shop/support/messages", {}, { body: "เปลี่ยนรูปร้านยังไง" });
  await call("owner", "POST /shop/support/photo", {}, photo("help"));
  await call("owner", "GET /shop/support");
  await call("owner", "GET /shop/support", {}, undefined, "?peek=1");

  // ทีมงานขอสิทธิ์ช่วยตั้งร้าน ร้านอนุญาต ใช้ แล้วยกเลิก · ปิดเคสแล้วให้คะแนน
  const askHelp = (id: string) =>
    sql("INSERT INTO help_grants (id, shop_id, requested_by, status, requested_at) VALUES (?, ?, ?, 'requested', ?)", id, shop, people.friend.id, t());
  askHelp("g1");
  await call("owner", "GET /shop/support");
  await call("owner", "POST /shop/support/grants/:id/decline", { id: "g1" }, {});
  askHelp("g2");
  await call("owner", "POST /shop/support/grants/:id/accept", { id: "g2" }, {});
  sql(
    "INSERT INTO help_edits (id, shop_id, admin_id, grant_id, area, summary, created_at) VALUES ('he1', ?, ?, 'g2', 'hours', 'แก้เวลาเปิด', ?)",
    shop,
    people.friend.id,
    t()
  );
  await call("owner", "GET /shop/support");
  await call("owner", "POST /shop/support/grants/revoke", {}, {});
  sql("UPDATE support_cases SET closed_at = ?", t());
  for (const [who, side] of [
    ["cust", "team-chat"],
    ["owner", "shop/support"],
  ] as const) {
    const no = one("SELECT no FROM support_cases WHERE ref_id = ?", who === "cust" ? people.cust.id : shop).no;
    await call(who, `POST /${side}/cases/:no/rate`, { no: String(no) }, { stars: 5, note: "ตอบไว" });
    await call(who, `GET /${side}`);
  }

  // ---------- ช่องที่ปกติว่าง: ใส่ค่าแล้วเปิดหน้าหลักซ้ำ จะได้จดชนิดจริงไว้ ----------
  await call("front", "POST /orders/:id/messages", { id: b }, { body: "ขอบคุณค่ะ" });
  await call("cust", "GET /chats/unread");
  await call("cust", "GET /chats");
  await call("owner", "POST /shop/busy", {}, { action: "pause_delivery", minutes: 15 });
  sql(
    "UPDATE order_problems SET status = 'closed', shop_replied_at = ?1, escalated_at = ?1, closed_at = ?1, closed_by = 'team', admin_note = 'ร้านให้ช้อนแล้ว'",
    t()
  );
  sql("UPDATE orders SET slip_reminded_at = ?, place_by = 'typed'", t());
  sql("UPDATE refunds SET bank = 'KBANK'");
  sql("UPDATE shops SET rating_sum = 9, rating_count = 2");
  sql("UPDATE platform_fees SET slip_status = 'rejected', admin_note = 'ยอดไม่ตรง', paid_at = ?", t());
  sql("UPDATE token_topups SET admin_note = 'เติมแล้ว'");
  sql("UPDATE discount_codes SET admin_suspended_at = ?, admin_suspend_reason = 'ตรวจสอบ' WHERE code = 'PCT10'", t());
  sql("UPDATE saved_refund_accounts SET bank = 'KBANK'");
  await call("cust", "POST /account/codes", {}, { code: "PCT10", shop_id: shop }).catch(() => null);
  sql(
    `UPDATE shops SET free_until = '2027-03', free_notice = '2027-01', queue_auto_at = ?1, queue_minutes_auto = 4, admin_note = 'ผ่าน', referral_paid_at = ?1,
     admin_hold = 'hidden', admin_hold_at = ?1, admin_hold_reason = 'ตรวจเมนู', admin_hold_until = ?2 WHERE id = ?3`,
    t(),
    t() + 3600,
    shop
  );
  for (const r of [
    "GET /shop",
    "GET /shop/tokens",
    "GET /shop/refunds",
    "GET /shop/problems",
    "GET /shop/discount-codes",
    "GET /shop/orders",
    "GET /shop/orders/done",
  ])
    await call("owner", r);
  sql("UPDATE shops SET admin_hold = NULL, admin_hold_until = NULL WHERE id = ?", shop);
  for (const r of ["GET /shops", "GET /search", "GET /spin/menu"])
    await call("guest", r, {}, undefined, r === "GET /search" ? "?q=" + encodeURIComponent("ก๋วยเตี๋ยว") : "");
  await call("guest", "GET /shops/:id", { id: shop });
  for (const id of [a, b, d, e, f, gone]) await call("cust", "GET /orders/:id", { id });
  for (const r of [
    "GET /orders",
    "GET /orders/again",
    "GET /account/problems",
    "GET /account/reviews",
    "GET /account/favorites",
    "GET /account/codes",
    "GET /account/refund-account",
  ])
    await call("cust", r);
  await call("cust", "GET /orders/:id/problem", { id: a });
  await call("owner", "GET /account/delete-check", {}, undefined, "?with_shop=1");
  await call("front", "GET /account/delete-check", {}, undefined, "?with_shop=1");

  // ---------- แจ้งและบล็อก ----------
  const m = one("SELECT id FROM order_messages WHERE order_id = ? AND sender = 'shop' AND COALESCE(kind, 'text') = 'text'", a).id;
  await call("cust", "POST /orders/:id/report", { id: a }, { reason: "ทดสอบ", message_id: m });
  await call("cust", "POST /reviews/:id/report", { id: a }, { reason: "ทดสอบ", part: "review" });
  await call("owner", "POST /shop/orders/:id/block-customer", { id: a }, {});
  await call("owner", "GET /shop/blocked");
  await call("cust", "POST /shops/:id/block", { id: shop }, {});
  await call("cust", "GET /blocks");

  // ---------- แจ้งเตือน วิดเจ็ต สถานที่ ----------
  for (const who of ["owner", "front", "rider", "cust"] as const) await call(who, "GET /notifications", {}, undefined, "?lang=th");
  for (const who of ["owner", "front", "rider"] as const) await call(who, "GET /shop/inbox", {}, undefined, "?lang=th");
  await call("front", "PUT /shop/inbox/prefs", {}, { sound: true });
  await call("cust", "POST /notifications/read", {}, {});
  await call("cust", "GET /places/names");
  sql("INSERT INTO places (id, name, aliases, detail, lat, lng, created_at) VALUES ('p1', 'ตึก 81', '', 'วิศวกรรม', 13.82, 100.515, ?)", t());
  await call("cust", "GET /places/names");
  await call("cust", "POST /places/near", {}, { lat: 13.82, lng: 100.515 });
  sql("UPDATE orders SET status = 'delivering', courier_id = ?, method = 'delivery' WHERE id = ?", people.rider.id, g);
  for (const [who, site] of [
    ["friend", "customer"],
    ["cust", "customer"],
    ["front", "shop"],
    ["rider", "shop"],
  ] as const) {
    const { token } = await call(who, "POST /widget/token", {}, { site });
    await call("guest", "GET /widget", { token });
  }
  await call("cust", "POST /push/apns", {}, { token: "cd".repeat(32), environment: "sandbox" });
  await call("cust", "POST /push/fcm", {}, { token: "fcm-token-0123456789" });
  await call("guest", "POST /ads/card-views", {}, { shops: [shop] });
  await call("guest", "POST /ads/click", {}, { shopId: shop });
  await call("guest", "POST /ads/banner-events", {}, { views: [one("SELECT id FROM ad_banners").id] });
  await call("guest", "POST /funnel", {}, { step: "view_shop" });

  // ---------- ลบและเลิกใช้ ----------
  for (const [who, route, params] of [
    ["cust", "DELETE /shops/:id/block", { id: shop }],
    ["owner", "DELETE /shop/blocked/:id", { id: people.cust.id }],
    ["cust", "DELETE /favorites/:shopId", { shopId: shop }],
    ["cust", "DELETE /account/favorite-menus/:id", { id: rice }],
    ["cust", "DELETE /account/addresses/:id", { id: home }],
    ["cust", "DELETE /account/codes/:id", { id: code }],
    ["cust", "DELETE /account/refund-account", {}],
    ["cust", "DELETE /orders/:id/review", { id: a }],
    ["cust", "DELETE /push/apns/:token", { token: "cd".repeat(32) }],
    ["cust", "DELETE /push/fcm/:token", { token: "fcm-token-0123456789" }],
    ["cust", "DELETE /live/:token", { token: "ab".repeat(32) }],
    ["cust", "DELETE /team-chat/chat", {}],
    ["owner", "DELETE /shop/support/chat", {}],
    ["friend", "DELETE /shops/:id/ask", { id: shop }],
    ["owner", "DELETE /shop/asks/:id", { id: ask }],
    ["cust", "DELETE /orders/:id/chat", { id: b }],
  ] as const)
    await call(who, route, params as Record<string, string>);
  await call("owner", "POST /shop/promotions/:id/delete", { id: promo }, {});
  await call("owner", "POST /shop/ads/banner/stop", {}, {});
  await call("owner", "GET /shop/payshop-qr");
  await call("rider", "POST /staff/leave", {}, {});
  const st = one("SELECT id FROM shop_staff WHERE user_id = ?", people.front.id).id;
  await call("owner", "PATCH /shop/staff/:id", { id: st }, { role: "delivery" });
  await call("owner", "POST /shop/staff/:id/remove", { id: st }, {});
  await call("front", "GET /me");
  await call("owner", "POST /shop/staff/invites/:code/revoke", { code: one("SELECT code FROM staff_invites WHERE used_at IS NULL").code }, {});
  await call("owner", "POST /shop/orders/:id/advance", { id: g }, {});
  await call("friend", "POST /orders/:id/received", { id: g }, {});
  await call("friend", "DELETE /account");

  // ---------- ต่ออายุและออกจากระบบ ----------
  const again = await call("guest", "POST /auth/app/refresh", {}, { refresh_token: refresh.cust });
  await call("guest", "POST /auth/app/logout", {}, { refresh_token: again.refresh_token });
}

// ---------- เทียบกับที่จดไว้ ----------
/** ไฟล์ละกลุ่มหน้าจอ · คำสั่งใหม่ที่ไม่เข้ากลุ่มไหนอยู่ใน account */
const GROUPS: [file: string, re: RegExp][] = [
  ["shop-orders", /^\w+ \/shop\/(orders|badges|walkins|deliveries|refunds|problems|busy|duty|blocked)/],
  ["shop-menu", /^\w+ \/shop\/(menu|ingredient|promotions|discount-codes)/],
  ["chat", /\/(messages|chat|chats|ask|asks|typing|support|team-chat|extras|swaps|unread)(\/|$)/],
  ["shop-manage", /^\w+ \/(shop|staff)(\/|$)/],
  ["home", /^\w+ \/(shops|search|banners|spin|places|favorites|status|app|ads|funnel|quote)(\/|$)/],
  ["orders", /^\w+ \/(orders|reviews|live)(\/|$)/],
  ["account", /./],
];
const groupOf = (route: string) => GROUPS.find(([, re]) => re.test(route))![0];

for (const [name] of GROUPS)
  test(`ช่องที่แอปรุ่นเก่าอ่านยังอยู่ครบ: ${name}`, (c) => {
    const file = join(DIR, `${name}.json`);
    const saved: Record<string, Shape> = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    const now = Object.fromEntries([...seen].filter(([r]) => groupOf(r) === name).map(([r, samples]) => [r, shapeOf(samples)]));
    const broken: string[] = [];
    const added: string[] = [];
    for (const [route, shape] of Object.entries(saved)) {
      if (!now[route]) broken.push(`${route}: ไม่มีคำตอบให้เทียบ (คำสั่งหายไป หรือเทสต์เลิกเรียก)`);
      else broken.push(...compareShape(shape, now[route]).broken.map((x) => `${route} → ${x}`));
    }
    for (const [route, shape] of Object.entries(now)) added.push(...compareShape(saved[route] ?? {}, shape).added.map((x) => `${route} → ${x}`));

    if (UPDATE && added.length) {
      const next = { ...saved };
      for (const [r, x] of Object.entries(now)) next[r] = addToShape(saved[r] ?? {}, x);
      writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2) + "\n");
      c.diagnostic(`จดเพิ่ม ${added.length} ช่องใน tests/shapes/${name}.json`);
    } else if (added.length) c.diagnostic(`มีช่องใหม่ ${added.length} ช่อง รัน npm run api:shapes เพื่อจดไว้: ${added.slice(0, 10).join(" · ")}`);

    assert.deepEqual(broken, [], `แอปรุ่นเก่าที่ยังอยู่ในมือถือคนจะพัง (docs/APP-API.md "แก้ API โดยไม่ให้แอปรุ่นเก่าพัง")\n${broken.join("\n")}`);
  });

test("ตัวเทียบ: ช่องหาย เปลี่ยนชื่อ เปลี่ยนชนิด = ไม่ผ่าน · เพิ่มช่อง = ผ่าน", () => {
  const old = shapeOf([{ id: "a", total: 5000, note: null, items: [{ name: "x", qty: 1 }], rate: 4.5 }]);
  const broken = (v: unknown) => compareShape(old, shapeOf([v])).broken;
  const same = { id: "a", total: 5000, note: null, items: [{ name: "x", qty: 1 }], rate: 4.5 };
  assert.deepEqual(broken(same), []);
  assert.deepEqual(broken({ ...same, extra: 1, items: [{ name: "x", qty: 1, price: 5 }] }), [], "เพิ่มช่องได้");
  assert.deepEqual(broken({ ...same, note: "มีค่าแล้ว", rate: 4 }), [], "เดิมว่างแล้วเริ่มมีค่า และทศนิยมที่บังเอิญเป็นจำนวนเต็ม ไม่นับว่าเปลี่ยน");
  const { id: _id, ...noId } = same;
  assert.deepEqual(broken(noId), ["id: หายไป (เดิม string)"]);
  assert.deepEqual(broken({ ...noId, order_id: "a" }), ["id: หายไป (เดิม string)"], "เปลี่ยนชื่อ = ช่องเดิมหาย");
  assert.deepEqual(broken({ ...same, total: "5000" }), ["total: เปลี่ยนชนิดจาก int เป็น string"]);
  assert.deepEqual(broken({ ...same, total: 50.5 }), ["total: เปลี่ยนชนิดจาก int เป็น number"], "แอปอ่านเป็นจำนวนเต็ม");
  assert.deepEqual(broken({ ...same, id: null }), ["id: เปลี่ยนชนิดจาก string เป็น null"]);
  assert.deepEqual(broken({ ...same, items: [{ name: "x", qty: 1 }, { name: "y" }] }), ["items[].qty: เปลี่ยนชนิดจาก int เป็น int|missing"], "บางแถวไม่มีช่อง");
  assert.deepEqual(addToShape(old, shapeOf([{ id: "a", extra: true }])).total, "int", "จดเพิ่มไม่ลบของเดิม");
});
