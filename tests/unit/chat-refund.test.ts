/** ส่วนที่จ่ายเพิ่มในแชท: คืนครบเมื่อร้านยกเลิก · แนบสลิปหลังออเดอร์จบได้ · แชทไม่ปิดก่อนคืนเงินเสร็จ */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { refundDue } from "../../worker/services/refund-due.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const site: Record<string, string> = { own: SHOP, cus: CUS };
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
const sec = () => Math.floor(Date.now() / 1000);
const one = (sql: string) => raw.prepare(sql).get() as any;
const H = 3600;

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
      "INSERT INTO order_extras (id, order_id, items, note, amount, status, slip_uploaded_at, created_at, updated_at) VALUES (?, 'o', '[]', '', ?, ?, ?, 1, 1)"
    )
    .run(id, amount, status, slipAt);

test("ร้านยกเลิก: คืนยอดออเดอร์รวมส่วนที่จ่ายเพิ่ม · ที่ยังไม่จ่ายไม่นับ", async () => {
  extra("a", 3500, "paid");
  extra("b", 1000, "paid_review", sec() - 60);
  extra("c", 9900, "accepted");
  extra("d", 9900, "cancelled");
  assert.equal((await call("own", "GET", "/shop/orders")).orders[0].extras_paid, 4500);
  await call("own", "POST", "/shop/orders/o/reject", { reason: "ของหมด" });
  assert.equal(one("SELECT amount FROM refunds").amount, 15000);
});

test("เงินออเดอร์ไม่เข้า แต่ส่วนเพิ่มเข้าแล้ว: คืนเฉพาะส่วนเพิ่มที่ร้านยืนยัน", async () => {
  raw.exec("UPDATE orders SET status = 'slip_review', paid_at = NULL");
  extra("a", 3500, "paid");
  extra("b", 1000, "paid_review", sec());
  await call("own", "POST", "/shop/orders/o/reject", { not_paid: true });
  assert.equal(one("SELECT amount FROM refunds").amount, 3500);
  assert.equal(one("SELECT COUNT(*) n FROM disputes").n, 1);
});

test("ธนาคารบอกว่าโอนขาด: คืนเท่าที่เข้าจริง บวกส่วนเพิ่ม", async () => {
  extra("a", 3500, "paid");
  const short = JSON.stringify({ bank: { state: "bad", amount: 5000, payee: "match" } });
  assert.equal(await refundDue(env as never, { id: "o", total: 10500, slip_check: short }), 8500);
});

test("ออเดอร์จบก่อนแนบสลิป: เฉพาะที่ร้านรับแล้วแนบได้ และ QR ใช้จ่ายไม่ได้แล้ว", async () => {
  extra("a", 3500, "accepted");
  extra("b", 1000, "pending");
  raw.exec("UPDATE orders SET status = 'completed'");
  const { extras } = await call("cus", "GET", "/orders/o/messages");
  const by = Object.fromEntries(extras.map((e: any) => [e.id, e]));
  assert.deepEqual([by.a.status, by.a.ended, by.a.can_slip], ["cancelled", true, true]);
  assert.deepEqual([by.b.status, by.b.ended, by.b.can_slip], ["cancelled", true, undefined]);
  await call("cus", "GET", "/orders/o/extras/a/qr", undefined, 410);
  assert.equal((await call("cus", "GET", "/orders/o")).extras_total, 0);
});

test("แนบสลิปหลังร้านยกเลิก: ร้านยืนยันแล้วเพิ่มเข้ายอดคืนครั้งเดียว", async () => {
  extra("a", 3500, "accepted");
  await call("own", "POST", "/shop/orders/o/reject", { reason: "ของหมด" });
  assert.equal(one("SELECT amount FROM refunds").amount, 10500);
  raw.prepare("UPDATE order_extras SET status = 'paid_review', slip_uploaded_at = ?").run(sec() + 5);
  await call("own", "POST", "/orders/o/extras/a/confirm", { ok: true });
  await call("own", "POST", "/orders/o/extras/a/confirm", { ok: true }, 409);
  assert.equal(one("SELECT amount FROM refunds").amount, 14000);
});

test("แนบก่อนยกเลิก: รวมในยอดคืนแล้ว ยืนยันทีหลังไม่บวกซ้ำ และกดไม่พบเงินไม่ได้", async () => {
  extra("a", 3500, "paid_review", sec() - 60);
  await call("own", "POST", "/shop/orders/o/reject", { reason: "ของหมด" });
  await call("own", "POST", "/orders/o/extras/a/confirm", { ok: false }, 409);
  await call("own", "POST", "/orders/o/extras/a/confirm", { ok: true });
  assert.equal(one("SELECT amount FROM refunds").amount, 14000);
});

test("รอคืนเงิน: แชทเปิดต่อเกิน 24 ชม. ทั้งสองฝั่ง จบเรื่องแล้วปิดใน 24 ชม. และไม่เกิน 7 วัน", async () => {
  await call("cus", "POST", "/orders/o/messages", { body: "รอเงินคืนอยู่นะ" });
  await call("own", "POST", "/shop/orders/o/reject", { reason: "ของหมด" });
  const at = (h: number) => raw.prepare("UPDATE orders SET updated_at = ?").run(sec() - h * H);
  at(30);
  const open = async () => {
    const a = (await call("cus", "GET", "/orders/o/messages")).open;
    const b = (await call("cus", "GET", "/chats")).chats.length === 1;
    const r = await call("own", "GET", "/shop/orders");
    const c = [...r.orders, ...r.chats].some((o: any) => o.id === "o");
    assert.deepEqual([b, c], [a, a], "รายการกับห้องต้องตรงกัน");
    return a;
  };
  assert.equal(await open(), true);
  raw.prepare("UPDATE refunds SET status = 'done', updated_at = ?").run(sec() - 23 * H);
  assert.equal(await open(), true);
  raw.prepare("UPDATE refunds SET updated_at = ?").run(sec() - 25 * H);
  assert.equal(await open(), false);
  raw.exec("UPDATE refunds SET status = 'awaiting_info'");
  at(8 * 24);
  assert.equal(await open(), false);
});
