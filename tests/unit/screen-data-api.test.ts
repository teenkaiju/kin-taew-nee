/** ข้อมูลของหน้าจอใหม่ ผ่าน API จริง: สิทธิ์แต่ละบทบาท ป้ายรีวิว แชททีมงาน แจ้งเตือนสลิปผ่าน/ร้านโอนคืน */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { fakeSlipReader } from "./helpers/slip-reader.ts";
import worker from "../../worker/index.ts";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { bkkDate } from "../../shared/slip.ts";

/** เวลาไทยตอนนี้ (สลิปจำลองต้องมีเวลาโอนใน 10 นาที) */
const bkkNow = () => new Date(Date.now() + 7 * 3600_000).toISOString();

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let ip = "";
const pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p.catch(() => {})), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  ip = `10.9.0.${++ipN}`;
  const files = new Map<string, ArrayBuffer>();
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    ADMIN_EMAILS: "boss@example.com",
    DEV_LOGIN: "true",
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    ASSETS: { fetch: async () => new Response("asset") },
    SLIPS: { put: async (k: string, v: ArrayBuffer) => void files.set(k, v), get: async () => null },
    SLIP_QR: fakeSlipReader(() => inImage),
    AI: { run: async () => ({ response: JSON.stringify({ amount: 50, date: bkkNow().slice(0, 10), time: bkkNow().slice(11, 16) }) }) },
  };
});

async function call(method: string, path: string, bearer: string, body?: unknown) {
  const form = body instanceof FormData;
  const headers: Record<string, string> = { Authorization: `Bearer ${bearer}`, "CF-Connecting-IP": ip, "X-Client": "app" };
  if (!form) headers["Content-Type"] = "application/json";
  const res = await worker.fetch(
    new Request(ORIGIN + "/api" + path, { method, headers, body: form ? body : body === undefined ? undefined : JSON.stringify(body) }) as never,
    env as never,
    ctx
  );
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  while (pending.length) await Promise.all(pending.splice(0));
  return { status: res.status, json };
}

async function login(email: string) {
  const res = await worker.fetch(
    new Request(ORIGIN + "/api/auth/dev", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client": "app", "CF-Connecting-IP": ip },
      body: JSON.stringify({ email, name: "สมชาย ใจดี", device_name: "test", platform: "ios" }),
    }) as never,
    env as never,
    ctx
  );
  const token = ((await res.json()) as { access_token: string }).access_token;
  return { token, id: (raw.prepare("SELECT id FROM users WHERE email = ?").get(email) as { id: string }).id };
}

async function people() {
  const [owner, front, rider, cust] = [await login("owner@x.co"), await login("front@x.co"), await login("rider@x.co"), await login("cust@x.co")];
  const t = Math.floor(Date.now() / 1000);
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', ?, 'ป้าแดง', '0800000000', 'x', 'approved', ?)"
    )
    .run(owner.id, t);
  for (const [u, role] of [
    [front, "front"],
    [rider, "delivery"],
  ] as const)
    raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES (?, 's1', ?, ?, ?)").run(`st-${role}`, u.id, role, t);
  return { owner, front, rider, cust, t };
}

