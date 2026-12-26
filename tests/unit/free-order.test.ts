// เมนู 0 บาท และออเดอร์ยอดรวม 0 บาท: ไม่ต้องจ่าย ไปรอร้านรับเลย ไม่หัก Token โฆษณา
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { CUSTOMER_TERMS_VERSION } from "../../shared/terms.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
const pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  ipN++;
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    DEV_LOGIN: "true",
    DEMO_LOGIN: "true",
    QR_TTL_MIN: "10",
    ROAD_FACTOR: "1.3",
    ASSETS: { fetch: async () => new Response("asset") },
  };
});

async function call(method: string, path: string, bearer?: string, body?: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": `10.13.0.${ipN}`, "X-Client": "app" };
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const res = await worker.fetch(
    new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }) as never,
    env as never,
    ctx
  );
  while (pending.length) await Promise.all(pending.splice(0));
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, any> };
}
async function login(email: string) {
  const r = await call("POST", "/api/auth/dev", undefined, { email, name: "ทดสอบ", platform: "ios" });
  const me = await call("GET", "/api/me", r.json.access_token);
  return { id: String(me.json.user.id), key: String(r.json.access_token) };
}
const one = (sql: string) => raw.prepare(sql).get() as Record<string, any>;

async function setup() {
  const owner = await login("owner@example.com");
  const cust = await login("cust@example.com");
  raw.prepare("UPDATE users SET terms_version = ?, nickname = 'เอ' WHERE id = ?").run(CUSTOMER_TERMS_VERSION, cust.id);
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, is_open, accept_pickup, token_balance, created_at) VALUES ('s1', ?, 'ร้าน', '0800000000', 'x', 'approved', 1, 1, 100, 1)"
    )
    .run(owner.id);
  raw.prepare("INSERT INTO ad_search (shop_id, active, daily_budget, updated_at) VALUES ('s1', 1, 50, 0)").run();
  const add = (price: unknown) => call("POST", "/api/shop/menu/items", owner.key, { name: "น้ำซุป", price });
  return { owner, cust, add };
}

test("ตั้งเมนู 0 บาทได้ · ติดลบหรือไม่ใส่ราคาไม่ได้", async () => {
  const { owner, add } = await setup();
  assert.equal((await add(-100)).status, 400);
  assert.equal((await add(null)).status, 400);
  assert.equal((await add("")).status, 400);
  const ok = await add(0);
  assert.equal(ok.status, 200);
  assert.equal((await call("PATCH", `/api/shop/menu/items/${ok.json.id}`, owner.key, { price: 500 })).status, 200);
  assert.equal((await call("PATCH", "/api/shop/menu/bulk", owner.key, { ids: [ok.json.id], price_add: -500 })).status, 200);
  assert.equal(one("SELECT price FROM menu_items").price, 0);
  assert.equal((await call("PATCH", "/api/shop/menu/bulk", owner.key, { ids: [ok.json.id], price_add: -100 })).status, 400);
});

test("ออเดอร์ฟรี: ไปรอร้านรับเลย ได้คิว ไม่หัก Token โฆษณา จบได้ปกติ", async () => {
  const { owner, cust, add } = await setup();
  const free = (await add(0)).json.id;
  const paid = (await add(4000)).json.id;
  const order = (items: unknown[]) => call("POST", "/api/orders", cust.key, { shopId: "s1", method: "pickup", items, fromAd: true });
  const a = await order([{ id: free, qty: 2 }]);
  assert.equal(a.status, 200);
  const d = (await call("GET", `/api/orders/${a.json.id}`, cust.key)).json;
  assert.equal(d.order.status, "slip_review");
  assert.equal(d.order.total, 0);
  assert.equal(d.queue.no, 1);
  assert.equal(d.live.phase, "waiting");
  assert.equal(one("SELECT from_ad FROM orders").from_ad, 0);
  assert.equal((await call("POST", `/api/shop/orders/${a.json.id}/confirm-payment`, owner.key)).status, 200);
  for (let i = 0; i < 2; i++) assert.equal((await call("POST", `/api/shop/orders/${a.json.id}/advance`, owner.key)).status, 200);
  assert.equal(one("SELECT status FROM orders").status, "completed");
  assert.equal(one("SELECT token_balance n FROM shops").n, 100);
  // มีของที่ต้องจ่ายปนอยู่ = จ่ายตามปกติ
  const b = await order([
    { id: free, qty: 1 },
    { id: paid, qty: 1 },
  ]);
  assert.equal((await call("GET", `/api/orders/${b.json.id}`, cust.key)).json.order.status, "pending_payment");
});

test("ยกเลิกออเดอร์ฟรี: ไม่มีเรื่องคืนเงิน ไม่มีข้อหาไม่จ่าย · จ่ายส่วนเพิ่มแล้วคืนเฉพาะส่วนนั้น", async () => {
  const { owner, cust, add } = await setup();
  const free = (await add(0)).json.id;
  const order = async () => (await call("POST", "/api/orders", cust.key, { shopId: "s1", method: "pickup", items: [{ id: free, qty: 1 }] })).json.id;
  assert.deepEqual((await call("POST", `/api/orders/${await order()}/cancel`, cust.key, {})).json, { ok: true, refund: false });
  await call("POST", `/api/shop/orders/${await order()}/reject`, owner.key, { not_paid: true });
  assert.equal(one("SELECT COUNT(*) n FROM refunds").n, 0);
  assert.equal(one("SELECT COUNT(*) n FROM disputes").n, 0);
  const c = await order();
  raw
    .prepare("INSERT INTO order_extras (id, order_id, items, note, amount, status, created_at, updated_at) VALUES ('x1', ?, '[]', '', 1500, 'paid', 1, 1)")
    .run(c);
  await call("POST", `/api/shop/orders/${c}/reject`, owner.key, { reason: "ของหมด" });
  assert.equal(one("SELECT amount FROM refunds").amount, 1500);
});
