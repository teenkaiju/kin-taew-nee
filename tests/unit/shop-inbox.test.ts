// กล่องแจ้งเตือนของร้าน: แยกหมวด ต้องทำ ยุบแถว พนักงานไม่เห็นเรื่องเงิน สวิตช์เด้งรายหมวด เก็บ 30 วัน
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { noteThread, parseShopPrefs, shopNoteCategory } from "../../shared/shop-notes.ts";
import { runDailyCleanup } from "../../worker/services/cleanup.ts";

const ORIGIN = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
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
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    ASSETS: { fetch: async () => new Response("asset") },
  };
});

async function call(method: string, path: string, bearer?: string, body?: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": `10.8.0.${ipN}`, "X-Client": "app" };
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
const T = Math.floor(Date.now() / 1000);
let seq = 0;
const note = (user: string, kind: string, url: string, at = T, read: number | null = null) =>
  raw
    .prepare(
      "INSERT INTO notifications (id, user_id, kind, title, body, title_en, body_en, url, created_at, read_at) VALUES (?, ?, ?, 't', 'b', 't', 'b', ?, ?, ?)"
    )
    .run(`n${++seq}`, user, kind, url, at, read);

async function setup() {
  const owner = await login("owner@example.com");
  const front = await login("front@example.com");
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, is_open, fee_overdue, created_at) VALUES ('s1', ?, 'ร้าน', '0800000000', 'x', 'approved', 1, 1, 1)"
    )
    .run(owner.id);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', 's1', ?, 'front', 1)").run(front.id);
  raw
    .prepare(
      "INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES ('o1', 'A1', 's1', ?, 'pickup', 'slip_review', 1000, 1000, 'x', 1, 1, 1)"
    )
    .run(owner.id);
  return { owner, front };
}

test("หมวดและการยุบแถว", () => {
  assert.deepEqual(["order_new", "payback", "chat", "problem", "banner_review", "review", "ไม่รู้จัก"].map(shopNoteCategory), [
    "order",
    "money",
    "chat",
    "problem",
    "promote",
    "shop",
    "shop",
  ]);
  const chat = { kind: "chat", url: "/shop?chat=o1" };
  assert.equal(noteThread({ ...chat, created_at: T }), noteThread({ ...chat, created_at: T - 3 * 86400 }), "แชทห้องเดียวกันข้ามวัน");
  const o = { kind: "order_new", url: "/shop" };
  assert.notEqual(noteThread({ ...o, created_at: T }), noteThread({ ...o, created_at: T - 86400 }));
  assert.equal(parseShopPrefs('{"shop":{"order":false,"chat":false}}').order, true, "ออเดอร์ปิดไม่ได้");
  assert.equal(parseShopPrefs('{"shop":{"order":false,"chat":false}}').chat, false);
});

test("กล่องของเจ้าของและพนักงาน", async () => {
  const { owner, front } = await setup();
  for (const u of [owner.id, front.id]) {
    note(u, "order_new", "/shop");
    note(u, "payback", "/shop/payback");
    note(u, "order_cancelled", "/shop/refunds");
    note(u, "order_ready", "/o/x");
  }
  const mine = (await call("GET", "/api/shop/inbox", owner.key)).json;
  assert.deepEqual(mine.notes.map((n: any) => n.category).sort(), ["money", "order", "order"]);
  assert.deepEqual(
    mine.todo.map((x: any) => x.kind),
    ["orders", "fee"]
  );
  const staff = (await call("GET", "/api/shop/inbox", front.key)).json;
  assert.deepEqual(staff.notes.map((n: any) => [n.kind, n.url]).sort(), [
    ["order_cancelled", "/shop"],
    ["order_new", "/shop"],
  ]);
  assert.deepEqual(
    staff.todo.map((x: any) => x.kind),
    ["orders"]
  );
  assert.ok(!staff.categories.includes("money"));

  await call("POST", "/api/notifications/read", owner.key, { category: "order" });
  const after = (await call("GET", "/api/shop/inbox", owner.key)).json.notes;
  assert.deepEqual(
    after.filter((n: any) => !n.read).map((n: any) => n.kind),
    ["payback"]
  );
  assert.equal((await call("POST", "/api/notifications/read", owner.key, { category: "x" })).status, 400);
});

test("สวิตช์ฝั่งร้านกับฝั่งลูกค้าไม่ทับกัน", async () => {
  const { owner } = await setup();
  const saved = await call("PUT", "/api/shop/inbox/prefs", owner.key, { chat: false, order: false });
  assert.equal(saved.json.prefs.chat, false);
  assert.equal(saved.json.prefs.order, true);
  await call("PUT", "/api/account/notify-prefs", owner.key, { daily_spin: false });
  assert.equal((await call("GET", "/api/shop/inbox", owner.key)).json.prefs.chat, false);
  assert.equal((await call("GET", "/api/account/notify-prefs", owner.key)).json.prefs.daily_spin, false);
  await call("PUT", "/api/shop/inbox/prefs", owner.key, { money: false });
  assert.equal((await call("GET", "/api/account/notify-prefs", owner.key)).json.prefs.daily_spin, false);
});

test("เก็บเรื่องของร้าน 30 วัน แชทและฝั่งลูกค้า 7 วัน", async () => {
  const { owner } = await setup();
  const d = (n: number) => T - n * 86400;
  note(owner.id, "payback", "/shop/payback", d(20));
  note(owner.id, "payback", "/shop/payback", d(31));
  note(owner.id, "chat", "/shop?chat=o1", d(8));
  note(owner.id, "order_ready", "/o/x", d(8));
  note(owner.id, "order_ready", "/o/x", d(6));
  await runDailyCleanup(env as never);
  assert.deepEqual(
    raw
      .prepare("SELECT kind, created_at FROM notifications ORDER BY created_at")
      .all()
      .map((r: any) => [r.kind, Math.round((T - r.created_at) / 86400)]),
    [
      ["payback", 20],
      ["order_ready", 6],
    ]
  );
});
