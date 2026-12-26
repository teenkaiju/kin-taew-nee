/** ออเดอร์จบแล้วคุยต่อได้ 24 ชม. · ลบแชทเฉพาะฝั่งตัวเอง */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const site: Record<string, string> = { own: SHOP, front: SHOP, rider: SHOP, cus: CUS, oth: CUS };
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
const sec = () => Math.floor(Date.now() / 1000);

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: CUS, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  const t = sec();
  for (const u of Object.keys(site)) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, 'customer', ?)").run(u, `${u}@x.co`, u, t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 80 * 86400);
  }
  raw.prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s','own','s','x','x','approved',?)").run(t);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('f1','s','front','front',?), ('f2','s','rider','delivery',?)").run(t, t);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, qr_payload, qr_expires_at, created_at, updated_at, courier_id)
       VALUES ('o', 'A1', 's', 'cus', 'delivery', 'completed', 5000, 0, 5000, 'x', ?, ?, ?, 'rider')`
    )
    .run(t, t - 7200, t - 3600);
});

async function call(who: string, method: string, path: string, body?: unknown, want = 200) {
  const res = await worker.fetch(
    new Request(`${site[who]}/api${path}`, {
      method,
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: site[who], "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as never,
    env as never,
    ctx
  );
  await Promise.all(jobs.splice(0));
  const text = await res.text();
  assert.equal(res.status, want, `${method} ${path}: ${text}`);
  return JSON.parse(text) as Record<string, any>;
}
const say = (who: string, body: string, want = 200) => call(who, "POST", "/orders/o/messages", { body }, want);
const bodies = async (who: string) => (await call(who, "GET", "/orders/o/messages")).messages.map((m: any) => m.body);
const shopRow = async () => {
  const r = await call("own", "GET", "/shop/orders");
  return [...r.orders, ...r.chats].find((o: any) => o.id === "o");
};

test("จบไม่เกิน 24 ชม. คุยได้ทั้งสองฝั่ง และบอกเวลาที่จะลบ", async () => {
  await say("cus", "ลืมช้อน");
  await say("own", "มารับได้เลย");
  const r = await call("cus", "GET", "/orders/o/messages");
  assert.equal(r.open, true);
  assert.ok(Math.abs(r.deletes_at - (sec() - 3600 + 86400)) < 5);
  assert.equal(r.messages.length, 2);
  const list = await call("cus", "GET", "/chats");
  assert.equal(list.chats[0].open, true);
});

test("ร้านทักหลังออเดอร์จบ ลูกค้าต้องเห็นตัวเลขยังไม่อ่าน", async () => {
  await say("own", "ลืมน้ำจิ้มไว้ที่ร้าน");
  assert.equal((await call("cus", "GET", "/chats/unread")).chats, 1);
});

test("ออเดอร์ที่จบโดยไม่เคยคุยกันไม่ขึ้นในรายการแชทของร้าน คุยเมื่อไรจึงขึ้น", async () => {
  assert.equal((await shopRow()).chat_hidden, true);
  await say("own", "ลืมน้ำจิ้มไว้ที่ร้าน");
  assert.equal((await shopRow()).chat_hidden, false);
  // ยังทำอยู่: ขึ้นเสมอ ร้านทักลูกค้าก่อนได้
  raw.exec("DELETE FROM order_messages; UPDATE orders SET status = 'preparing' WHERE id = 'o'");
  assert.equal((await shopRow()).chat_hidden, false);
});

test("จบเกิน 24 ชม. ปิดและไม่เห็นข้อความ", async () => {
  await say("cus", "สวัสดี");
  raw.prepare("UPDATE orders SET updated_at = ? WHERE id = 'o'").run(sec() - 86400 - 5);
  await say("cus", "ยังอยู่ไหม", 409);
  const r = await call("cus", "GET", "/orders/o/messages");
  assert.equal(r.open, false);
  assert.deepEqual(r.messages, []);
  assert.equal((await call("cus", "GET", "/chats")).chats.length, 0);
});

test("ลูกค้าลบแชท: หายฝั่งลูกค้า ร้านยังเห็น ทักใหม่แล้วกลับมาเฉพาะข้อความใหม่", async () => {
  await say("cus", "ข้อความเก่า");
  await call("cus", "DELETE", "/orders/o/chat");
  assert.deepEqual(await bodies("cus"), []);
  assert.equal((await call("cus", "GET", "/chats")).chats.length, 0);
  assert.deepEqual(await bodies("own"), ["ข้อความเก่า"]);
  // ร้านตอบทันทีในวินาทีเดียวกับที่ลบ: ต้องยังขึ้น
  await say("own", "ข้อความใหม่");
  assert.equal((await call("cus", "GET", "/chats/unread")).chats, 1);
  assert.deepEqual(
    (await call("cus", "GET", "/chats")).chats.map((c: any) => [c.last_body, c.unread]),
    [["ข้อความใหม่", 1]]
  );
  assert.deepEqual(await bodies("cus"), ["ข้อความใหม่"]);
});

test("ร้านลบแชท: หายจากรายการของร้าน ลูกค้ายังเห็น · หน้าร้านลบได้ คนส่งและคนอื่นลบไม่ได้", async () => {
  await say("cus", "ข้อความเก่า");
  await call("rider", "DELETE", "/orders/o/chat", undefined, 404);
  await call("oth", "DELETE", "/orders/o/chat", undefined, 404);
  await call("front", "DELETE", "/orders/o/chat");
  const row = await shopRow();
  assert.equal(row.chat_hidden, true);
  assert.equal(row.chat_last, null);
  assert.equal(row.chat_unread, 0);
  assert.deepEqual(await bodies("cus"), ["ข้อความเก่า"]);
  await say("cus", "ทักใหม่");
  const back = await shopRow();
  assert.equal(back.chat_hidden, false);
  assert.equal(back.chat_last.body, "ทักใหม่");
  assert.equal(back.chat_unread, 1);
});

test("มีเรื่องที่ต้องตอบค้างอยู่ ลบไม่ได้", async () => {
  raw.prepare("UPDATE orders SET status = 'preparing' WHERE id = 'o'").run();
  const t = sec();
  raw.prepare("INSERT INTO order_extras (id, order_id, items, amount, status, created_at, updated_at) VALUES ('e','o','[]',1000,'accepted',?,?)").run(t, t);
  const r = await call("cus", "DELETE", "/orders/o/chat", undefined, 409);
  assert.equal(r.code, "chat_pending");
});

test("ไม่บอกอีกฝั่งว่าลบแชท", async () => {
  await say("cus", "ลบนะ");
  await call("cus", "DELETE", "/orders/o/chat");
  assert.equal("chat_cleared_customer" in (await shopRow()), false);
  assert.equal("chat_cleared_customer" in (await call("cus", "GET", "/orders/o")).order, false);
});

test("แชทถามก่อนสั่ง: ลบฝั่งไหนหายฝั่งนั้น ทักใหม่แล้วกลับมา", async () => {
  await call("cus", "POST", "/shops/s/ask", { body: "เปิดกี่โมง" });
  await call("cus", "DELETE", "/shops/s/ask");
  assert.deepEqual((await call("cus", "GET", "/shops/s/ask")).messages, []);
  assert.equal((await call("cus", "GET", "/chats")).asks.length, 0);
  const asks = (await call("own", "GET", "/shop/orders")).asks;
  assert.equal(asks.length, 1);
  await call("own", "POST", `/shop/asks/${asks[0].id}/messages`, { body: "สิบโมง" });
  assert.deepEqual(
    (await call("cus", "GET", "/shops/s/ask")).messages.map((m: any) => m.body),
    ["สิบโมง"]
  );
  await call("own", "DELETE", `/shop/asks/${asks[0].id}`);
  assert.equal((await call("own", "GET", "/shop/orders")).asks.length, 0);
  assert.equal((await call("cus", "GET", "/chats")).asks.length, 1);
});
