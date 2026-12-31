/**
 * ร้านเลื่อนสถานะแล้วย้อนกลับได้ 10 วินาที (#214): ระหว่างนั้นลูกค้าไม่เห็นอะไรเปลี่ยน · ครบเวลาแจ้งครั้งเดียว
 * ห้องแชทปลอมเก็บว่าตั้งเวลาไว้เมื่อไร แล้วเทสต์เรียก due() แทนนาฬิกา
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { stepDue, sweepSteps, type Step } from "../../worker/services/order-step.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const site: Record<string, string> = { own: SHOP, cook: SHOP, rider: SHOP, rider2: SHOP, cus: CUS };
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const sec = () => Math.floor(Date.now() / 1000);

let raw: ReturnType<typeof makeD1>["raw"];
let env: any;
let timers: Step[];
let signals: string[];
let ip = 0;

const one = (sql: string) => ({ ...(raw.prepare(sql).get() as any) });
const count = (sql: string) => Number(one(`SELECT COUNT(*) AS n FROM ${sql}`).n);
const order = (id = "o") => one(`SELECT status, paid_at, ready_at FROM orders WHERE id = '${id}'`);
const told = (kind = "") => count(`notifications WHERE user_id = 'cus'${kind ? ` AND kind = '${kind}'` : ""}`);
const settle = async () => {
  while (jobs.length) await Promise.all(jobs.splice(0));
};
/** นาฬิกาของห้องแชทครบเวลา (n = ตัวที่เท่าไร ค่าเริ่มต้นคือล่าสุด) */
const due = (n = timers.length - 1) => stepDue(env, timers[n]!);

