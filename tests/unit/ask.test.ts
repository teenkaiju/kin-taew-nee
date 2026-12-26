// ลูกค้าทักร้านก่อนสั่ง: ห้องละคู่ เข้ารหัส บล็อกได้ทั้งสองฝั่ง เงียบ 3 วันหาย
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { runDailyCleanup } from "../../worker/services/cleanup.ts";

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
    DATA_KEY: btoa("k".repeat(32)),
    ASSETS: { fetch: async () => new Response("asset") },
  };
});
async function call(method: string, path: string, key?: string, body?: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": `10.15.0.${ipN}`, "X-Client": "app" };
  if (key) headers.Authorization = `Bearer ${key}`;
  const res = await worker.fetch(
    new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }) as never,
    env as never,
    ctx
  );
  while (pending.length) await Promise.all(pending.splice(0));
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, any> };
}
async function login(email: string, name = "ทดสอบ ระบบ") {
  const r = await call("POST", "/api/auth/dev", undefined, { email, name, platform: "ios" });
  const key = String(r.json.access_token);
  return { key, id: String((await call("GET", "/api/me", key)).json.user.id) };
}
const n = (sql: string) => (raw.prepare(sql).get() as { n: number }).n;

async function setup() {
  const [owner, front, rider, a, b] = [
    await login("o@x.co"),
    await login("f@x.co"),
    await login("r@x.co"),
    await login("a@x.co", "สมชาย ใจดี"),
    await login("b@x.co"),
  ];
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, is_open, created_at) VALUES ('s1', ?, 'ป้าแดง', 'x', 'x', 'approved', 1, 1)"
    )
    .run(owner.id);
  for (const [u, role] of [
    [front, "front"],
    [rider, "delivery"],
  ] as const)
    raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES (?, 's1', ?, ?, 1)").run(role, u.id, role);
  const say = (who: { key: string }, body: string) => call("POST", "/api/shops/s1/ask", who.key, { body });
  return { owner, front, rider, a, b, say };
}

test("ถาม–ตอบ: ร้านเห็นชื่อย่อ ไม่มีเบอร์ · อ่านแล้วเลขหาย · แจ้งเตือนครั้งเดียวต่อรอบ · เก็บแบบเข้ารหัส", async () => {
  const { owner, front, rider, a, b, say } = await setup();
  assert.equal((await say(a, "มีที่นั่งไหม")).status, 200);
  assert.equal((await say(a, "มา 5 คน")).status, 200);
  assert.equal(n("SELECT COUNT(*) n FROM notifications WHERE url LIKE '/shop/chat?ask=%'"), 2); // เจ้าของ + หน้าร้าน คนละ 1
  assert.equal(n("SELECT COUNT(*) n FROM ask_messages WHERE body LIKE 'enc1:%'"), 2);
  const list = (await call("GET", "/api/shop/orders", front.key)).json.asks;
  assert.equal(list.length, 1);
  assert.equal(list[0].unread, 2);
  assert.equal(list[0].last.body, "มา 5 คน");
  assert.doesNotMatch(JSON.stringify(list), /ใจดี|phone|@x/);
  assert.equal((await call("GET", "/api/shop/badges", owner.key)).json.ask_unread, 2);
  const id = list[0].id;
  assert.equal((await call("GET", `/api/shop/asks/${id}`, rider.key)).status, 403);
  assert.equal((await call("GET", `/api/shop/asks/${id}`, b.key)).status, 404);
  assert.deepEqual(
    (await call("GET", `/api/shop/asks/${id}`, owner.key)).json.messages.map((m: any) => m.mine),
    [false, false]
  );
  assert.equal((await call("GET", "/api/shop/badges", owner.key)).json.ask_unread, 0);
  assert.equal((await call("POST", `/api/shop/asks/${id}/messages`, front.key, { body: "มีครับ" })).status, 200);
  const un = (await call("GET", "/api/chats/unread", a.key)).json;
  assert.deepEqual([un.chats, un.asks, un.latest_ask.body], [0, 1, "มีครับ"]);
  assert.equal((await call("GET", "/api/chats", a.key)).json.asks[0].unread, 1);
  assert.equal((await call("GET", "/api/shops/s1/ask", a.key)).json.messages.length, 3);
  assert.equal((await call("GET", "/api/chats/unread", a.key)).json.asks, 0);
  // คนอื่นไม่เห็นห้องนี้
  assert.deepEqual((await call("GET", "/api/shops/s1/ask", b.key)).json.messages, []);
  assert.equal((await say(owner, "x")).status, 409);
});

