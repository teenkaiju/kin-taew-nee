// ส่งข้อความซ้ำไม่ขึ้นสองครั้ง และข้อความมากับสัญญาณสด (worker/lib/send-once.ts)
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { messageTable } from "../../worker/lib/send-once.ts";
import { sendIdOf } from "../../shared/send-id.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let pending: Promise<unknown>[] = [];
/** สัญญาณที่แต่ละห้องได้รับ */
let told: { room: string; ev: any }[] = [];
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
    CHAT: { idFromName: (n: string) => n, get: (id: string) => ({ signal: async (ev: any) => void told.push({ room: id, ev }) }) },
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
const KEY = "0b0e8c1e-1111-4222-8333-abcdefabcdef";
const CHAT = "/api/orders/ord00001/messages";
const send = (path: string, key: string, body: string, id?: string, n = 1) =>
  call("POST", path, key, { body, topic: "other" }, id ? { "X-Send-Id": id, "X-Send-Try": String(n) } : {});
const count = (table: string) => (raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

test("ที่อยู่ที่ส่งข้อความได้ตรงกับตาราง", () => {
  assert.equal(messageTable("/api/orders/o1/messages"), "order_messages");
  assert.equal(messageTable("/api/orders/o1/messages/photo"), "order_messages");
  assert.equal(messageTable("/api/shop/support/photo"), "support_messages");
  assert.equal(messageTable("/api/admin/support/s1/messages"), "support_messages");
  assert.equal(messageTable("/api/team-chat/messages"), "team_messages");
  assert.equal(messageTable("/api/admin/team-chats/u1/photo"), "team_messages");
  assert.equal(messageTable("/api/shops/s1/ask"), "ask_messages");
  assert.equal(messageTable("/api/shop/asks/a1/messages"), "ask_messages");
  assert.equal(messageTable("/api/orders/o1/extras"), null);
  assert.equal(messageTable("/api/orders"), null);
});

test("ลองส่งซ้ำด้วยรหัสเดิม: มีข้อความเดียว ตอบรหัสเดิม และแจ้งเตือนครั้งเดียว", async () => {
  const { cust, owner } = await setup();
  const a = await send(CHAT, cust.key, "ถึงแล้ว", KEY);
  const notes = count("notifications");
  const b = await send(CHAT, cust.key, "ถึงแล้ว", KEY, 2);
  assert.equal(b.status, 200);
  assert.equal(b.json.id, a.json.id);
  assert.equal(b.json.created_at, a.json.created_at);
  assert.equal(a.json.id, await sendIdOf(cust.id, CHAT, KEY), "เว็บคิดรหัสเดียวกันได้เอง");
  assert.equal(count("order_messages"), 1);
  assert.equal(count("notifications"), notes);
  // คนอื่นใช้รหัสเดียวกันไม่ชนกัน
  const c = await send(CHAT, owner.key, "รับทราบ", KEY, 2);
  assert.notEqual(c.json.id, a.json.id);
  assert.equal(count("order_messages"), 2);
});

test("ลองใหม่ทั้งที่ครั้งแรกไปไม่ถึง: บันทึกตามปกติ · ไม่มีรหัส (แอปรุ่นเก่า) ทำงานเหมือนเดิม", async () => {
  const { cust } = await setup();
  assert.equal((await send(CHAT, cust.key, "ครั้งแรกหาย", KEY, 3)).status, 200);
  await send(CHAT, cust.key, "ไม่มีรหัส");
  await send(CHAT, cust.key, "ไม่มีรหัส");
  await send(CHAT, cust.key, "รหัสผิดรูปแบบ", "สั้น'; --".replace(/[^ -~]/g, "x"));
  assert.equal(count("order_messages"), 4);
});

test("ห้องอื่นก็ไม่ซ้ำ: ถามก่อนสั่ง ลูกค้าถึงทีมงาน ร้านถึงทีมงาน", async () => {
  const { cust, owner } = await setup();
  for (const [path, key, table] of [
    ["/api/shops/s1/ask", cust.key, "ask_messages"],
    ["/api/team-chat/messages", cust.key, "team_messages"],
    ["/api/shop/support/messages", owner.key, "support_messages"],
  ]) {
    const a = await send(path, key, "สวัสดี", KEY);
    assert.equal(a.status, 200, `${path} ${JSON.stringify(a.json)}`);
    const n = count(table);
    const b = await send(path, key, "สวัสดี", KEY, 2);
    assert.equal(b.json.id, a.json.id, path);
    assert.equal(count(table), n, path);
  }
});

test("ข้อความตัวอักษรมากับสัญญาณ ไม่มีชื่อคนพิมพ์ · การ์ดไม่ส่งเนื้อหา", async () => {
  const { cust, rider, owner } = await setup();
  told = [];
  const r = await send(CHAT, rider.key, "ถึงหน้าหอแล้ว", KEY);
  const ev = told.find((x) => x.room === "ord00001" && x.ev.t === "changed")!.ev;
  assert.deepEqual(ev, { t: "changed", msg: { id: r.json.id, body: "ถึงหน้าหอแล้ว", created_at: r.json.created_at, from: "shop", courier: true } });
  told = [];
  await call("POST", CHAT, cust.key, { kind: "order", order_id: "ord00001" });
  assert.equal(told.find((x) => x.room === "ord00001")?.ev.msg, undefined);
  told = [];
  await send("/api/shop/support/messages", owner.key, "ช่วยดูหน่อย");
  assert.ok(told.some((x) => x.ev.msg?.body === "ช่วยดูหน่อย" && x.ev.msg.from === "shop"));
  assert.ok(!told.some((x) => /admin|inbox/i.test(x.room) && x.ev.msg), "กล่องรวมของแอดมินไม่ได้เนื้อหาข้อความ");
});