function addOrder(id: string, st: string, method = "pickup") {
  const t = sec();
  const check = JSON.stringify({ bank: { mark: "mk", payee: null, amount_ok: true, time: "match" } });
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, slip_key, slip_check, slip_uploaded_at, created_at, updated_at)
       VALUES (?, ?, 's', 'cus', ?, ?, 5000, 5000, 'x', ?, 'k', ?, ?, ?, ?)`
    )
    .run(id, `A-${id}`, method, st, t + 900, check, t - 60, t - 120, t - 60);
}

beforeEach(async () => {
  ip++;
  timers = [];
  signals = [];
  const db = makeD1();
  raw = db.raw;
  const room = (id: string) => ({ signal: async () => void signals.push(id), later: async (s: Step) => void timers.push(s) });
  env = {
    DB: db.d1,
    CHAT: { idFromName: (n: string) => n, get: room },
    APP_URL: CUS,
    ADMIN_EMAILS: "",
    DEV_LOGIN: "false",
    DATA_KEY: Buffer.alloc(32, 7).toString("base64"),
  };
  const t = sec();
  for (const u of Object.keys(site)) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, 'customer', ?)").run(u, `${u}@x.co`, u, t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 80 * 86400);
  }
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, token_balance, created_at) VALUES ('s','own','s','x','x','approved', 10, ?)"
    )
    .run(t);
  for (const [u, role] of [
    ["cook", "front"],
    ["rider", "delivery"],
    ["rider2", "delivery"],
  ] as const)
    raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES (?, 's', ?, ?, ?)").run(`st-${u}`, u, role, t);
  addOrder("o", "slip_review");
});

async function call(who: string, method: string, path: string, body?: unknown, want = 200) {
  const res = await worker.fetch(
    new Request(`${site[who]}/api${path}`, {
      method,
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: site[who]!, "CF-Connecting-IP": `10.8.0.${ip}`, "Content-Type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    }) as never,
    env as never,
    ctx
  );
  await settle();
  const text = await res.text();
  assert.equal(res.status, want, `${path}: ${text}`);
  return JSON.parse(text) as Record<string, any>;
}
const post = (who: string, path: string, body?: unknown, want = 200) => call(who, "POST", path, body, want);
const accept = (id = "o", want = 200) => post("own", `/shop/orders/${id}/confirm-payment`, { undo: true }, want);
const next = (id = "o", body: object = { undo: true }, want = 200) => post("own", `/shop/orders/${id}/advance`, body, want);
const back = (step: string, id = "o", want = 200) => post("own", `/shop/orders/${id}/undo`, { id: step }, want);
const board = async (who = "own") => (await call(who, "GET", "/shop/orders")) as { orders: any[]; stats: any };
const sees = async () => ({ page: (await call("cus", "GET", "/orders/o")).order.status, chat: (await call("cus", "GET", "/orders/o/messages")).order.status });

test("รับออเดอร์: ลูกค้าเห็นของเดิมทุกที่จนครบ 10 วินาที แล้วแจ้งครั้งเดียว", async () => {
  const before = Date.now();
  const r = await accept();
  assert.deepEqual([r.status, r.undo.from, r.undo.to, r.undo.left_ms], ["preparing", "slip_review", "preparing", 10_000]);
  const wait = timers[0]!.due_at - before;
  assert.ok(wait >= 10_000 && wait < 11_000, `ตั้งเวลา ${wait}`);
  assert.deepEqual(order(), { status: "slip_review", paid_at: null, ready_at: null });
  assert.deepEqual(await sees(), { page: "slip_review", chat: "slip_review" });
  assert.equal(told(), 0);
  assert.equal(count("slip_payees"), 0, "ยังไม่จำชื่อบัญชีร้าน");
  const b = await board();
  assert.equal(b.orders[0].status, "preparing", "ร้านเห็นว่ารับแล้ว");
  assert.equal(b.stats.sales_today, 0, "ยังไม่นับยอดขาย");
  assert.ok(!JSON.stringify(b.orders[0]).includes("step_"), "ช่องภายในไม่หลุดออกไป");
  assert.equal((await call("own", "GET", "/orders/o/messages")).order.status, "preparing");
  assert.equal((await call("own", "GET", "/shop/badges")).new_orders, 0);

  assert.equal(await due(), true);
  assert.equal(order().status, "preparing");
  assert.equal(order().paid_at, timers[0]!.pressed_at);
  assert.deepEqual(await sees(), { page: "preparing", chat: "preparing" });
  assert.equal(told(), 1);
  assert.equal(count("slip_payees"), 1);
  assert.equal((await board()).stats.sales_today, 5000);
  assert.ok(signals.includes("shop:s"), "เครื่องอื่นของร้านรู้");
  // นาฬิกาเรียกซ้ำ หรือ cron มาเก็บ: ไม่แจ้งอีก
  assert.equal(await due(), false);
  assert.equal(await sweepSteps(env, Date.now() + 60_000), 0);
  assert.equal(told(), 1);
});

test("ย้อนรับออเดอร์: กลับไปรอตรวจสลิป สลิปอยู่ครบ รับใหม่ได้ ยอดไม่นับซ้ำ", async () => {
  const r = await accept();
  assert.equal((await back(r.undo.id)).status, "slip_review");
  assert.equal((await board()).orders[0].status, "slip_review");
  assert.equal(await due(), false, "ครบเวลาหลังย้อน = ไม่ทำอะไร");
  assert.deepEqual(order(), { status: "slip_review", paid_at: null, ready_at: null });
  assert.deepEqual([one("SELECT slip_key AS k FROM orders").k, told(), count("slip_payees"), count("order_steps")], ["k", 0, 0, 0]);
  const again = await accept();
  assert.notEqual(again.undo.id, r.undo.id);
  await back(r.undo.id, "o", 409);
  await due();
  assert.deepEqual([(await board()).stats.sales_today, told()], [5000, 1]);
});

test("ย้อนไม่ทัน: 409 too_late และสถานะไม่ถอย", async () => {
  const r = await accept();
  await due();
  assert.equal((await back(r.undo.id, "o", 409)).code, "too_late");
  await back("", "o", 409);
  assert.equal(order().status, "preparing");
});

test("พร้อมรับ เสิร์ฟ ออกไปส่ง: ย้อนแล้ว ready_at ว่างเหมือนเดิม ครบเวลาแล้วใช้เวลาที่กด", async () => {
  for (const [id, method, to] of [
    ["p", "pickup", "ready"],
    ["d", "delivery", "delivering"],
    ["t", "dinein", "served"],
  ] as const) {
    addOrder(id, "preparing", method);
    const r = await next(id);
    assert.deepEqual([r.status, order(id).status, order(id).ready_at], [to, "preparing", null]);
    await back(r.undo.id, id);
    assert.equal(await due(), false);
    assert.deepEqual([order(id).status, order(id).ready_at, told()], ["preparing", null, 0]);
    await next(id);
    await due();
    assert.deepEqual([order(id).status, order(id).ready_at, told()], [to, timers.at(-1)!.pressed_at, 1]);
    raw.prepare("DELETE FROM notifications").run();
  }
});

test("กดขั้นถัดไปก่อนครบเวลา: แจ้งขั้นแรกทันทีแล้วไปต่อ", async () => {
  await accept();
  const r = await next();
  assert.deepEqual([r.status, order().status, told()], ["ready", "preparing", 1]);
  assert.equal(await due(0), false, "นาฬิกาของขั้นแรกไม่ทำขั้นที่สอง");
  assert.equal(order().status, "preparing");
  const done = await next();
  assert.deepEqual([done.status, done.undo, order().status], ["completed", undefined, "completed"]);
  assert.equal(await due(1), false);
});

test("สองเครื่อง: กดปุ่มเดียวกันไม่ข้ามขั้น และรับซ้ำไม่ได้", async () => {
  await accept();
  await accept("o", 409);
  await post("cook", "/shop/orders/o/confirm-payment", {}, 409);
  await due();
  await next("o", { undo: true, from: "preparing" });
  await post("cook", "/shop/orders/o/advance", { undo: true, from: "preparing" }, 409);
  assert.equal((await board("cook")).orders[0].status, "ready");
  assert.equal(count("order_steps"), 1);
});

test("แอปรุ่นเก่าไม่ส่ง undo: เปลี่ยนและแจ้งทันทีเหมือนเดิม", async () => {
  assert.equal((await post("own", "/shop/orders/o/confirm-payment")).undo, undefined);
  assert.deepEqual([order().status, told(), timers.length], ["preparing", 1, 0]);
  await next("o", {});
  assert.deepEqual([order().status, told()], ["ready", 2]);
  // เครื่องหนึ่งรุ่นใหม่รอย้อน อีกเครื่องรุ่นเก่ากดต่อ
  addOrder("p", "preparing");
  await next("p");
  await next("p", {});
  assert.equal(order("p").status, "completed");
});

test("ยกเลิกระหว่างนับ: หยุดนับ ลูกค้าได้รับแค่เรื่องยกเลิก", async () => {
  await accept();
  await post("own", "/shop/orders/o/reject", { reason: "ของหมด" });
  assert.equal((await board()).orders[0].status, "rejected");
  assert.equal(await due(), false);
  assert.deepEqual([order().status, order().paid_at, told(), count("refunds")], ["rejected", null, 1, 1]);
  addOrder("c", "slip_review");
  const r = await accept("c");
  await post("cus", "/orders/c/cancel");
  assert.equal(await due(), false);
  assert.equal(order("c").status, "cancelled");
  await back(r.undo.id, "c", 409);
  assert.equal(count("order_steps"), 0);
});

test("ตั้งเวลาไม่ได้: แจ้งลูกค้าทันทีแทน ไม่มีปุ่มย้อน", async () => {
  delete env.CHAT;
  const r = await accept();
  assert.equal(r.undo, null);
  assert.deepEqual([order().status, told(), count("order_steps")], ["preparing", 1, 0]);
});

test("นาฬิกาหลุด: cron ทำให้ครบและแจ้งลูกค้า · ที่เพิ่งกดยังไม่แตะ", async () => {
  await accept();
  assert.equal(await sweepSteps(env), 0);
  assert.equal(order().status, "slip_review");
  assert.equal(await sweepSteps(env, Date.now() + 30_000), 1);
  assert.deepEqual([order().status, told()], ["preparing", 1]);
  assert.ok(signals.includes("o"));
});

test("คนส่ง: ออกไปส่งย้อนได้ ถึงจุดส่งก่อนครบเวลาแจ้งขั้นแรกก่อน · งานคนอื่นย้อนไม่ได้", async () => {
  addOrder("d", "preparing", "delivery");
  raw.prepare("UPDATE orders SET courier_id = 'rider' WHERE id = 'd'").run();
  const r = await post("rider", "/shop/deliveries/d/out", { undo: true });
  assert.equal(order("d").status, "preparing");
  assert.equal((await call("rider", "GET", "/shop/deliveries")).jobs[0].status, "delivering");
  await post("rider2", "/shop/deliveries/d/undo", { id: r.undo.id }, 404);
  await post("own", "/shop/deliveries/d/undo", { id: r.undo.id }, 403);
  assert.equal((await post("rider", "/shop/deliveries/d/undo", { id: r.undo.id })).status, "preparing");
  assert.equal(told(), 0);
  await post("rider", "/shop/deliveries/d/out", { undo: true });
  await post("rider", "/shop/deliveries/d/here");
  assert.deepEqual([order("d").status, told()], ["delivering", 2]);
  await post("rider", "/shop/deliveries/d/out", { undo: true }, 409);
});

test("มอบงานทันทีหลังรับออเดอร์: แจ้งลูกค้าแล้วมอบได้", async () => {
  addOrder("d", "slip_review", "delivery");
  await accept("d");
  await post("own", "/shop/orders/d/assign", { courier_id: "rider" });
  assert.deepEqual([order("d").status, one("SELECT courier_id AS c FROM orders WHERE id = 'd'").c, told()], ["preparing", "rider", 1]);
});

test("ลูกค้าและคนนอกย้อนไม่ได้", async () => {
  const r = await accept();
  await post("cus", "/shop/orders/o/undo", { id: r.undo.id }, 404);
  await post("rider", "/shop/orders/o/undo", { id: r.undo.id }, 403);
  assert.equal(count("order_steps"), 1);
});
