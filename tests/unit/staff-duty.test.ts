// พนักงานเปิด/ปิดรับงาน: มอบงานให้คนที่ปิดอยู่ไม่ได้ เตือนเจ้าของ และปิดสวิตช์ให้หลังร้านปิด
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { closeDuty } from "../../worker/services/duty.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  ipN++;
  pending = [];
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

async function call(method: string, path: string, bearer?: string, body?: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": `10.9.0.${ipN}`, "X-Client": "app" };
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const res = await worker.fetch(
    new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }) as never,
    env as never,
    ctx
  );
  await Promise.all(pending.splice(0));
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, any> };
}
async function login(email: string) {
  const r = await call("POST", "/api/auth/dev", undefined, { email, name: "ทดสอบ", platform: "ios" });
  const me = await call("GET", "/api/me", r.json.access_token);
  return { id: String(me.json.user.id), key: String(r.json.access_token) };
}

async function setup() {
  const owner = await login("owner@example.com");
  const rider = await login("rider@example.com");
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, is_open, accept_delivery, created_at) VALUES ('s1', ?, 'ร้าน', '0800000000', 'x', 'approved', 1, 1, 1)"
    )
    .run(owner.id);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', 's1', ?, 'delivery', 1)").run(rider.id);
  raw
    .prepare(
      "INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES ('o1', 'A1', 's1', ?, 'delivery', 'preparing', 1000, 1000, 'x', 1, 1, 1)"
    )
    .run(owner.id);
  return { owner, rider };
}
const duty = () => raw.prepare("SELECT on_duty FROM shop_staff WHERE id = 'st1'").get()!.on_duty;

test("ปิดรับงาน: มอบงานใหม่ไม่ได้ เจ้าของได้รับเตือน งานเดิมทำต่อได้", async () => {
  const { owner, rider } = await setup();
  assert.equal((await call("GET", "/api/shop", rider.key)).json.on_duty, true);
  assert.equal((await call("GET", "/api/shop", owner.key)).json.on_duty, null);
  assert.equal((await call("POST", "/api/shop/orders/o1/assign", owner.key, { courier_id: rider.id })).status, 200);

  assert.equal((await call("POST", "/api/shop/duty", rider.key, { on: false })).json.on_duty, false);
  const notes = () => raw.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND kind = 'staff_duty'").get(owner.id)!.n;
  assert.equal(notes(), 1);
  await call("POST", "/api/shop/duty", rider.key, { on: false });
  assert.equal(notes(), 1, "กดซ้ำไม่เตือนซ้ำ");
  assert.equal((await call("GET", "/api/shop/staff", owner.key)).json.staff[0].on_duty, 0);
  assert.equal((await call("GET", "/api/shop/staff/couriers", owner.key)).json.couriers[0].on_duty, 0);

  assert.equal((await call("POST", "/api/shop/deliveries/o1/out", rider.key, {})).status, 200, "งานเดิมทำต่อได้");
  assert.equal((await call("POST", "/api/shop/orders/o1/assign", owner.key, { courier_id: rider.id })).status, 200, "คนเดิมอยู่แล้ว");
  await call("POST", "/api/shop/orders/o1/assign", owner.key, { courier_id: null });
  assert.equal((await call("POST", "/api/shop/orders/o1/assign", owner.key, { courier_id: rider.id })).status, 409);
  assert.equal((await call("POST", "/api/shop/duty", owner.key, { on: false })).status, 403);
});

test("ร้านปิดแล้วปิดสวิตช์ให้ หลังส่งหมด · คนที่ไม่เคยกดไม่ถูกปิด", async () => {
  const { rider } = await setup();
  const e = env as never;
  const t = Math.floor(Date.now() / 1000);
  const shop = (open: number) => raw.prepare("UPDATE shops SET is_open = ?").run(open);
  await closeDuty(e, t);
  shop(0);
  await closeDuty(e, t);
  assert.equal(duty(), 1, "แอปที่ไม่มีสวิตช์");

  await call("POST", "/api/shop/duty", rider.key, { on: false });
  await call("POST", "/api/shop/duty", rider.key, { on: true });
  await closeDuty(e, t);
  assert.equal(duty(), 1, "กดเปิดก่อนร้านเปิด ไม่ถูกปิด");
  shop(1);
  await closeDuty(e, t);
  shop(0);
  raw.prepare("UPDATE orders SET courier_id = ?").run(rider.id);
  assert.equal((await closeDuty(e, t)).off, 0, "ยังมีงานค้าง");
  raw.prepare("UPDATE orders SET status = 'delivered'").run();
  assert.equal((await closeDuty(e, t)).off, 1);
  assert.equal(duty(), 0);
});

test("ถึงจุดส่ง: เรียกลูกค้าได้ครั้งเดียว เฉพาะงานของตัวเองที่กำลังส่ง", async () => {
  const { owner, rider } = await setup();
  const cust = await login("cust@example.com");
  raw.prepare("UPDATE orders SET customer_id = ? WHERE id = 'o1'").run(cust.id);
  assert.equal((await call("POST", "/api/shop/deliveries/o1/here", rider.key)).status, 404);
  await call("POST", "/api/shop/orders/o1/assign", owner.key, { courier_id: rider.id });
  assert.equal((await call("POST", "/api/shop/deliveries/o1/here", rider.key)).status, 409);
  assert.equal((await call("POST", "/api/shop/deliveries/o1/here", owner.key)).status, 403);

  await call("POST", "/api/shop/deliveries/o1/out", rider.key);
  // เวลาออกจากร้านเก็บเหมือนตอนร้านกดเอง
  assert.ok(raw.prepare("SELECT ready_at FROM orders WHERE id = 'o1'").get()!.ready_at);
  assert.equal((await call("POST", "/api/shop/deliveries/o1/here", rider.key)).status, 200);
  assert.equal((await call("POST", "/api/shop/deliveries/o1/here", rider.key)).status, 200);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM notifications WHERE kind = 'order_arrived' AND user_id = ?").get(cust.id)!.n, 1);
  assert.equal((await call("GET", "/api/orders/o1", cust.key)).json.live.phase, "here");
  assert.ok((await call("GET", "/api/shop/deliveries", rider.key)).json.jobs[0].arrived_at);
  // ยังส่งต่อได้ตามปกติ
  assert.equal((await call("POST", "/api/shop/deliveries/o1/done", rider.key)).json.status, "delivered");
});
