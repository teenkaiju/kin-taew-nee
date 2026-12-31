/** ใบเสร็จของลูกค้า (Issue #217): ยอดตรงกับเงินที่จ่ายจริงทุกกรณี · ยอดรวมเดือนนับแบบเดียวกัน */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1, type makeSplitD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { archiveBatch } from "../../worker/services/archive.ts";
import { receiptOf } from "../../worker/services/receipt.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const site: Record<string, string> = { own: SHOP, cus: CUS };
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
/** ฐานที่คลังออเดอร์อยู่ (แยกฐาน = ฐานคลัง) */
let vault: Pick<typeof raw, "exec">;
const sec = () => Math.floor(Date.now() / 1000);
const one = (sql: string) => raw.prepare(sql).get() as any;
const H = 3600;

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  vault = (db as Partial<ReturnType<typeof makeSplitD1>>).sides?.archive ?? raw;
  env = { DB: db.d1, APP_URL: CUS, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  const t = sec();
  for (const u of Object.keys(site)) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, 'customer', ?)").run(u, `${u}@x.co`, u, t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 80 * 86400);
  }
  raw.prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s','own','s','x','x','approved',?)").run(t);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, qr_payload, qr_expires_at, created_at, updated_at, paid_at)
       VALUES ('o', 'A1', 's', 'cus', 'pickup', 'preparing', 10500, 0, 10500, 'x', ?, ?, ?, ?)`
    )
    .run(t, t - 2 * H, t - H, t - H);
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
const extra = (id: string, amount: number, status: string, slipAt: number | null = null) =>
  raw
    .prepare(
      "INSERT INTO order_extras (id, order_id, items, note, amount, status, slip_uploaded_at, created_at, updated_at) VALUES (?, 'o', ?, '', ?, ?, ?, 1, 1)"
    )
    .run(id, JSON.stringify([{ item_id: "m", name: `เพิ่ม ${id}`, qty: 1, price: amount }]), amount, status, slipAt);

const receipt = async () => (await call("cus", "GET", "/orders/o")).receipt;
const history = (month = "") => call("cus", "GET", `/orders/history${month}`);
/** เดือนของเวลาที่จ่าย (รันเทสต์ต้นเดือนก็ยังตรง) */
const monthOf = (t: number) => `?month=${new Date((t + 7 * H) * 1000).toISOString().slice(0, 7)}`;
const cur = async () => {
  const o = one("SELECT COALESCE(slip_uploaded_at, paid_at) AS t FROM orders");
  return history(monthOf(o.t));
};

test("เพิ่มเมนู ค่าส่ง และส่วนลดพร้อมกัน: ยอดเท่ากับที่จ่ายจริง และเท่ากับผลบวกทุกบรรทัด", async () => {
  raw.exec(
    "UPDATE orders SET status = 'completed', subtotal = 10500, delivery_fee = 1000, discount = 2000, discount_code = 'KINDEE', total = 9500, method = 'delivery'"
  );
  extra("a", 3500, "paid");
  extra("b", 900, "paid_review", sec() - 60);
  extra("c", 700, "accepted");
  extra("d", 800, "cancelled");
  const r = await receipt();
  assert.deepEqual([r.state, r.paid, r.order_paid, r.extras_paid], ["paid", 13000, 9500, 3500]);
  assert.deepEqual(r.extras, [{ name: "เพิ่ม a", qty: 1, price: 3500 }]);
  assert.equal(10500 + 1000 - 2000 + 3500, r.paid);
  const h = await cur();
  assert.deepEqual([h.orders[0].paid_total, h.orders[0].receipt_state, h.paid, h.refunded, h.spent], [13000, "paid", 13000, 0, 13000]);
  assert.equal(h.orders[0].total, 9500, "ช่องเดิมที่แอปรุ่นเก่าใช้ต้องไม่เปลี่ยน");
});

test("ร้านยังไม่ยืนยันเงิน: ยังไม่มีใบเสร็จ และไม่นับในยอดเดือน", async () => {
  raw.prepare("UPDATE orders SET status = 'slip_review', paid_at = NULL, slip_uploaded_at = ?").run(sec() - 60);
  assert.equal(await receipt(), null);
  const h = await cur();
  assert.deepEqual([h.orders.length, h.orders[0].paid_total, h.orders[0].receipt_state, h.spent], [1, null, null, 0]);
});

test("ลูกค้ายกเลิกก่อนร้านเช็กเงิน: มีใบเสร็จเมื่อร้านโอนคืนแล้ว", async () => {
  raw.prepare("UPDATE orders SET status = 'slip_review', paid_at = NULL, slip_uploaded_at = ?").run(sec() - 60);
  await call("cus", "POST", "/orders/o/cancel", { reason: "เปลี่ยนใจแล้ว" });
  assert.equal(await receipt(), null);
  raw.exec("UPDATE refunds SET status = 'sent'");
  const r = await receipt();
  assert.deepEqual([r.state, r.paid, r.cancelled_by, r.reason], ["refunding", 10500, "customer", "เปลี่ยนใจแล้ว"]);
});

test("ร้านยกเลิกตอนรอตรวจสลิป: รอเงินคืน มีเหตุผล แล้วเปลี่ยนเป็นคืนเงินแล้ว และหักออกจากยอดเดือน", async () => {
  raw.prepare("UPDATE orders SET status = 'slip_review', paid_at = NULL, slip_uploaded_at = ?").run(sec() - 60);
  extra("a", 3500, "paid");
  await call("own", "POST", "/shop/orders/o/reject", { reason: "วัตถุดิบหมด" });
  let r = await receipt();
  assert.deepEqual([r.state, r.paid, r.refund_amount, r.refunded_at, r.cancelled_by, r.reason], ["refunding", 14000, 14000, null, "shop", "วัตถุดิบหมด"]);
  assert.equal((await cur()).spent, 14000);
  raw.exec("UPDATE refunds SET status = 'done', updated_at = 1800000000");
  r = await receipt();
  assert.deepEqual([r.state, r.paid, r.refunded_at], ["refunded", 14000, 1800000000]);
  const h = await cur();
  assert.deepEqual([h.paid, h.refunded, h.spent, h.orders[0].receipt_state], [14000, 14000, 0, "refunded"]);
});

test("คืนเงินบางส่วน: เรื่องเก่าที่คืนแค่ยอดออเดอร์ ส่วนเพิ่มยังนับเป็นเงินที่จ่าย", async () => {
  extra("a", 3500, "paid");
  await call("own", "POST", "/shop/orders/o/reject", { reason: "ของหมด" });
  raw.exec("UPDATE refunds SET status = 'done', amount = 10500");
  const r = await receipt();
  assert.deepEqual([r.state, r.paid, r.order_paid, r.refund_amount], ["refunded", 14000, 10500, 10500]);
  assert.equal((await cur()).spent, 3500);
});

test("ร้านไม่พบเงินเข้า: ไม่มีใบเสร็จ · มีส่วนเพิ่มที่เข้าแล้ว = เฉพาะส่วนเพิ่ม", async () => {
  raw.exec(`UPDATE orders SET slip_check = '{"auto_passed":true}'`);
  await call("own", "POST", "/shop/orders/o/reject", { not_paid: true });
  assert.equal(await receipt(), null);
  assert.equal((await cur()).spent, 0);

  raw.exec("DELETE FROM disputes; UPDATE orders SET status = 'preparing', reject_reason = NULL");
  extra("a", 3500, "paid");
  extra("b", 1000, "paid_review", sec() - 60);
  await call("own", "POST", "/shop/orders/o/reject", { not_paid: true });
  const r = await receipt();
  assert.deepEqual([r.paid, r.order_paid, r.refund_amount, r.extras.length], [3500, 0, 3500, 1]);
});

test("โอนมาไม่ครบแล้วร้านยกเลิก: ใบเสร็จบอกเท่าที่เข้าจริง", async () => {
  raw.prepare("UPDATE orders SET slip_check = ?").run(JSON.stringify({ bank: { state: "bad", amount: 5000, payee: "match" } }));
  extra("a", 3500, "paid");
  await call("own", "POST", "/shop/orders/o/reject", { reason: "ของหมด" });
  const r = await receipt();
  assert.deepEqual([r.paid, r.order_paid, r.refund_amount], [8500, 5000, 8500]);
});

test("แนบสลิปส่วนเพิ่มหลังร้านยกเลิก: นับเมื่อร้านยืนยันว่าเงินเข้า", async () => {
  extra("a", 3500, "accepted");
  await call("own", "POST", "/shop/orders/o/reject", { reason: "ของหมด" });
  raw.prepare("UPDATE order_extras SET status = 'paid_review', slip_uploaded_at = ?").run(sec() + 5);
  assert.equal((await receipt()).paid, 10500);
  await call("own", "POST", "/orders/o/extras/a/confirm", { ok: true });
  const r = await receipt();
  assert.deepEqual([r.paid, r.order_paid, r.refund_amount], [14000, 10500, 14000]);
});

test("ออเดอร์ 0 บาท: มีใบเสร็จ ไม่ต้องจ่าย · ยกเลิกแล้วไม่มี", () => {
  const o = { id: "f", status: "completed", total: 0, paid_at: 50, slip_uploaded_at: null, created_at: 40, reject_reason: null } as const;
  assert.deepEqual([receiptOf(o, [], null)?.state, receiptOf(o, [], null)?.paid], ["free", 0]);
  assert.equal(receiptOf({ ...o, status: "rejected" }, [], null), null);
});

test("ออเดอร์เก่าในคลัง: ใบเสร็จและยอดเดือนเหมือนเดิม · คลังล่ม = บอกว่ายังเปิดไม่ได้", async () => {
  const old = sec() - 120 * 86400;
  raw.prepare("UPDATE orders SET status = 'completed', created_at = ?, updated_at = ?, paid_at = ?, slip_uploaded_at = ?").run(old, old, old, old);
  raw.exec("INSERT INTO menu_items (id, shop_id, name, price) VALUES ('m', 's', 'ข้าว', 10500)");
  raw.exec("INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty) VALUES ('i', 'o', 'm', 'ข้าว', 10500, 1)");
  extra("a", 3500, "paid");
  const before = await receipt();
  assert.equal(before.paid, 14000);
  assert.equal((await archiveBatch(env as never, sec())).moved, 1);
  assert.deepEqual(await receipt(), before);
  const h = await cur();
  assert.deepEqual([h.spent, h.orders[0].paid_total, h.partial], [14000, 14000, undefined]);
  assert.ok(h.months.includes(monthOf(old).slice(7)));

  vault.exec("DROP TABLE order_archive");
  const down = await call("cus", "GET", "/orders/o");
  assert.deepEqual([down.receipt, down.receipt_down], [null, true]);
  assert.equal((await cur()).partial, true);
});

test("การ์ดออเดอร์ในแชท: จบแล้วลูกค้ามีลิงก์ใบเสร็จ ร้านไม่มี", async () => {
  const flag = async (who: string) => (await call(who, "GET", "/orders/o/messages")).order.receipt;
  assert.equal(await flag("cus"), false);
  raw.exec("UPDATE orders SET status = 'completed'");
  assert.deepEqual([await flag("cus"), await flag("own")], [true, false]);
});