test("ร้านปิด: ตอบอัตโนมัติไม่เกินชั่วโมงละครั้ง และร้านยังเห็นว่ายังไม่อ่าน", async () => {
  const { owner, a, say } = await setup();
  raw.prepare("UPDATE shops SET is_open = 0, chat_auto_reply = 'ร้านปิดครับ'").run();
  await say(a, "เปิดกี่โมง");
  await say(a, "ฮัลโหล");
  assert.equal(n("SELECT COUNT(*) n FROM ask_messages WHERE auto = 1"), 1);
  assert.equal((await call("GET", "/api/shop/badges", owner.key)).json.ask_unread, 2);
});

test("บล็อกและแจ้ง: ร้านบล็อกแล้วทักไม่ได้ ห้องหายจากรายการ · พนักงานบล็อกไม่ได้ · ลูกค้าบล็อกร้าน ร้านส่งไม่ได้", async () => {
  const { owner, front, a, b, say } = await setup();
  await say(a, "สวัสดี");
  await say(b, "ถามหน่อย");
  const asks = (await call("GET", "/api/shop/orders", owner.key)).json.asks as { id: string }[];
  const roomOf = (u: { id: string }) => (raw.prepare("SELECT id FROM ask_chats WHERE customer_id = ?").get(u.id) as { id: string }).id;
  assert.equal(asks.length, 2);
  assert.equal((await call("POST", `/api/shop/asks/${roomOf(a)}/block`, front.key)).status, 403);
  assert.equal((await call("POST", `/api/shop/asks/${roomOf(a)}/report`, front.key, { reason: "ก่อกวน" })).status, 200);
  assert.equal(n("SELECT COUNT(*) n FROM support_messages"), 1);
  assert.equal((await call("POST", `/api/shop/asks/${roomOf(a)}/block`, owner.key)).status, 200);
  assert.equal((await say(a, "อีกครั้ง")).json.code, "blocked_by_shop");
  assert.equal((await call("GET", "/api/shop/orders", owner.key)).json.asks.length, 1);
  await call("POST", "/api/shops/s1/block", b.key);
  assert.equal((await call("POST", `/api/shop/asks/${roomOf(b)}/messages`, owner.key, { body: "x" })).json.code, "blocked");
  assert.equal((await say(b, "x")).json.code, "blocked");
  assert.equal((await call("POST", "/api/shops/s1/ask/report", b.key, { reason: "หยาบคาย" })).status, 200);
  assert.equal(n("SELECT COUNT(*) n FROM team_messages"), 1);
});

test("เงียบ 3 วัน: หายทันที ทักใหม่ได้ห้องว่าง และงานประจำวันลบจริง", async () => {
  const { owner, a, say } = await setup();
  await say(a, "เก่า");
  raw.prepare("UPDATE ask_chats SET last_at = last_at - 260000").run();
  assert.deepEqual((await call("GET", "/api/shops/s1/ask", a.key)).json.messages, []);
  assert.equal((await call("GET", "/api/shop/orders", owner.key)).json.asks.length, 0);
  await say(a, "ใหม่");
  assert.deepEqual(
    (await call("GET", "/api/shops/s1/ask", a.key)).json.messages.map((m: any) => m.body),
    ["ใหม่"]
  );
  raw.prepare("UPDATE ask_chats SET last_at = last_at - 260000").run();
  await runDailyCleanup(env as never);
  assert.equal(n("SELECT COUNT(*) n FROM ask_messages") + n("SELECT COUNT(*) n FROM ask_chats"), 0);
});
