/** การ์ดออเดอร์ที่ขึ้นเองในห้องแชท: ขึ้นเมื่อจ่ายแล้ว ตามสถานะ ไม่ใช่ข้อความ (ไม่นับว่ายังไม่อ่าน) · คนส่งไม่เห็นเรื่องเงินคืน */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { compoundTerms, makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const site: Record<string, string> = { own: SHOP, cus: CUS, rider: SHOP };
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
const t = Math.floor(Date.now() / 1000);

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: CUS, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  for (const u of Object.keys(site)) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, 'customer', ?)").run(u, `${u}@x.co`, u, t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 80 * 86400);
  }
  raw.prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s','own','s','x','x','approved',?)").run(t);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES ('o', 'A1', 's', 'cus', 'delivery', 'awaiting_slip', 10500, 0, 10500, 'x', ?, ?, ?)`
    )
    .run(t, t - 600, t - 600);
  raw.prepare("INSERT INTO menu_items (id, shop_id, name, price) VALUES ('m', 's', 'ข้าวมันไก่', 5000)").run();
  raw.prepare("INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, note) VALUES ('i', 'o', 'm', 'ข้าวมันไก่', 5000, 2, 'ไม่เอาหนัง')").run();
});

async function call(who: string, path: string) {
  const res = await worker.fetch(
    new Request(`${site[who]}/api${path}`, { headers: { Cookie: `ktn_sid=t-${who}`, Origin: site[who] } }) as never,
    env as never,
    ctx
  );
  await Promise.all(jobs.splice(0));
  const text = await res.text();
  assert.equal(res.status, 200, `${path}: ${text}`);
  return JSON.parse(text) as Record<string, any>;
}
const room = (who: string) => call(who, "/orders/o/messages");

test("ยังไม่จ่าย = ไม่มีการ์ด · จ่ายแล้วขึ้นพร้อมรายการทั้งสองฝั่ง และไม่นับเป็นข้อความที่ยังไม่อ่าน", async () => {
  assert.equal((await room("cus")).order.placed_at, null);
  raw.prepare("UPDATE orders SET status = 'slip_review', slip_uploaded_at = ?").run(t - 500);
  for (const who of ["cus", "own"]) {
    const r = await room(who);
    assert.equal(r.order.placed_at, t - 500);
    assert.deepEqual(r.order.items, [{ id: "i", name: "ข้าวมันไก่", qty: 2, note: "ไม่เอาหนัง", shop_notes: [] }]);
    assert.equal(r.messages.length, 0);
  }
  assert.equal((await call("own", "/shop/badges")).chat_unread, 0);
});

test("บอกว่าแต่ละบรรทัดคือเรื่องอะไร รวมคนส่งมาถึงแล้ว", async () => {
  raw.prepare("UPDATE orders SET status = 'delivering', paid_at = ?, ready_at = ?, arrived_at = ?").run(t - 400, t - 200, t - 100);
  const r = await room("cus");
  assert.deepEqual(
    r.events.map((e: any) => e.key),
    ["accepted", "out", "arrived"]
  );
  assert.equal(r.order.arrived, true);
});

test("ร้านยกเลิก: มีเหตุผลและยอดคืน · คนส่งไม่เห็นยอดคืน", async () => {
  raw.prepare("UPDATE orders SET status = 'rejected', paid_at = ?, reject_reason = 'ของหมด', courier_id = 'rider', updated_at = ?").run(t - 400, t - 60);
  raw
    .prepare("INSERT INTO refunds (id, order_id, amount, reason, status, created_at, updated_at) VALUES ('r', 'o', 10500, 'ของหมด', 'awaiting_info', ?, ?)")
    .run(t, t);
  const o = (await room("cus")).order;
  assert.equal(o.reason, "ของหมด");
  assert.deepEqual(o.refund, { amount: 10500, status: "awaiting_info" });
  assert.equal((await room("own")).order.refund.amount, 10500);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st', 's', 'rider', 'delivery', 1)").run();
  assert.equal((await room("rider")).order.refund, null);
});

test("ตัวตรวจ UNION: นับแยกตามชั้นวงเล็บ ไม่นับในข้อความ", () => {
  assert.equal(compoundTerms("SELECT 1 UNION SELECT 2 UNION ALL SELECT 'UNION'"), 3);
  assert.equal(compoundTerms("SELECT 1 UNION SELECT * FROM (SELECT 2 UNION SELECT 3)"), 2);
});
