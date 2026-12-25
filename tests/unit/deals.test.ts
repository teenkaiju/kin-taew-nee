// โปรและโค้ดส่วนลด: เตือนก่อนบันทึก และผลของโค้ด
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { codeRisk, promoIsDeep, runningOut } from "../../shared/deal-checks.ts";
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

test("เตือนเมื่อลดเกินครึ่ง", () => {
  const price = (id: string) => ({ a: 5000, b: 3000 })[id] ?? 0;
  const combo = (p: number) =>
    promoIsDeep(
      {
        kind: "combo",
        config: {
          items: [
            { id: "a", qty: 1 },
            { id: "b", qty: 1 },
          ],
          price: p,
        },
      },
      price
    );
  assert.equal(combo(3999), true);
  assert.equal(combo(4000), false);
  const item = (mode: "baht" | "percent", value: number, max: number | null = null) =>
    promoIsDeep({ kind: "item", config: { item_ids: ["a", "b"], mode, value, max } }, price);
  assert.equal(item("baht", 1500), false);
  assert.equal(item("baht", 2000), true, "เกินครึ่งของเมนูที่ถูกกว่า");
  assert.equal(item("percent", 60), true);
  assert.equal(item("percent", 60, 1000), false, "มีเพดาน");
  assert.equal(promoIsDeep({ kind: "spend", config: { min: 10000, mode: "baht", value: 6000, max: null } }, price), true);
  assert.equal(promoIsDeep({ kind: "bogo", config: { item_id: "a" } }, price), false);

  const code = (kind: "baht" | "percent", value: number, min_order: number, max_discount: number | null = null) =>
    codeRisk({ kind, value, min_order, max_discount });
  assert.equal(code("baht", 2000, 0), "free");
  assert.equal(code("baht", 2000, 3000), "deep");
  assert.equal(code("baht", 2000, 10000), null);
  assert.equal(code("percent", 60, 0), "deep");
  assert.equal(code("percent", 10, 0), null);

  assert.deepEqual(runningOut({ total_limit: 100, used: 92, ends_at: null }, 0), { left: 8 });
  assert.equal(runningOut({ total_limit: 100, used: 100, ends_at: null }, 0), null);
  assert.deepEqual(runningOut({ ends_at: 86400 }, 0), { days: 1 });
  assert.equal(runningOut({ ends_at: 10 * 86400 }, 0), null);
});

test("ผลของโค้ด: นับเฉพาะที่จ่ายแล้ว · ไม่มีชื่อลูกค้า · ร้านอื่นดูไม่ได้", async () => {
  const a = await login("owner@example.com");
  const b = await login("owner2@example.com");
  const shop = addShop(a.id);
  addShop(b.id);
  const made = await call("POST", "/api/shop/discount-codes", { bearer: a.access, body: { code: "SAVE10", kind: "baht", value: 1000, min_order: 5000 } });
  assert.equal(made.status, 200, JSON.stringify(made.json));
  const id = made.json.id as string;
  const t = Math.floor(Date.now() / 1000);
  const put = (n: number, status: string, paid: number | null) =>
    raw
      .prepare(
        `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, discount, discount_code_id, paid_at, qr_payload, qr_expires_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'pickup', ?, 6000, 5000, 1000, ?, ?, 'x', ?, ?, ?)`
      )
      .run(`d${n}`, `D${n}`, shop, b.id, status, id, paid, t, t, t);
  put(1, "completed", t);
  put(2, "completed", t - 40 * 86400);
  put(3, "cancelled", t);
  put(4, "pending_payment", null);
  const r = await call("GET", `/api/shop/discount-codes/${id}/stats`, { bearer: a.access });
  assert.deepEqual(r.json.total, { uses: 2, discount: 2000, sales: 10000 });
  assert.equal(r.json.days.length, 30);
  assert.equal(r.json.days.at(-1).uses, 1);
  assert.deepEqual(
    r.json.orders.map((o: { code: string }) => o.code),
    ["D1", "D2"]
  );
  assert.deepEqual(Object.keys(r.json.orders[0]).sort(), ["code", "discount", "paid_at", "total"]);
  assert.equal((await call("GET", `/api/shop/discount-codes/${id}/stats`, { bearer: b.access })).status, 404);
});
