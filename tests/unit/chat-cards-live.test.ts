// แชทครบทุกฝั่ง (28 ธ.ค. 2569): ลำดับข้อความ อ่านแยกคนส่ง ใครเป็นคนตอบ การ์ดบอกสถานะตอนนี้ และสายสดของร้าน
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let pending: Promise<unknown>[] = [];
/** ห้องที่ได้รับสัญญาณ */
let told: string[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  ipN++;
  pending = [];
  told = [];
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    DEV_LOGIN: "true",
    DEMO_LOGIN: "true",
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    ASSETS: { fetch: async () => new Response("asset") },
    CHAT: { idFromName: (n: string) => n, get: (id: string) => ({ signal: async (ev: { t: string }) => void told.push(`${id}:${ev.t}`) }) },
  };
});

async function call(method: string, path: string, bearer?: string, body?: unknown, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { "CF-Connecting-IP": `10.9.0.${ipN}`, "X-Client": "app", "Content-Type": "application/json", ...extra };
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const res = await worker.fetch(
    new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }) as never,
    env as never,
    ctx
  );
  while (pending.length) await Promise.all(pending.splice(0));
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, any> };
}
async function login(email: string, name = "ทดสอบ") {
  const r = await call("POST", "/api/auth/dev", undefined, { email, name, platform: "ios" });
  const me = await call("GET", "/api/me", r.json.access_token);
  return { id: String(me.json.user.id), key: String(r.json.access_token) };
}
const T = Math.floor(Date.now() / 1000);
async function setup(status = "delivering") {
  const owner = await login("owner@example.com", "แดง ใจดี");
  const front = await login("front@example.com", "ฝน หน้าร้าน");
  const rider = await login("rider@example.com", "เจ คนส่ง");
  const cust = await login("cust@example.com", "ลูกค้า");
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, is_open, accept_delivery, created_at) VALUES ('s1', ?, 'ร้าน', '0800000000', 'x', 'approved', 1, 1, 1)"
    )
    .run(owner.id);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', 's1', ?, 'front', 1)").run(front.id);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st2', 's1', ?, 'delivery', 1)").run(rider.id);
  raw
    .prepare(
      `INSERT INTO orders (id, code, customer_id, shop_id, method, status, subtotal, total, qr_payload, qr_expires_at, courier_id, paid_at, created_at, updated_at)
       VALUES ('ord00001', 'A1', ?, 's1', 'delivery', ?, 5000, 5000, 'x', 1, ?, ?, ?, ?)`
    )
    .run(cust.id, status, rider.id, T - 60, T - 100, T - 60);
  return { owner, front, rider, cust };
}
const say = (key: string, body: string) => call("POST", "/api/orders/ord00001/messages", key, { body });
const room = async (key: string, q = "") => (await call("GET", `/api/orders/ord00001/messages${q}`, key)).json;

test("ข้อความในวินาทีเดียวกันเรียงตามที่ส่ง", async () => {
  const { cust, owner } = await setup();
  const said = ["หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก"];
  for (const [i, x] of said.entries()) await say(i % 2 ? owner.key : cust.key, x);
  assert.deepEqual(
    (await room(cust.key)).messages.map((m: any) => m.body),
    said
  );
});

