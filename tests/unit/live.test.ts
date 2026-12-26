// แจ้งเตือนสด: ขั้นที่โชว์ และการส่งไป iPhone ผ่าน Apple Push
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sweepLive } from "../../worker/services/live.ts";
import { liveState, type LiveInput } from "../../shared/live.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
const base: LiveInput = { method: "pickup", status: "preparing", ahead: 2, asking: false };

test("ขั้นของแจ้งเตือนสด: คิว คิวถัดไป รหัสรับ เวลาออกจากร้านจริง", () => {
  const T = 1_000_000;
  assert.deepEqual(liveState(base, T), { phase: "cooking", ahead: 2, pin: null, left: null, waited: null, until: null, total: null, renew: false });
  assert.equal(liveState({ ...base, ahead: 0 }, T)!.phase, "next");
  assert.deepEqual(liveState({ ...base, ahead: null }, T)!.phase, "cooking");
  assert.equal(liveState({ ...base, asking: true }, T)!.phase, "answer");
  assert.equal(liveState({ ...base, status: "ready", pickup_code: "4821" }, T)!.pin, "4821");
  assert.equal(liveState({ ...base, status: "delivering", ready_at: 77 }, T)!.left, 77);
  assert.equal(liveState({ ...base, status: "delivering", ready_at: 77, arrived_at: 99 }, T)!.phase, "here");
  assert.equal(liveState({ ...base, status: "served" }, T)!.phase, "done");
  assert.equal(liveState({ ...base, status: "rejected" }, T)!.phase, "cancelled");
  // จ่ายเงิน: นับถอยหลังอายุ QR → ชวนแนบสลิปต่อ 30 นาที → เลิก
  const pay = { ...base, status: "pending_payment", qr_expires_at: T + 600, created_at: T, total: 10000 };
  assert.deepEqual([liveState(pay, T)!.total, liveState(pay, T + 700)!.renew, liveState(pay, T + 1900)!.renew], [10000, true, false]);
  // จ่ายแล้วห้ามมียอด
  assert.equal(liveState({ ...pay, status: "slip_review" }, T)!.total, null);
  assert.deepEqual([liveState(pay, T)!.phase, liveState(pay, T)!.until], ["pay", T + 600]);
  assert.equal(liveState(pay, T + 700)!.phase, "slip");
  assert.equal(liveState({ ...pay, status: "awaiting_slip" }, T + 700)!.phase, "slip");
  assert.equal(liveState(pay, T + 600 + 1800), null);
  assert.equal(liveState({ ...pay, pay_method: "payshop" }, T)!.phase, "payshop");
  // รหัสรับไม่หลุดออกไปก่อนอาหารพร้อม
  assert.equal(liveState({ ...base, pickup_code: "4821" }, T)!.pin, null);
  // นัดรับอีกนาน ยังไม่ต้องขึ้น
  assert.equal(liveState({ ...base, pickup_at: T + 7200 }, T), null);
  assert.equal(liveState({ ...base, pickup_at: T + 600 }, T)!.phase, "cooking");
  // รอร้านรับ: เริ่มบอกเวลาที่รอเมื่อครบ 10 นาที ทีละ 5
  assert.equal(liveState({ ...base, status: "slip_review", slip_uploaded_at: T - 9 * 60 }, T)!.waited, null);
  assert.equal(liveState({ ...base, status: "slip_review", slip_uploaded_at: T - 14 * 60 }, T)!.waited, 10);
});

let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let pending: Promise<unknown>[] = [];
let sent: { url: string; headers: Record<string, string>; aps: Record<string, any> }[] = [];
let answer = 200;
const realFetch = globalThis.fetch;
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  ipN++;
  pending = [];
  sent = [];
  answer = 200;
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const der = new Uint8Array((await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer);
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    DEV_LOGIN: "true",
    DEMO_LOGIN: "true",
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    ASSETS: { fetch: async () => new Response("asset") },
    APNS_KEY: `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----`,
    APNS_KEY_ID: "KEY1234567",
    APNS_TEAM_ID: "TEAM123456",
  };
  globalThis.fetch = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    if (!String(url).includes("push.apple.com")) return new Response("{}", { status: 404 });
    sent.push({ url: String(url), headers: init.headers, aps: JSON.parse(init.body).aps });
    return new Response(answer === 200 ? "" : '{"reason":"Unregistered"}', { status: answer });
  }) as never;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

async function call(method: string, path: string, bearer?: string, body?: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": `10.12.0.${ipN}`, "X-Client": "app" };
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
const TOKEN = "ab".repeat(40);

async function setup() {
  const owner = await login("owner@example.com");
  const cust = await login("cust@example.com");
  const t = Math.floor(Date.now() / 1000);
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, is_open, accept_delivery, created_at) VALUES ('s1', ?, 'ร้าน', '0800000000', 'x', 'approved', 1, 1, 1)"
    )
    .run(owner.id);
  const add = raw.prepare(
    "INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at, queue_no, pickup_code, slip_uploaded_at) VALUES (?, ?, 's1', ?, 'pickup', 'preparing', 1000, 1000, 'x', 1, ?, ?, ?, '4821', ?)"
  );
  add.run("o1", "A1", owner.id, t, t, 1, t);
  add.run("o2", "A2", cust.id, t, t, 2, t);
  return { owner, cust };
}

