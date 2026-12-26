// วิดเจ็ต: กุญแจอ่านอย่างเดียว ข้อมูลตามบทบาท และใช้ไม่ได้หลังออกจากระบบ
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  ipN++;
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    DEV_LOGIN: "true",
    DEMO_LOGIN: "true",
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    ASSETS: { fetch: async () => new Response("asset") },
  };
});

async function call(method: string, path: string, headers: Record<string, string> = {}, body?: unknown) {
  const res = await worker.fetch(
    new Request(ORIGIN + path, {
      method,
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": `10.13.0.${ipN}`, "X-Client": "app", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }) as never,
    env as never,
    ctx
  );
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, any> };
}
async function login(email: string) {
  const r = await call("POST", "/api/auth/dev", {}, { email, name: "ทดสอบ", platform: "ios" });
  const auth = { Authorization: `Bearer ${r.json.access_token}` };
  const me = await call("GET", "/api/me", auth);
  return { id: String(me.json.user.id), auth };
}
async function key(u: { auth: Record<string, string> }, site: string) {
  return { "X-Widget-Token": String((await call("POST", "/api/widget/token", u.auth, { site })).json.token) };
}
const t = Math.floor(Date.now() / 1000);
const order = (id: string, who: string, status: string, method = "pickup", more: Record<string, unknown> = {}) => {
  const row: Record<string, unknown> = {
    id,
    code: id.toUpperCase(),
    shop_id: "s1",
    customer_id: who,
    method,
    status,
    subtotal: 4500,
    total: 4500,
    qr_payload: "x",
    qr_expires_at: 1,
    created_at: t,
    updated_at: t,
    ...more,
  };
  raw
    .prepare(
      `INSERT INTO orders (${Object.keys(row).join(",")}) VALUES (${Object.keys(row)
        .map(() => "?")
        .join(",")})`
    )
    .run(...(Object.values(row) as string[]));
};

async function setup() {
  const owner = await login("owner@example.com");
  const rider = await login("rider@example.com");
  const cust = await login("cust@example.com");
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, is_open, accept_delivery, created_at) VALUES ('s1', ?, 'ป้าแดง', '0800000000', 'x', 'approved', 1, 1, 1)"
    )
    .run(owner.id);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', 's1', ?, 'delivery', 1)").run(rider.id);
  return { owner, rider, cust };
}

test("ลูกค้า: ออเดอร์ที่ต้องไปรับมาก่อน · ไม่มีออเดอร์ = ร้านโปรดที่เปิดและสั่งเหมือนเดิม · ไม่มียอดเงิน", async () => {
  const { cust } = await setup();
  const k = await key(cust, "customer");
  raw.prepare("INSERT INTO favorites (user_id, shop_id, created_at) VALUES (?, 's1', 1)").run(cust.id);
  assert.deepEqual((await call("GET", "/api/widget", k)).json.favs, [{ id: "s1", name: "ป้าแดง", queue: 0 }]);

  order("a1", cust.id, "preparing", "pickup", { queue_no: 1 });
  order("a2", cust.id, "ready", "pickup", { queue_no: 2, pickup_code: "4821" });
  const r = await call("GET", "/api/widget", k);
  assert.equal(r.json.order.live.pin, "4821");
  assert.equal(r.json.more, 1);
  assert.doesNotMatch(JSON.stringify(r.json), /4500|"total":\d|phone/);
});

test("ร้านเห็นจำนวน คนส่งเห็นเฉพาะงานตัวเอง ไม่มีชื่อลูกค้า", async () => {
  const { owner, rider, cust } = await setup();
  order("b1", cust.id, "slip_review");
  order("b2", cust.id, "preparing", "delivery", { courier_id: rider.id, delivery_note: "ตึกวิศวะ", distance_m: 500 });
  order("b3", cust.id, "preparing", "delivery", { delivery_note: "ไม่ใช่งานของเรา" });
  const b = (await call("GET", "/api/widget", await key(owner, "shop"))).json;
  assert.deepEqual([b.kind, b.state, b.wait, b.cooking, b.ready], ["board", "open", 1, 2, 0]);
  const j = (await call("GET", "/api/widget", await key(rider, "shop"))).json;
  assert.deepEqual([j.kind, j.total, j.out], ["jobs", 1, 0]);
  assert.equal(j.jobs[0].place, "ตึกวิศวะ");
  assert.doesNotMatch(JSON.stringify(j), /ทดสอบ|4500/);
  assert.equal((await call("GET", "/api/widget", await key(cust, "shop"))).json.kind, "none");
});

test("กุญแจวิดเจ็ตอ่านได้แค่วิดเจ็ต · ขอใหม่แล้วอันเก่าตาย · ออกจากระบบแล้วใช้ไม่ได้", async () => {
  const { cust } = await setup();
  const old = await key(cust, "customer");
  assert.equal((await call("GET", "/api/orders", { Authorization: `Bearer ${old["X-Widget-Token"]}` })).status, 401);
  const k = await key(cust, "customer");
  assert.equal((await call("GET", "/api/widget", old)).status, 401);
  assert.equal((await call("GET", "/api/widget", k)).status, 200);
  assert.equal((await call("GET", "/api/widget")).status, 401);
  // ฐานข้อมูลเก็บเฉพาะแฮช
  assert.notEqual(raw.prepare("SELECT id FROM widget_tokens").get()!.id, k["X-Widget-Token"]);
  await call("POST", "/api/auth/app/logout", cust.auth, {});
  assert.equal((await call("GET", "/api/widget", k)).status, 401);
});