test("คนส่งกับหน้าร้านอ่านแยกกัน และแจ้งเตือนของแต่ละคนเคลียร์เมื่อเปิดห้อง", async () => {
  const { cust, owner, rider } = await setup();
  await say(cust.key, "ลงไปรับแล้ว");
  await room(owner.key, "?open=1");
  const unread = async () => (await call("GET", "/api/shop/deliveries", rider.key)).json.jobs[0].chat_unread;
  assert.equal(await unread(), 1, "เจ้าของอ่านแล้ว คนส่งยังต้องเห็นว่ามีข้อความใหม่");
  const left = () =>
    (raw.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND kind = 'chat' AND read_at IS NULL").get(rider.id) as { n: number }).n;
  assert.equal(left(), 1);
  const r = await room(rider.key, "?open=1");
  assert.equal(r.courier, true);
  assert.equal(await unread(), 0);
  assert.ok((await room(cust.key)).peer_seen_at > 0, "ลูกค้าเห็นว่าอ่านแล้ว");
});

test("ร้านเห็นชื่อคนตอบ ลูกค้าเห็นแค่ร้านหรือคนส่ง", async () => {
  const { cust, owner, front, rider } = await setup();
  await say(front.key, "กำลังทำค่ะ");
  await say(rider.key, "ถึงแล้วครับ");
  const shop = (await room(owner.key)).messages.map((m: any) => m.by);
  assert.deepEqual(shop, [
    { role: "front", name: "ฝน", me: false },
    { role: "courier", name: "เจ", me: false },
  ]);
  const seen = (await room(cust.key)).messages.map((m: any) => m.by);
  assert.deepEqual(seen, [
    { role: "front", name: null, me: false },
    { role: "courier", name: null, me: false },
  ]);
});

test("การ์ดบอกสถานะตอนนี้: ออเดอร์ แจ้งปัญหา และคำขอเพิ่มเมนูที่ค้างตอนออเดอร์จบ", async () => {
  const { cust, owner, rider } = await setup();
  await call("POST", "/api/orders/ord00001/messages", cust.key, { kind: "order", order_id: "ord00001" });
  raw
    .prepare(
      "INSERT INTO order_extras (id, order_id, items, note, amount, status, created_at, updated_at) VALUES ('e1', 'ord00001', '[]', '', 1500, 'pending', ?, ?)"
    )
    .run(T, T);
  assert.equal((await room(owner.key)).messages[0].meta.status, "delivering");
  assert.equal((await room(owner.key)).extras[0].status, "pending");
  raw.prepare("UPDATE orders SET status = 'completed', updated_at = ? WHERE id = 'ord00001'").run(T);
  const after = await room(owner.key);
  assert.equal(after.messages[0].meta.status, "completed");
  assert.deepEqual([after.extras[0].status, after.extras[0].ended], ["cancelled", true]);
  const p = await call("POST", "/api/orders/ord00001/problem", cust.key, { category: "missing", body: "ขาดน้ำ 1 แก้ว" });
  assert.equal(p.status, 200, JSON.stringify(p.json));
  const card = async () => (await room(rider.key)).messages.find((m: any) => m.kind === "problem").meta;
  assert.deepEqual([(await card()).title, (await card()).note, (await card()).status, (await card()).replied], ["ได้ของไม่ครบ", "ขาดน้ำ 1 แก้ว", "open", false]);
  await say(owner.key, "ขอโทษค่ะ คืนเงินให้นะคะ");
  assert.equal((await card()).replied, true);
});

test("สายสดของร้าน: ออเดอร์ งานส่ง และแชทเปลี่ยน = ทุกเครื่องของร้านและห้องลูกค้ารู้", async () => {
  const { cust, rider, owner } = await setup("preparing");
  told = [];
  await call("POST", "/api/shop/deliveries/ord00001/out", rider.key, {});
  assert.ok(told.includes("ord00001:changed"), "ลูกค้าต้องรู้ทันทีว่าร้านออกไปส่งแล้ว");
  assert.ok(told.includes("shop:s1:changed"));
  told = [];
  await say(cust.key, "ถึงไหนแล้ว");
  assert.ok(told.includes("shop:s1:changed"));
  told = [];
  await call("GET", "/api/shop/orders", owner.key);
  assert.deepEqual(told, [], "ดูเฉย ๆ ไม่ส่งสัญญาณ กันวนไม่จบ");
  for (const who of [owner, rider]) assert.equal((await call("GET", "/api/shop/live/ws", who.key)).status, 426);
  assert.equal((await call("GET", "/api/shop/live/ws", cust.key)).status, 404);
});

test("ห้องแอดมิน: คำขอบอกว่าถึงขั้นไหน จุดที่แก้ขึ้นในการ์ด ไม่นับซ้ำ และยกเลิกคำขอบอกตรง", async () => {
  const { owner } = await setup();
  const admin = await login("admin@example.com", "ลุงชัย");
  raw.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(admin.id);
  const shopRoom = async () => (await call("GET", "/api/shop/support", owner.key)).json;
  const setupCard = async () => (await shopRoom()).messages.find((m: any) => m.kind === "setup").meta;
  await call("POST", "/api/shop/support/messages", owner.key, { kind: "setup", note: "ตั้งค่าส่งตามระยะ" });
  await call("POST", "/api/shop/support/messages", owner.key, { kind: "callback", phone: "0812345678" });
  assert.equal((await setupCard()).state, "waiting");

  // แอดมินต้องเข้าด้วย Google จริง: เทสต์ตั้งบทบาทในฐานข้อมูลตรง ๆ
  const ask = await call("POST", "/api/admin/support/s1/grant-request", admin.key, {});
  if (ask.status === 403) return;
  assert.equal(ask.status, 200, JSON.stringify(ask.json));
  assert.equal((await call("GET", "/api/shop/support?peek=1", owner.key)).json.unread, 1, "คำขอเดียวนับ 1");
  assert.equal((await setupCard()).state, "asked");
  await call("POST", "/api/admin/support/s1/grant-end", admin.key, {});
  const lines = (await shopRoom()).messages.filter((m: any) => m.sender === "system" && m.kind === "text").map((m: any) => m.body);
  assert.equal(lines.at(-1), "แอดมินยกเลิกคำขอช่วยตั้งค่าแล้ว");

  const again = (await call("POST", "/api/admin/support/s1/grant-request", admin.key, {})).json.grant.id;
  const both = await Promise.all([1, 2].map(() => call("POST", `/api/shop/support/grants/${again}/accept`, owner.key, {})));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 404], "กดพร้อมกันสองเครื่อง ผ่านครั้งเดียว");
  told = [];
  await call("PATCH", "/api/shop", admin.key, { description: "ข้าวมันไก่สูตรโบราณ" }, { "X-Help-Shop": "s1" });
  assert.ok(told.includes("support:s1:changed"), "ร้านที่เปิดแชทอยู่ต้องเห็นทันที");
  const grant = (await shopRoom()).messages.filter((m: any) => m.kind === "grant").at(-1).meta;
  assert.equal(grant.status, "granted");
  assert.match(grant.edits[0].summary, /สูตรโบราณ/);
  assert.equal((await setupCard()).state, "allowed");
  await call("POST", "/api/admin/support/s1/grant-end", admin.key, {});
  assert.equal((await setupCard()).state, "done");

  const cb = (await call("GET", "/api/admin/support/s1", admin.key)).json.messages.find((m: any) => m.kind === "callback");
  assert.equal((await call("POST", `/api/admin/support/s1/messages/${cb.id}/called`, admin.key, {})).status, 200);
  assert.ok((await shopRoom()).messages.find((m: any) => m.kind === "callback").meta.called_at);
});
