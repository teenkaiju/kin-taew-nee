/** ร้านใส่หมายเหตุในออเดอร์จากแชท (#213): ใครใส่ได้ ถึงเมื่อไร ใครเห็นอะไร และราคาไม่เปลี่ยน */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { deleteAccount } from "../../worker/services/account-delete.ts";
import { addNote } from "../../worker/services/order-notes.ts";

const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: CUS, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  const t = Math.floor(Date.now() / 1000);
  for (const u of ["own", "cus", "oth", "front", "ride"]) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, 'customer', ?)").run(u, `${u}@x.co`, u, t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 80 * 86400);
  }
  raw.prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s','own','s','x','x','approved',?)").run(t);
  for (const [u, role] of [
    ["front", "front"],
    ["ride", "delivery"],
  ])
    raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES (?, 's', ?, ?, 1)").run(u, u, role);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, courier_id, method, status, subtotal, delivery_fee, total, phone, qr_payload, qr_expires_at, paid_at, slip_uploaded_at, created_at, updated_at)
       VALUES ('o', 'A1', 's', 'cus', 'ride', 'delivery', 'preparing', 15000, 0, 15000, '0899999999', 'x', ?1, ?1, ?1, ?1, ?1)`
    )
    .run(t);
  const item = raw.prepare("INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, note) VALUES (?, 'o', 'm', ?, 5000, ?, ?)");
  item.run("i1", "ข้าวผัด", 2, "ไม่เผ็ด");
  item.run("i2", "ชาเย็น", 1, null);
});

async function call(who: string, method: string, path: string, body?: unknown, want = 200) {
  const site = path.startsWith("/shop") || who !== "cus" ? SHOP : CUS;
  const res = await worker.fetch(
    new Request(`${site}/api${path}`, {
      method,
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: site, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as never,
    env as never,
    ctx
  );
  await Promise.all(jobs.splice(0));
  const text = await res.text();
  assert.equal(res.status, want, text);
  return JSON.parse(text);
}
const status = (s: string) => raw.prepare("UPDATE orders SET status = ?").run(s);
const count = () => (raw.prepare("SELECT COUNT(*) n FROM order_shop_notes").get() as { n: number }).n;

test("ใส่ในรายการหรือทั้งออเดอร์ ทั้งสองฝั่งเห็นตรงกัน ราคาและหมายเหตุของลูกค้าไม่เปลี่ยน", async () => {
  const before = await call("cus", "GET", "/orders/o");
  assert.deepEqual([before.shop_notes, before.items.map((i: any) => i.shop_notes)], [[], [[], []]]);
  const one = await call("front", "POST", "/orders/o/notes", { item_id: "i1", body: "  ไม่ใส่หอม\nขอไข่สุก " });
  const all = await call("own", "POST", "/orders/o/notes", { body: "แยกน้ำทุกอย่าง" });

  const o = await call("cus", "GET", "/orders/o");
  assert.deepEqual(o.items[0].shop_notes, [{ id: one.id, body: "ไม่ใส่หอม ขอไข่สุก" }]);
  assert.deepEqual([o.items[0].note, o.items[1].shop_notes, o.shop_notes], ["ไม่เผ็ด", [], [{ id: all.id, body: "แยกน้ำทุกอย่าง" }]]);
  assert.deepEqual([o.order.total, o.items[0].price], [before.order.total, before.items[0].price]);

  for (const who of ["own", "front"]) {
    const b = (await call(who, "GET", "/shop/orders")).orders[0];
    assert.deepEqual([b.shop_notes, b.items[0].shop_notes, b.items[0].note], [o.shop_notes, o.items[0].shop_notes, "ไม่เผ็ด"]);
  }
  const [cus, own] = [await call("cus", "GET", "/orders/o/messages"), await call("own", "GET", "/orders/o/messages")];
  const lines = (r: any) => r.events.filter((e: any) => e.key === "note").map((e: any) => [e.text, e.note_id]);
  assert.deepEqual(lines(cus), [
    ["ร้านใส่ในออเดอร์แล้ว: ไม่ใส่หอม ขอไข่สุก", one.id],
    ["ร้านใส่ในออเดอร์แล้ว: แยกน้ำทุกอย่าง", all.id],
  ]);
  assert.equal(lines(own)[0][0], "ใส่ในออเดอร์แล้ว: ไม่ใส่หอม ขอไข่สุก");
  assert.deepEqual([cus.order.items[0].shop_notes, cus.order.shop_notes], [o.items[0].shop_notes, o.shop_notes]);
  assert.ok(!JSON.stringify(raw.prepare("SELECT body FROM order_shop_notes").all()).includes("หอม"), "ต้องเข้ารหัสก่อนเก็บ");
});

test("แก้และลบได้ก่อนอาหารเสร็จ · บรรทัดในแชทเปลี่ยนตาม", async () => {
  const { id } = await call("own", "POST", "/orders/o/notes", { item_id: "i2", body: "หวานน้อย" });
  await call("front", "PATCH", `/orders/o/notes/${id}`, { body: "ไม่หวาน" });
  const list = await call("own", "GET", "/orders/o/notes");
  assert.deepEqual([list.open, list.items.length, list.notes], [true, 2, [{ id, item_id: "i2", body: "ไม่หวาน" }]]);
  const { events } = await call("cus", "GET", "/orders/o/messages");
  assert.equal(events.find((e: any) => e.key === "note").note, "ไม่หวาน");
  await call("own", "DELETE", `/orders/o/notes/${id}`);
  assert.equal(count(), 0);
  await call("own", "DELETE", `/orders/o/notes/${id}`, undefined, 404);
  await call("own", "PATCH", `/orders/o/notes/${id}`, { body: "x" }, 404);
});

test("อาหารเสร็จแล้ว: ใส่ แก้ และลบไม่ได้ · ของที่ใส่ไว้ยังเห็น", async () => {
  const { id } = await call("own", "POST", "/orders/o/notes", { body: "แยกน้ำ" });
  for (const s of ["ready", "delivering", "delivered", "served", "completed", "cancelled", "rejected"]) {
    status(s);
    assert.equal((await call("own", "POST", "/orders/o/notes", { body: "ช้าไป" }, 409)).code, "food_ready");
    await call("own", "PATCH", `/orders/o/notes/${id}`, { body: "ช้าไป" }, 409);
    await call("own", "DELETE", `/orders/o/notes/${id}`, undefined, 409);
  }
  assert.equal((await call("own", "GET", "/orders/o/notes")).open, false);
  assert.equal((await call("cus", "GET", "/orders/o")).shop_notes[0].body, "แยกน้ำ");
  // ครัวกดเสร็จหลังจากอ่านสถานะไปแล้ว: คำสั่งที่เขียนเทียบสถานะเอง
  assert.equal(await addNote(env as never, "o", { item: null, body: "ชนกัน", by: "own", at: 1 }), null);
  for (const s of ["pending_payment", "awaiting_slip", "slip_review"]) {
    status(s);
    raw.prepare("UPDATE orders SET qr_expires_at = ?").run(Math.floor(Date.now() / 1000) + 600);
    await call("own", "POST", "/orders/o/notes", { body: s });
  }
});

test("ลูกค้า คนส่ง และคนนอกใส่ไม่ได้ · ข้อความว่าง ยาวเกิน รายการของออเดอร์อื่น และเกิน 20 อัน", async () => {
  for (const who of ["cus", "ride", "oth"]) {
    await call(who, "POST", "/orders/o/notes", { body: "x" }, 404);
    await call(who, "GET", "/orders/o/notes", undefined, 404);
  }
  const { id } = await call("own", "POST", "/orders/o/notes", { body: "a" });
  await call("cus", "PATCH", `/orders/o/notes/${id}`, { body: "x" }, 404);
  await call("ride", "DELETE", `/orders/o/notes/${id}`, undefined, 404);
  for (const body of ["", "  ", 5, "ก".repeat(141)]) await call("own", "POST", "/orders/o/notes", { body }, 400);
  await call("own", "PATCH", `/orders/o/notes/${id}`, { body: "" }, 400);
  await call("own", "POST", "/orders/o/notes", { item_id: "other", body: "x" }, 404);
  for (let i = 1; i < 20; i++) assert.ok(await addNote(env as never, "o", { item: null, body: `${i}`, by: "own", at: i }));
  assert.match((await call("own", "POST", "/orders/o/notes", { body: "ที่ 21" }, 409)).error, /ไม่เกิน 20/);
  assert.equal(count(), 20);
});

test("ลูกค้าลบบัญชี: หมายเหตุที่มาจากแชทของคนนี้หายไป", async () => {
  await call("own", "POST", "/orders/o/notes", { body: "ของคุณต้น" });
  status("completed");
  await deleteAccount(env as never, "cus", Math.floor(Date.now() / 1000));
  assert.equal(count(), 0);
});