function order(id: string, customer: string, status: string, t: number) {
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES (?, ?, 's1', ?, 'pickup', ?, 5000, 5000, 'x', ?, ?, ?)`
    )
    .run(id, id.toUpperCase(), customer, status, t + 900, t, t);
  raw.prepare("INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty) VALUES (?, ?, 'm1', 'ข้าวมันไก่', 5000, 1)").run(`${id}-i`, id);
}
const notes = (userId: string) =>
  (raw.prepare("SELECT kind, title, url FROM notifications WHERE user_id = ? ORDER BY created_at, rowid").all(userId) as Record<string, string>[]).map((r) => ({
    ...r,
  }));

test("ราคาแยกเมนู รายงานวันนี้ และออเดอร์ทั้งวัน: เจ้าของเห็นครบ · หน้าร้านไม่เห็นราคาและรายงาน · พนักงานส่งไม่เห็นเลย", async () => {
  const p = await people();
  order("a1", p.cust.id, "slip_review", p.t);
  order("a2", p.cust.id, "completed", p.t);

  const own = await call("GET", "/shop/orders", p.owner.token);
  assert.equal(own.status, 200, JSON.stringify(own.json));
  assert.equal(own.json.orders.find((o: any) => o.id === "a1").items[0].price, 5000);
  const doneOwn = await call("GET", "/shop/orders/done", p.owner.token);
  assert.deepEqual(
    doneOwn.json.orders.map((o: any) => [o.id, o.items[0].price]),
    [["a2", 5000]]
  );
  const rep = await call("GET", "/shop/report", p.owner.token);
  assert.equal(rep.json.hours_today.length, 1);
  assert.equal(rep.json.hours_today[0].revenue, 5000);
  assert.equal(rep.json.top_today[0].name, "ข้าวมันไก่");
  assert.equal(rep.json.rejected_today, 0);
  assert.equal(rep.json.rejected_this_month, 0, "ช่องเดิมยังอยู่ แอปรุ่นเก่าใช้ต่อได้");

  for (const path of ["/shop/orders", "/shop/orders/done"]) {
    const f = await call("GET", path, p.front.token);
    assert.equal(f.status, 200);
    for (const o of f.json.orders) assert.equal("price" in o.items[0], false, path);
  }
  assert.equal((await call("GET", "/shop/report", p.front.token)).status, 403);
  for (const path of ["/shop/orders", "/shop/orders/done", "/shop/report"]) assert.equal((await call("GET", path, p.rider.token)).status, 403, path);
  assert.equal((await call("GET", "/shop/orders/done", p.cust.token)).status, 404, "คนที่ไม่มีร้าน");
});

test("ป้ายรีวิว: ส่ง แก้ และแสดงในทุกหน้า · แอปรุ่นเก่าแก้รีวิวโดยไม่ส่งป้าย ป้ายเดิมไม่หาย", async () => {
  const p = await people();
  order("b1", p.cust.id, "completed", p.t);
  assert.equal((await call("POST", "/orders/b1/review", p.cust.token, { rating: 5, body: "", tags: ["kind", "tasty", "zzz"] })).status, 200);
  assert.deepEqual((await call("GET", "/orders/b1/review", p.cust.token)).json.review.tags, ["tasty", "kind"]);
  assert.deepEqual((await call("GET", "/account/reviews", p.cust.token)).json.written[0].tags, ["tasty", "kind"]);
  assert.deepEqual((await call("GET", "/shop/reviews", p.owner.token)).json.reviews[0].tags, ["tasty", "kind"]);
  assert.deepEqual((await call("GET", "/shops/s1/reviews", p.cust.token)).json.reviews[0].tags, ["tasty", "kind"]);

  await call("PATCH", "/orders/b1/review", p.cust.token, { rating: 4, body: "โอเค" });
  assert.deepEqual((await call("GET", "/orders/b1/review", p.cust.token)).json.review.tags, ["tasty", "kind"]);
  await call("PATCH", "/orders/b1/review", p.cust.token, { rating: 4, body: "โอเค", tags: [] });
  assert.deepEqual((await call("GET", "/orders/b1/review", p.cust.token)).json.review.tags, []);
});

test("รีวิวจากแอปรุ่นเก่า (ไม่มี tags) ยังส่งได้", async () => {
  const p = await people();
  order("b2", p.cust.id, "completed", p.t);
  assert.equal((await call("POST", "/orders/b2/review", p.cust.token, { rating: 5, body: "ดี" })).status, 200);
  assert.deepEqual((await call("GET", "/orders/b2/review", p.cust.token)).json.review.tags, []);
});

test("แชททีมงาน: ลูกค้าทัก → แอดมินได้แจ้งเตือนครั้งเดียว อ่านและตอบ → ลูกค้าได้ตัวเลขและแจ้งเตือน · คนอื่นเปิดไม่ได้", async () => {
  const p = await people();
  const boss = await login("boss@example.com");
  assert.equal((await call("POST", "/team-chat/messages", p.cust.token, { body: "   " })).status, 400);
  assert.equal((await call("POST", "/team-chat/messages", p.cust.token, { body: "สลิปไม่ผ่าน" })).status, 200);
  await call("POST", "/team-chat/messages", p.cust.token, { body: "ช่วยดูหน่อย" });
  assert.equal(notes(boss.id).filter((n) => n.kind === "admin_support").length, 1);
  assert.equal((await call("GET", "/admin/stats", boss.token)).json.stats.support_unread, 1);

  for (const who of [p.cust, p.owner]) assert.equal((await call("GET", "/admin/team-chats", who.token)).status, 403);
  assert.equal((await call("GET", `/admin/team-chats/${p.cust.id}`, p.owner.token)).status, 403);
  const list = await call("GET", "/admin/team-chats", boss.token);
  assert.deepEqual([list.json.threads[0].unread, list.json.threads[0].last_body], [2, "ช่วยดูหน่อย"]);
  const room = await call("GET", `/admin/team-chats/${p.cust.id}`, boss.token);
  assert.equal(room.json.messages.length, 2);
  assert.equal((await call("GET", "/admin/stats", boss.token)).json.stats.support_unread, 0);

  assert.equal((await call("POST", `/admin/team-chats/${p.cust.id}/messages`, boss.token, { body: "ดูให้แล้วค่ะ" })).status, 200);
  assert.deepEqual(notes(p.cust.id), [{ kind: "team_chat", title: "ข้อความจากทีมกินแถวนี้", url: "/chat/team" }]);
  assert.equal((await call("GET", "/chats/unread", p.cust.token)).json.team, 1);
  const { team } = (await call("GET", "/chats", p.cust.token)).json;
  assert.deepEqual([team.unread, team.last.body, team.last.mine], [1, "ดูให้แล้วค่ะ", false]);
  assert.deepEqual((await call("GET", "/chats", p.owner.token)).json.team, { unread: 0, last: null });
  const mine = await call("GET", "/team-chat", p.cust.token);
  assert.deepEqual(
    mine.json.messages.map((m: any) => m.mine),
    [true, true, false]
  );
  assert.equal((await call("GET", "/chats/unread", p.cust.token)).json.team, 0);
  assert.deepEqual((await call("GET", "/team-chat", p.owner.token)).json.messages, []);
  const audit = raw.prepare("SELECT kind, target_type, target_id FROM admin_audit WHERE method = 'POST'").all();
  assert.deepEqual({ ...audit[0] }, { kind: "support", target_type: "user", target_id: p.cust.id });
});

let inImage: string | null = null;
function slipForm(ref: string) {
  const body = tlv("00", tlv("00", "000001") + tlv("01", "014") + tlv("02", ref)) + tlv("51", "TH") + "9104";
  const f = new FormData();
  f.append("file", new File([new Uint8Array([137, 80, 78, 71, ...new TextEncoder().encode(ref)])], "slip.png", { type: "image/png" }));
  inImage = body + crc16(body);
  f.append("qr", inImage);
  return f;
}

test("แจ้งเตือนสลิปผ่าน: ลงกล่องลูกค้าครั้งเดียว แม้แนบซ้ำ · สลิปที่ไม่ผ่านอัตโนมัติไม่แจ้ง", async () => {
  const p = await people();
  const day = bkkDate(p.t).replace(/-/g, "");
  order("c1", p.cust.id, "pending_payment", p.t);
  const r = await call("POST", "/orders/c1/slip", p.cust.token, slipForm(`${day}AAxxxxxxxxxxxxxxx`));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(notes(p.cust.id), [{ kind: "slip_passed", title: "สลิปผ่านแล้ว 50฿", url: "/o/c1" }]);
  await call("POST", "/orders/c1/slip", p.cust.token, slipForm(`${day}BBxxxxxxxxxxxxxxx`));
  assert.equal(notes(p.cust.id).length, 1);

  env.AI = { run: async () => ({ response: JSON.stringify({ amount: 20 }) }) };
  order("c2", p.cust.id, "pending_payment", p.t);
  assert.equal((await call("POST", "/orders/c2/slip", p.cust.token, slipForm(`${day}CCxxxxxxxxxxxxxxx`))).status, 200);
  assert.equal(notes(p.cust.id).length, 1);
});

test("แจ้งเตือนร้านโอนคืน: ร้านแนบสลิปคืนเงิน → ลูกค้าได้แจ้งเตือน · แนบซ้ำไม่ได้", async () => {
  const p = await people();
  order("d1", p.cust.id, "rejected", p.t);
  raw
    .prepare(
      "INSERT INTO refunds (id, order_id, amount, reason, status, created_at, updated_at) VALUES ('r1', 'd1', 5000, 'ของหมด', 'awaiting_transfer', ?, ?)"
    )
    .run(p.t, p.t);
  const file = () => {
    const f = new FormData();
    f.append("file", new File([new Uint8Array([137, 80, 78, 71, 1])], "s.png", { type: "image/png" }));
    return f;
  };
  assert.equal((await call("POST", "/shop/refunds/r1/slip", p.front.token, file())).status, 403);
  assert.equal((await call("POST", "/shop/refunds/r1/slip", p.owner.token, file())).status, 200);
  assert.deepEqual(notes(p.cust.id), [{ kind: "refund_sent", title: "ร้านโอนคืนแล้ว 50฿", url: "/o/d1" }]);
  assert.equal((await call("POST", "/shop/refunds/r1/slip", p.owner.token, file())).status, 409);
  assert.equal(notes(p.cust.id).length, 1);
});

test("เมนูแชทของร้าน: ลูกค้าเขียนมาก่อนจ่ายก็ขึ้น · ไม่ปนหน้าออเดอร์ · ตัวเลขบนเมนู = รายการ · ร้านเปิดอ่านและตอบได้", async () => {
  const p = await people();
  for (const [id, status, at] of [
    ["paid", "slip_review", p.t],
    ["quiet", "pending_payment", p.t],
    ["unpaid", "pending_payment", p.t - 60],
    ["expired", "awaiting_slip", p.t - 60],
    ["gone", "awaiting_slip", p.t - 4 * 86400],
    ["cancel", "cancelled", p.t - 23 * 3600],
    ["oldcancel", "cancelled", p.t - 25 * 3600],
    ["done", "completed", p.t - 7 * 3600],
    ["olddone", "completed", p.t - 25 * 3600],
    ["problem", "completed", p.t - 3 * 86400],
  ] as const)
    order(id, p.cust.id, status, at);
  raw.exec("UPDATE orders SET phone = '0811111111', delivery_note = 'หอ 5'");
  for (const id of ["paid", "unpaid", "expired", "gone", "cancel", "oldcancel", "done", "olddone", "problem"])
    raw
      .prepare("INSERT INTO order_messages (id, order_id, sender, body, created_at) VALUES (?, ?, 'customer', 'มีน่องไก่ไหม', ?)")
      .run(`m-${id}`, id, (raw.prepare("SELECT updated_at AS at FROM orders WHERE id = ?").get(id) as { at: number }).at);
  raw
    .prepare(
      "INSERT INTO order_problems (id, order_id, shop_id, customer_id, category, body, status, created_at) VALUES ('pr1', 'problem', 's1', ?, 'other', 'x', 'open', ?)"
    )
    .run(p.cust.id, p.t);

  const look = async (token = p.owner.token) => {
    const r = (await call("GET", "/shop/orders", token)).json;
    const b = (await call("GET", "/shop/badges", token)).json;
    const sum = [...r.orders, ...r.chats].reduce((n: number, o: any) => n + o.chat_unread, 0);
    assert.equal(b.chat_unread, sum, "ตัวเลขบนเมนูต้องเท่ากับที่เห็นในรายการ");
    return { r, sum, chats: r.chats.map((o: any) => o.id).sort() };
  };
  const first = await look();
  assert.deepEqual(
    first.r.orders.map((o: any) => o.id),
    ["paid"]
  );
  assert.deepEqual(first.chats, ["cancel", "done", "expired", "problem", "unpaid"]);
  assert.equal(first.sum, 6);
  const u = first.r.chats.find((o: any) => o.id === "unpaid");
  assert.deepEqual([u.phone, u.delivery_note, u.chat_last.body, u.items.length], [null, null, "มีน่องไก่ไหม", 1]);
  // พนักงานหน้าร้านเห็นแชทด้วย แต่ไม่เห็นราคา · พนักงานส่งไม่เห็น
  const front = await look(p.front.token);
  assert.deepEqual(front.chats, first.chats);
  assert.equal("price" in front.r.chats[0].items[0], false);
  assert.equal((await call("GET", "/shop/orders", p.rider.token)).status, 403);

  // ลูกค้าเขียนมาใหม่ในแชทที่เงียบไปนาน → ขึ้นใหม่ · ร้านเปิดอ่านแล้วตัวเลขลด และตอบได้
  assert.equal((await call("POST", "/orders/gone/messages", p.cust.token, { body: "ยังอยู่ไหมครับ" })).status, 200);
  assert.ok((await look()).chats.includes("gone"));
  const room = await call("GET", "/orders/unpaid/messages", p.owner.token);
  assert.deepEqual([room.json.open, room.json.order.status], [true, "pending_payment"]);
  const before = first.r.chats.length;
  assert.equal((await call("POST", "/orders/unpaid/messages", p.owner.token, { body: "มีครับ" })).status, 200);
  const after = await look();
  assert.equal(after.r.chats.find((o: any) => o.id === "unpaid").chat_last.mine, true);
  assert.equal(after.r.chats.find((o: any) => o.id === "unpaid").chat_unread, 0);
  assert.equal(after.chats.length, before + 1);
  // จ่ายแล้ว → ย้ายจากเมนูแชทอย่างเดียว ไปหน้าออเดอร์
  raw.exec("UPDATE orders SET status = 'slip_review' WHERE id = 'unpaid'");
  const paid = await look();
  assert.ok(paid.r.orders.some((o: any) => o.id === "unpaid") && !paid.chats.includes("unpaid"));
});
