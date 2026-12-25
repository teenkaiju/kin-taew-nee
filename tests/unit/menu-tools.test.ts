// หน้าเมนูของร้าน: แก้หลายเมนู เรียงลำดับ จัดหมวด เปิดทุกอย่างที่หมด
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { categoryIdeas, guessCategory } from "../../shared/category-names.ts";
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

const menu = (shop: string, name: string) =>
  raw.prepare("INSERT INTO menu_items (id, shop_id, name, price, options, ingredients) VALUES (?, ?, ?, 5000, '[]', '[]')").run(`m${++seq}`, shop, name);

type Row = { id: string; name: string; price: number; available: number; category_id: string | null; deleted_at: number | null };
const rows = (shop: string) => raw.prepare("SELECT * FROM menu_items WHERE shop_id = ? ORDER BY sort, name").all(shop) as unknown as Row[];

test("แก้หลายเมนู: ขาย ราคา หมวด ลบ เลิกลบ · ไม่แตะร้านอื่น", async () => {
  const a = await login("owner@example.com");
  const b = await login("owner2@example.com");
  const shop = addShop(a.id);
  const other = addShop(b.id);
  ["ข้าวผัด", "น้ำเปล่า"].forEach((n) => menu(shop, n));
  menu(other, "ของร้านอื่น");
  const ids = [...rows(shop), ...rows(other)].map((r) => r.id);
  const bulk = (body: Record<string, unknown>, bearer = a.access) => call("PATCH", "/api/shop/menu/bulk", { bearer, body: { ids, ...body } });

  assert.equal((await bulk({ available: false })).json.changed, 2);
  assert.deepEqual(
    rows(shop).map((r) => r.available),
    [0, 0]
  );
  assert.equal(rows(other)[0].available, 1);
  assert.equal((await bulk({ price_add: 500 })).json.changed, 2);
  assert.deepEqual(
    rows(shop).map((r) => r.price),
    [5500, 5500]
  );
  assert.equal(rows(other)[0].price, 5000);
  // ราคาติดลบ = ไม่เปลี่ยนสักเมนู
  assert.equal((await bulk({ price_add: -5500 })).status, 400);
  assert.equal((await bulk({ price_add: 0.5 })).status, 400);
  assert.deepEqual(
    rows(shop).map((r) => r.price),
    [5500, 5500]
  );

  const cat = (await call("POST", "/api/shop/menu/categories", { bearer: a.access, body: { name: "จานเดียว" } })).json.id;
  assert.equal((await bulk({ category_id: "ไม่มี" })).status, 404);
  assert.equal((await bulk({ category_id: cat })).json.changed, 2);
  assert.equal((await bulk({ category_id: cat }, b.access)).status, 404, "หมวดของร้านอื่น");

  assert.equal((await bulk({ deleted: true })).json.changed, 2);
  assert.equal((await call("GET", "/api/shop/menu", { bearer: a.access })).json.items.length, 0);
  await bulk({ deleted: false });
  assert.equal((await call("GET", "/api/shop/menu", { bearer: a.access })).json.items.length, 2);
  assert.equal((await call("PATCH", "/api/shop/menu/bulk", { bearer: a.access, body: { ids: [], available: true } })).status, 400);
});

test("หมวด: เปลี่ยนชื่อ เรียง ลบแล้วเมนูไม่หาย · ลูกค้าไม่เห็นหมวดว่าง", async () => {
  const a = await login("owner@example.com");
  const shop = addShop(a.id);
  menu(shop, "ข้าวผัด");
  menu(shop, "ชาไทย");
  const cats: string[] = [];
  for (const name of ["จานเดียว", "เครื่องดื่ม", "ว่าง"]) cats.push((await call("POST", "/api/shop/menu/categories", { bearer: a.access, body: { name } })).json.id);
  const [rice, tea] = ["ข้าวผัด", "ชาไทย"].map((n) => rows(shop).find((r) => r.name === n)!.id);
  await call("PATCH", "/api/shop/menu/bulk", { bearer: a.access, body: { ids: [rice], category_id: cats[0] } });
  await call("PATCH", "/api/shop/menu/bulk", { bearer: a.access, body: { ids: [tea], category_id: cats[1] } });
  await call("PUT", "/api/shop/menu/order", { bearer: a.access, body: { categories: [cats[2], cats[1], cats[0]] } });
  await call("PATCH", `/api/shop/menu/categories/${cats[1]}`, { bearer: a.access, body: { name: "น้ำ" } });
  const own = await call("GET", "/api/shop/menu", { bearer: a.access });
  assert.deepEqual(
    own.json.categories.map((c: { name: string }) => c.name),
    ["ว่าง", "น้ำ", "จานเดียว"]
  );
  const seen = await call("GET", `/api/shops/${shop}`, {});
  assert.deepEqual(
    seen.json.categories.map((c: { name: string }) => c.name),
    ["น้ำ", "จานเดียว"]
  );

  await call("PUT", "/api/shop/menu/order", { bearer: a.access, body: { items: [tea, rice] } });
  assert.deepEqual(
    rows(shop).map((r) => r.id),
    [tea, rice]
  );

  assert.equal((await call("PATCH", `/api/shop/menu/categories/${cats[0]}`, { bearer: a.access, body: { deleted: true } })).status, 200);
  assert.equal(rows(shop).length, 2);
  assert.equal(rows(shop).find((r) => r.id === rice)!.category_id, null);
});

test("เปิดทุกอย่างที่หมด · พนักงานหน้าร้านแก้หลายเมนูไม่ได้", async () => {
  const a = await login("owner@example.com");
  const shop = addShop(a.id);
  menu(shop, "ข้าวผัด");
  raw.prepare("UPDATE menu_items SET available = 0").run();
  raw.prepare("INSERT INTO ingredients (id, shop_id, name, available, sort, created_at) VALUES ('i1', ?, 'ไก่', 0, 1, 1)").run(shop);
  const front = await login("front@example.com");
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', ?, ?, 'front', 1)").run(shop, front.id);
  const ids = rows(shop).map((r) => r.id);
  for (const [m, p, body] of [
    ["PATCH", "bulk", { ids, available: true }],
    ["PUT", "order", { items: ids }],
    ["POST", "reopen", {}],
    ["PATCH", "categories/x", { deleted: true }],
  ] as const)
    assert.equal((await call(m, `/api/shop/menu/${p}`, { bearer: front.access, body })).status, 403, p);
  assert.equal(rows(shop)[0].available, 0);
  assert.equal((await call("POST", "/api/shop/menu/reopen", { bearer: a.access })).status, 200);
  assert.equal(rows(shop)[0].available, 1);
  assert.equal((raw.prepare("SELECT available FROM ingredients").get() as { available: number }).available, 1);
});

test("เดาหมวดจากชื่อเมนู", () => {
  assert.equal(guessCategory("ชาไทยเย็น"), "เครื่องดื่ม");
  assert.equal(guessCategory("ข้าวกะเพราไข่ดาว"), "จานเดียว");
  assert.equal(guessCategory("ไข่ดาว"), "ท็อปปิ้ง");
  assert.equal(guessCategory("ก๋วยเตี๋ยวเรือน้ำตก"), "ก๋วยเตี๋ยว");
  assert.equal(guessCategory("???"), null);
  const ideas = categoryIdeas(["จานเดียว"], ["ข้าวผัด", "ชาไทย", "โกโก้", "ส้มตำไทย"]);
  assert.equal(ideas[0], "เครื่องดื่ม");
  assert.ok(!ideas.includes("จานเดียว"));
});
