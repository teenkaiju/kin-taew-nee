// คนส่ง: ได้แจ้งเตือนเมื่อลูกค้าทัก เห็นข้อความล่าสุดในงาน ส่งรูปตอนส่งถึง และรู้เมื่องานถูกย้ายหรือยกเลิก
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { runDailyCleanup } from "../../worker/services/cleanup.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let pending: Promise<unknown>[] = [];
/** R2 จำลอง */
function fakeR2() {
  const files = new Map<string, { body: ArrayBuffer; type?: string }>();
  return {
    put: async (k: string, v: ArrayBuffer, o?: { httpMetadata?: { contentType?: string } }) =>
      void files.set(k, { body: v, type: o?.httpMetadata?.contentType }),
    get: async (k: string) => {
      const f = files.get(k);
      return f ? { body: f.body, arrayBuffer: async () => f.body, httpMetadata: { contentType: f.type } } : null;
    },
    delete: async (k: string | string[]) => void [k].flat().forEach((x) => files.delete(x)),
    list: async ({ prefix }: { prefix: string }) => ({
      objects: [...files.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })),
      truncated: false,
    }),
    files,
  };
}
let r2: ReturnType<typeof fakeR2>;
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  ipN++;
  pending = [];
  r2 = fakeR2();
  env = {
    DB: db.d1,
    SLIPS: r2,
    APP_URL: ORIGIN,
    DEV_LOGIN: "true",
    DEMO_LOGIN: "true",
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    ASSETS: { fetch: async () => new Response("asset") },
  };
});

async function send(method: string, path: string, bearer?: string, body?: BodyInit, type?: string) {
  const headers: Record<string, string> = { "CF-Connecting-IP": `10.8.0.${ipN}`, "X-Client": "app" };
  if (type) headers["Content-Type"] = type;
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const res = await worker.fetch(new Request(ORIGIN + path, { method, headers, body }) as never, env as never, ctx);
  while (pending.length) await Promise.all(pending.splice(0));
  return res;
}
async function call(method: string, path: string, bearer?: string, body?: unknown) {
  const res = await send(method, path, bearer, body === undefined ? undefined : JSON.stringify(body), "application/json");
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, any> };
}
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
async function photo(path: string, bearer: string, bytes: Uint8Array = JPG) {
  const form = new FormData();
  form.append("file", new File([bytes as BlobPart], "a.jpg", { type: "image/jpeg" }));
  const res = await send("POST", path, bearer, form);
  return { status: res.status, json: (await res.json()) as Record<string, any> };
}
async function login(email: string) {
  const r = await call("POST", "/api/auth/dev", undefined, { email, name: "ทดสอบ", platform: "ios" });
  const me = await call("GET", "/api/me", r.json.access_token);
  return { id: String(me.json.user.id), key: String(r.json.access_token) };
}
async function setup() {
  const [owner, rider, other, cust] = [
    await login("owner@example.com"),
    await login("rider@example.com"),
    await login("rider2@example.com"),
    await login("cust@example.com"),
  ];
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, is_open, accept_delivery, created_at) VALUES ('s1', ?, 'ร้าน', '0800000000', 'x', 'approved', 1, 1, 1)"
    )
    .run(owner.id);
  for (const [id, u] of [
    ["st1", rider],
    ["st2", other],
  ] as const)
    raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES (?, 's1', ?, 'delivery', 1)").run(id, u.id);
  const t = Math.floor(Date.now() / 1000);
  raw
    .prepare(
      "INSERT INTO orders (id, code, shop_id, customer_id, courier_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES ('ord1', 'A1', 's1', ?, ?, 'delivery', 'preparing', 1000, 1000, 'x', 1, ?, ?)"
    )
    .run(cust.id, rider.id, t, t);
  return { owner, rider, other, cust };
}
const notes = (user: string, kind: string) =>
  raw.prepare("SELECT * FROM notifications WHERE user_id = ? AND kind = ? ORDER BY created_at").all(user, kind) as Record<string, any>[];
const job = async (key: string) => (await call("GET", "/api/shop/deliveries", key)).json.jobs[0];

test("ลูกค้าทักระหว่างส่ง: คนส่งได้แจ้งเตือน เห็นข้อความล่าสุดในงาน เปิดอ่านแล้วตัวเลขหาย", async () => {
  const { owner, rider, other, cust } = await setup();
  await call("POST", "/api/shop/deliveries/ord1/out", rider.key, {});
  assert.equal((await call("POST", "/api/orders/ord1/messages", cust.key, { body: "อยู่ชั้น 3 นะคะ" })).status, 200);
  assert.equal(notes(rider.id, "chat").length, 1);
  assert.equal(notes(rider.id, "chat")[0].url, "/shop?chat=ord1");
  assert.equal(notes(owner.id, "chat").length, 1, "เจ้าของยังได้เหมือนเดิม");
  assert.equal(notes(other.id, "chat").length, 0, "คนส่งที่ไม่ได้รับงานนี้ไม่ได้");
  const j = await job(rider.key);
  assert.equal(j.chat_unread, 1);
  assert.deepEqual([j.chat_last.body, j.chat_last.mine], ["อยู่ชั้น 3 นะคะ", false]);

  raw.prepare("UPDATE order_messages SET created_at = created_at - 5").run();
  await call("GET", "/api/orders/ord1/messages", rider.key);
  assert.equal((await job(rider.key)).chat_unread, 0);
  assert.ok(notes(rider.id, "chat")[0].read_at);
  assert.equal((await call("POST", "/api/orders/ord1/messages", rider.key, { body: "กำลังขึ้นไปครับ" })).status, 200);
  assert.equal((await job(rider.key)).chat_last.mine, true);
  assert.equal((await call("GET", "/api/orders/ord1/messages", other.key)).status, 404);
  // ปิดเสียงห้องมีผลทั้งร้าน จึงเป็นของเจ้าของกับหน้าร้าน
  assert.equal((await call("POST", "/api/orders/ord1/chat/mute", rider.key, { muted: true })).status, 404);
  assert.equal((await call("POST", "/api/orders/ord1/chat/mute", owner.key, { muted: true })).status, 200);
});

