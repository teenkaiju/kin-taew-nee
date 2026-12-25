// หมวดร้าน · เช็กลิสต์ตั้งร้าน · เบอร์ลูกค้าให้คนส่งเฉพาะตอนกำลังส่ง · สถานที่ของเรา
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { resetAppleKeyCache, sha256HexOf } from "../../worker/services/apple-id.ts";
import { CUSTOMER_TERMS_VERSION } from "../../shared/terms.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
const BUNDLE = "com.kintaewnee.customer";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let ip = "";

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  ip = `10.1.0.${++ipN}`;
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    ADMIN_EMAILS: "boss@example.com",
    DEV_LOGIN: "true",
    DEMO_LOGIN: "true",
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    APPLE_APP_CLIENT_IDS: BUNDLE,
    ASSETS: { fetch: async () => new Response("asset") },
  };
});

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

async function call(method: string, path: string, opts: { body?: unknown; bearer?: string; cookie?: string; origin?: boolean } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": ip, "X-Client": "app" };
  if (opts.bearer) headers.Authorization = `Bearer ${opts.bearer}`;
  if (opts.cookie) ((headers.Cookie = opts.cookie), delete headers["X-Client"]);
  if (opts.origin) headers.Origin = ORIGIN;
  const res = await worker.fetch(
    new Request(ORIGIN + path, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) }) as never,
    env as never,
    ctx
  );
  const text = await res.text();
  let json: Record<string, any> = {};
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, headers: res.headers };
}

/** เข้าสู่ระบบแบบแอป (dev) → { id, access, refresh } */
async function login(email: string) {
  const r = await call("POST", "/api/auth/dev", { body: { email, name: "ทดสอบ", platform: "ios" } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const me = await call("GET", "/api/me", { bearer: r.json.access_token });
  return { id: String(me.json.user.id), access: String(r.json.access_token), refresh: String(r.json.refresh_token) };
}

let seq = 0;
function addShop(ownerId: string, name = "ร้านทดสอบ") {
  const id = `s${++seq}`;
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES (?, ?, ?, '0800000000', 'ทดสอบ', 'approved', ?)")
    .run(id, ownerId, name, 1);
  return id;
}
function addOrder(shopId: string, customerId: string, status: string, extra: { phone?: string } = {}) {
  const id = `o${++seq}`;
  const t = Math.floor(Date.now() / 1000);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, phone, delivery_note, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'delivery', ?, 5000, 5000, ?, 'หอใน ตึก 3', 'x', ?, ?, ?)`
    )
    .run(id, `C${seq}`, shopId, customerId, status, extra.phone ?? null, t + 900, t, t);
  return id;
}

const menu = (shop: string, name: string) =>
  raw.prepare("INSERT INTO menu_items (id, shop_id, name, price, options, ingredients) VALUES (?, ?, ?, 5000, '[]', '[]')").run(`m${++seq}`, shop, name);

test("หมวดร้าน: จัดจากเมนู · ร้านเลือกเองได้และคืนให้ระบบได้ · ค่าผิดไม่ถูกเก็บ", async () => {
  const owner = await login("owner@example.com");
  const shop = addShop(owner.id);
  menu(shop, "ข้าวขาหมู");
  menu(shop, "ส้มตำไทย");
  const setup = await call("GET", "/api/shop/setup", { bearer: owner.access });
  assert.equal(setup.status, 200, JSON.stringify(setup.json));
  assert.deepEqual([...setup.json.auto].sort(), ["ข้าวราด", "อีสาน"].sort());
  assert.deepEqual([setup.json.menus, setup.json.photos], [2, 0]);
  assert.deepEqual(setup.json.steps, { cover: false, menu: true, photos: false, hours: false, groups: true });

  const save = (food_groups: unknown) => call("PATCH", "/api/shop", { bearer: owner.access, body: { food_groups } });
  assert.deepEqual((await save(["ของหวาน"])).json.shop.food_groups, ["ของหวาน"]);
  assert.equal((await save(["มั่ว"])).json.shop.food_groups, null);
  assert.equal((await save(null)).json.shop.food_groups, null);
});

test("คนส่งเห็นเบอร์ลูกค้าเฉพาะตอนกำลังส่ง", async () => {
  const shop = addShop((await login("owner@example.com")).id);
  const rider = await login("rider@example.com");
  const cust = await login("cust@example.com");
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', ?, ?, 'delivery', 1)").run(shop, rider.id);
  for (const s of ["preparing", "delivering", "delivered"])
    raw.prepare("UPDATE orders SET courier_id = ?, paid_at = 1 WHERE id = ?").run(rider.id, addOrder(shop, cust.id, s, { phone: "0800000001" }));
  const r = await call("GET", "/api/shop/deliveries", { bearer: rider.access });
  const seen = Object.fromEntries((r.json.jobs as { status: string; phone: string | null }[]).map((j) => [j.status, j.phone]));
  assert.equal(seen.delivering, "0800000001");
  assert.equal(seen.preparing, null);
  assert.equal(seen.delivered ?? null, null);
});

test("สถานที่รอบ มจพ.: แอดมินเท่านั้นที่เพิ่ม แก้ ลบ · ลูกค้าค้นเจอ", async () => {
  const u = await login("nong@example.com");
  const place = { name: "หอทดสอบ", aliases: ["หอ ท.ส."], detail: "ซอยสมมติ", lat: 13.82, lng: 100.51 };
  assert.notEqual((await call("POST", "/api/admin/places", { bearer: u.access, body: place })).status, 200);
  const web = await call("POST", "/api/auth/dev", { origin: true, cookie: "x=1", body: { email: "boss@example.com" } });
  const cookie = (web.headers.get("Set-Cookie") ?? "").split(";")[0];
  const admin = (m: string, p: string, body?: unknown) => call(m, `/api/admin/places${p}`, { cookie, origin: true, body });
  const made = await admin("POST", "", place);
  assert.ok(made.status < 300, JSON.stringify(made.json));
  assert.equal((await admin("POST", "", { ...place, lat: 200 })).status, 400);
  const list = await admin("GET", "");
  assert.equal(list.json.places.length, 1);

  const real = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("แผนที่กลางล่ม");
  }) as typeof fetch;
  try {
    const hit = await call("POST", "/api/places", { bearer: u.access, body: { q: "หอ ทส" } });
    assert.equal(hit.json.places[0]?.name, "หอทดสอบ", JSON.stringify(hit.json));
  } finally {
    globalThis.fetch = real;
  }
  const id = list.json.places[0].id;
  assert.ok((await admin("DELETE", `/${id}`)).status < 300);
  assert.equal((await admin("GET", "")).json.places.length, 0);
});