test("ออเดอร์อื่นเสร็จ คิวขยับ การ์ดของลูกค้าเปลี่ยนเอง แล้วจบเมื่อรับของ", async () => {
  const { owner, cust } = await setup();
  const d = await call("GET", "/api/orders/o2", cust.key);
  assert.deepEqual(d.json.live, { phase: "cooking", ahead: 1, pin: null, left: null, waited: null, until: null, total: null, renew: false });
  assert.equal((await call("POST", "/api/orders/o2/live", cust.key, { token: TOKEN, environment: "sandbox" })).status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, `https://api.sandbox.push.apple.com/3/device/${TOKEN}`);
  assert.equal(sent[0].headers["apns-push-type"], "liveactivity");
  assert.equal(sent[0].headers["apns-topic"], "com.kintaewnee.customer.push-type.liveactivity");

  await call("POST", "/api/shop/orders/o1/advance", owner.key);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].aps["content-state"].phase, "next");
  assert.equal(sent[1].aps.alert, undefined);
  // ใบแรกจบ คิวของใบนี้ไม่เปลี่ยน = ไม่ส่งซ้ำ
  await call("POST", "/api/shop/orders/o1/advance", owner.key);
  assert.equal(sent.length, 2);

  await call("POST", "/api/shop/orders/o2/advance", owner.key);
  assert.equal(sent[2].aps["content-state"].pin, "4821");
  assert.ok(sent[2].aps.alert);
  assert.equal(sent[2].headers["apns-priority"], "10");
  // จ่ายแล้ว: ไม่มียอดเงินบนหน้าจอล็อก
  assert.doesNotMatch(JSON.stringify(sent), /฿|"total":\d|delivery_/);

  await call("POST", "/api/orders/o2/received", cust.key);
  assert.equal(sent[3].aps.event, "end");
  assert.equal(sent[3].aps["dismissal-date"] - sent[3].aps.timestamp, 900);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM live_activities").get()!.n, 0);
});

test("การ์ดถูกปิดในเครื่องแล้ว = ลบ token · คนอื่นลงทะเบียนออเดอร์เราไม่ได้ · ไม่มีกุญแจ = ไม่ส่ง", async () => {
  const { owner, cust } = await setup();
  assert.equal((await call("POST", "/api/orders/o2/live", owner.key, { token: TOKEN })).status, 404);
  assert.equal((await call("POST", "/api/orders/o2/live", cust.key, { token: "zz" })).status, 400);
  answer = 410;
  await call("POST", "/api/orders/o2/live", cust.key, { token: TOKEN });
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM live_activities").get()!.n, 0);

  answer = 200;
  delete env.APNS_KEY;
  await call("POST", "/api/orders/o2/live", cust.key, { token: TOKEN });
  const n = sent.length;
  await call("POST", "/api/shop/orders/o1/advance", owner.key);
  assert.equal(sent.length, n);
  // ค้างเกิน 12 ชั่วโมง = ลบ
  await sweepLive(env as never, Math.floor(Date.now() / 1000) + 13 * 3600);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM live_activities").get()!.n, 0);
});

test("ขอ QR ใหม่: ออเดอร์เดิม ราคาเดิม เฉพาะเจ้าของออเดอร์ ภายใน 30 นาที และร้านยังขายอยู่", async () => {
  const { owner, cust } = await setup();
  const t = Math.floor(Date.now() / 1000);
  raw.prepare("INSERT INTO menu_items (id, shop_id, name, price, available) VALUES ('m1', 's1', 'ข้าวมันไก่', 5000, 1)").run();
  raw
    .prepare(
      "INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES ('q1', 'Q1', 's1', ?, 'pickup', 'awaiting_slip', 5000, 5000, 'old', ?, ?, ?)"
    )
    .run(cust.id, t - 60, t - 660, t - 660);
  raw.prepare("INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty) VALUES ('i1', 'q1', 'm1', 'ข้าวมันไก่', 5000, 1)").run();
  const ask = (key: string) => call("POST", "/api/orders/q1/new-qr", key, {});
  assert.equal((await call("GET", "/api/orders/q1", cust.key)).json.live.renew, true);
  assert.equal((await ask(owner.key)).status, 404);
  raw.prepare("UPDATE menu_items SET available = 0").run();
  assert.equal((await ask(cust.key)).json.code, "item_gone");
  raw.prepare("UPDATE menu_items SET available = 1, price = 9900").run();
  raw.prepare("UPDATE shops SET is_open = 0").run();
  assert.equal((await ask(cust.key)).json.code, "shop_closed");
  raw.prepare("UPDATE shops SET is_open = 1, promptpay_id = '0899999999'").run();
  const ok = await ask(cust.key);
  assert.equal(ok.status, 200);
  const o = raw.prepare("SELECT status, total, qr_payload, qr_expires_at FROM orders WHERE id = 'q1'").get() as Record<string, any>;
  assert.equal(o.status, "pending_payment");
  assert.equal(o.total, 5000);
  assert.ok(o.qr_expires_at >= t + 890);
  assert.match(o.qr_payload, /0066899999999.*540550\.00/);
  // กดซ้ำตอน QR ยังใช้ได้ = อันเดิม
  assert.equal((await ask(cust.key)).json.qr_expires_at, o.qr_expires_at);
  raw.prepare("UPDATE orders SET created_at = ?, qr_expires_at = ? WHERE id = 'q1'").run(t - 1900, t - 60);
  assert.equal((await ask(cust.key)).json.code, "order_too_old");
  raw.prepare("UPDATE orders SET status = 'slip_review', created_at = ? WHERE id = 'q1'").run(t);
  assert.equal((await ask(cust.key)).status, 409);
});