test("ส่งถึงพร้อมรูป: ลูกค้าเห็นรูปในออเดอร์และแชท คนอื่นเปิดไม่ได้", async () => {
  const { owner, rider, other, cust } = await setup();
  assert.equal((await photo("/api/shop/deliveries/ord1/photo", rider.key)).status, 409, "ยังไม่ส่งถึง");
  await call("POST", "/api/shop/deliveries/ord1/out", rider.key, {});
  assert.equal((await photo("/api/shop/deliveries/ord1/done", other.key)).status, 404);
  assert.equal((await photo("/api/shop/deliveries/ord1/done", rider.key, new Uint8Array([1, 2, 3]))).status, 400);
  assert.equal(raw.prepare("SELECT status FROM orders").get()!.status, "delivering", "รูปใช้ไม่ได้ = ยังไม่จบงาน");

  const done = await photo("/api/shop/deliveries/ord1/done", rider.key);
  assert.deepEqual([done.status, done.json.status], [200, "delivered"]);
  const o = (await call("GET", "/api/orders/ord1", cust.key)).json.order;
  assert.equal(o.delivered_photo, done.json.photo);
  assert.equal((await job(rider.key)).photo, done.json.photo);
  const msgs = (await call("GET", "/api/orders/ord1/messages", cust.key)).json.messages;
  assert.deepEqual([msgs.at(-1).kind, msgs.at(-1).id, msgs.at(-1).meta.proof], ["image", done.json.photo, true]);
  assert.match(notes(cust.id, "order_delivered")[0].body, /มีรูป/);
  const file = `/api/orders/ord1/messages/${done.json.photo}/photo`;
  const seen = await send("GET", file, cust.key);
  assert.deepEqual(new Uint8Array(await seen.arrayBuffer()), JPG);
  assert.equal((await send("GET", file, owner.key)).status, 200);
  assert.equal((await send("GET", file, other.key)).status, 404);
  assert.equal((await photo("/api/shop/deliveries/ord1/done", rider.key)).status, 409, "กดซ้ำ");
  assert.equal(r2.files.size, 1, "กดซ้ำไม่ทิ้งไฟล์ค้าง");

  // ถ่ายใหม่ได้ รูปล่าสุดขึ้นหน้าออเดอร์
  const again = await photo("/api/shop/deliveries/ord1/photo", rider.key);
  assert.equal(again.status, 200);
  assert.equal((await call("GET", "/api/orders/ord1", cust.key)).json.order.delivered_photo, again.json.photo);
  assert.equal(notes(cust.id, "order_photo").length, 1);

  // จบเกิน 24 ชม. แชทและรูปหาย
  raw.prepare("UPDATE orders SET status = 'completed', updated_at = updated_at - 90000").run();
  assert.equal((await call("GET", "/api/orders/ord1", cust.key)).json.order.delivered_photo, null);
  assert.equal((await photo("/api/shop/deliveries/ord1/photo", rider.key)).status, 409);
  await runDailyCleanup(env as never);
  assert.equal(raw.prepare("SELECT delivered_photo FROM orders").get()!.delivered_photo, null);
  assert.equal(r2.files.size, 0, "ไฟล์รูปลบพร้อมแชท");
});

test("แอปรุ่นเก่ากดส่งถึงโดยไม่มีรูปได้เหมือนเดิม", async () => {
  const { rider, cust } = await setup();
  await call("POST", "/api/shop/deliveries/ord1/out", rider.key);
  assert.equal((await call("POST", "/api/shop/deliveries/ord1/done", rider.key, {})).json.status, "delivered");
  assert.equal((await call("GET", "/api/orders/ord1", cust.key)).json.order.delivered_photo, null);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM order_messages").get()!.n, 0);
});

test("ร้านย้ายงานหรือยกเลิกออเดอร์: คนส่งเดิมได้แจ้งเตือน", async () => {
  const { owner, rider, other } = await setup();
  await call("POST", "/api/shop/orders/ord1/assign", owner.key, { courier_id: rider.id });
  assert.equal(notes(rider.id, "staff_job").length, 0, "มอบคนเดิมซ้ำไม่แจ้ง");
  await call("POST", "/api/shop/orders/ord1/assign", owner.key, { courier_id: other.id });
  assert.match(notes(rider.id, "staff_job")[0].body, /ให้คนอื่นไปส่งแทน/);
  assert.equal((await call("POST", "/api/shop/orders/ord1/reject", owner.key, { reason: "ของหมด" })).status, 200);
  assert.ok(notes(other.id, "staff_job").some((n) => /ยกเลิกแล้ว/.test(n.body)));
  assert.equal(notes(rider.id, "staff_job").length, 1, "คนที่ไม่ได้ถืองานแล้วไม่ต้องรู้");
});
