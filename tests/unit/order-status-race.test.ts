/**
 * กดพร้อมกัน: ระหว่างที่ระบบอ่านออเดอร์กับตอนบันทึก มีอีกคนเปลี่ยนสถานะไปก่อน
 * คนที่ช้ากว่าต้องได้ 409 และต้องไม่มีผลข้างเคียงเลย (แจ้งเตือน เรื่องคืนเงิน แต้ม คิว ค่าโฆษณา)
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { fakeSlipReader } from "./helpers/slip-reader.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { bkkDate } from "../../shared/slip.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const site: Record<string, string> = { own: SHOP, cus: CUS };
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const sec = () => Math.floor(Date.now() / 1000);

let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
let files: Map<string, ArrayBuffer>;
/** ทำงานครั้งเดียว ตรงก่อนคำสั่งเปลี่ยนสถานะออเดอร์ตัวถัดไป = อีกคนกดเสร็จไปก่อน */
let meanwhile: (() => void) | null = null;
let slipQr = "";
let ip = 0;

const one = (sql: string) => raw.prepare(sql).get() as any;
const count = (sql: string) => Number(one(`SELECT COUNT(*) AS n FROM ${sql}`).n);
const status = (id = "o") => one(`SELECT status FROM orders WHERE id = '${id}'`).status as string;
const set = (sql: string) => raw.prepare(sql).run();
const notes = (user: string, kind: string) => count(`notifications WHERE user_id = '${user}' AND kind = '${kind}'`);

beforeEach(async () => {
  meanwhile = null;
  files = new Map();
  ip++;
  const db = makeD1();
  raw = db.raw;
  const DB = {
    prepare(sql: string) {
      if (meanwhile && /^\s*UPDATE orders SET status/.test(sql)) {
        const go = meanwhile;
        meanwhile = null;
        go();
      }
      return db.d1.prepare(sql);
    },
    batch: (list: D1PreparedStatement[]) => db.d1.batch(list),
  };
  env = {
    DB,
    APP_URL: CUS,
    ADMIN_EMAILS: "",
    DEV_LOGIN: "false",
    DATA_KEY: Buffer.alloc(32, 7).toString("base64"),
    SLIPS: {
      put: async (k: string, v: ArrayBuffer) => void files.set(k, v),
      get: async () => null,
      delete: async (k: string) => void files.delete(k),
    },
    AI: { run: async () => ({ response: "{}" }) },
    SLIP_QR: fakeSlipReader(() => slipQr),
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
  raw.prepare("INSERT INTO ad_search (shop_id, active, daily_budget, updated_at) VALUES ('s', 1, 20, 0)").run();
  raw.prepare("INSERT INTO menu_items (id, shop_id, name, price) VALUES ('m', 's', 'ข้าว', 5000)").run();
  addOrder("o");
});

function addOrder(id: string, st = "slip_review") {
  const t = sec();
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES (?, ?, 's', 'cus', 'pickup', ?, 5000, 5000, 'x', ?, ?, ?)`
    )
    .run(id, `A-${id}`, st, t + 900, t, t);
}

async function call(who: string, path: string, body: unknown, want: number) {
  const form = body instanceof FormData;
  const res = await worker.fetch(
    new Request(`${site[who]}/api${path}`, {
      method: "POST",
      headers: {
        Cookie: `ktn_sid=t-${who}`,
        Origin: site[who]!,
        "CF-Connecting-IP": `10.9.0.${ip}`,
        ...(form ? {} : { "Content-Type": "application/json" }),
      },
      body: form ? body : JSON.stringify(body ?? {}),
    }) as never,
    env as never,
    ctx
  );
  while (jobs.length) await Promise.all(jobs.splice(0));
  const text = await res.text();
  assert.equal(res.status, want, `${path}: ${text}`);
  return JSON.parse(text) as Record<string, any>;
}

test("ลูกค้ายกเลิกพร้อมกับร้านกดรับ: ออเดอร์ไม่กลับมากำลังทำ และไม่แจ้งลูกค้าว่ารับแล้ว", async () => {
  meanwhile = () => set("UPDATE orders SET status = 'cancelled'");
  const r = await call("own", "/shop/orders/o/confirm-payment", {}, 409);
  assert.equal(r.error, "สถานะออเดอร์เปลี่ยนไปแล้ว รีเฟรชดูอีกครั้ง");
  assert.equal(status(), "cancelled");
  assert.equal(one("SELECT paid_at FROM orders").paid_at, null);
  assert.equal(count("notifications WHERE user_id = 'cus'"), 0);
});

test("ร้านรับพร้อมกับลูกค้ากดยกเลิก: ยังกำลังทำ และไม่เปิดเรื่องคืนเงิน", async () => {
  meanwhile = () => set("UPDATE orders SET status = 'preparing'");
  await call("cus", "/orders/o/cancel", {}, 409);
  assert.equal(status(), "preparing");
  assert.equal(count("refunds"), 0);
});

test("สองคนในร้านกดรับพร้อมกัน: แจ้งลูกค้าครั้งเดียว", async () => {
  await call("own", "/shop/orders/o/confirm-payment", {}, 200);
  assert.equal(count("notifications WHERE user_id = 'cus'"), 1);
  set("UPDATE orders SET status = 'slip_review'");
  meanwhile = () => set("UPDATE orders SET status = 'preparing'");
  await call("own", "/shop/orders/o/confirm-payment", {}, 409);
  assert.equal(count("notifications WHERE user_id = 'cus'"), 1);
});

test("ลูกค้ายกเลิกพร้อมกับร้านปฏิเสธ: ไม่ทับสถานะ ไม่ตั้งธง ไม่เปิดเรื่อง ไม่ปิดเมนู", async () => {
  for (const body of [
    { not_paid: true, sold_out: ["m"] },
    { reason: "ของหมด", sold_out: ["m"] },
  ]) {
    set("UPDATE orders SET status = 'slip_review'");
    meanwhile = () => set("UPDATE orders SET status = 'cancelled', cancel_reason = 'เปลี่ยนใจแล้ว'");
    await call("own", "/shop/orders/o/reject", body, 409);
    assert.equal(status(), "cancelled");
    assert.equal(count("disputes"), 0);
    assert.equal(count("refunds"), 0);
    assert.equal(one("SELECT verify_mode AS v FROM users WHERE id = 'cus'").v, 0);
    assert.equal(one("SELECT available AS a FROM menu_items").a, 1);
    assert.equal(count("notifications WHERE user_id = 'cus'"), 0);
  }
});

test("ร้านปฏิเสธซ้ำ: เปิดเรื่องคืนเงินและแจ้งลูกค้าครั้งเดียว เหตุผลเดิมไม่ถูกทับ", async () => {
  await call("own", "/shop/orders/o/reject", { reason: "ของหมด", sold_out: ["m"] }, 200);
  assert.equal(status(), "rejected");
  assert.equal(one("SELECT available AS a FROM menu_items").a, 0);
  assert.equal(one("SELECT amount FROM refunds").amount, 5000);
  const told = count("notifications WHERE user_id = 'cus'");
  assert.equal(told, 1);
  set("UPDATE orders SET status = 'slip_review'");
  meanwhile = () => set("UPDATE orders SET status = 'rejected'");
  await call("own", "/shop/orders/o/reject", { reason: "ร้านต้องปิดฉุกเฉิน" }, 409);
  assert.equal(count("refunds"), 1);
  assert.equal(count("notifications WHERE user_id = 'cus'"), told);
  assert.equal(one("SELECT reject_reason AS r FROM orders").r, "ของหมด");
});

test("ไม่พบเงินเข้า: ยังเปิดเรื่องให้แอดมินและตั้งธงเหมือนเดิม", async () => {
  await call("own", "/shop/orders/o/reject", { not_paid: true }, 200);
  assert.equal(count("disputes"), 1);
  assert.equal(one("SELECT verify_mode AS v FROM users WHERE id = 'cus'").v, 1);
  assert.equal(count("refunds"), 0);
});

test("กดได้รับอาหารซ้ำ: นับออเดอร์สำเร็จครั้งเดียว", async () => {
  const clean = () => one("SELECT clean_orders_since_flag AS n FROM users WHERE id = 'cus'").n;
  set("UPDATE orders SET status = 'ready'");
  await call("cus", "/orders/o/received", {}, 200);
  assert.deepEqual([status(), clean()], ["completed", 1]);
  set("UPDATE orders SET status = 'ready'");
  meanwhile = () => set("UPDATE orders SET status = 'completed'");
  await call("cus", "/orders/o/received", {}, 409);
  assert.deepEqual([status(), clean()], ["completed", 1]);
});

test("ร้านยกเลิกพร้อมกับลูกค้ากดได้รับอาหาร: ไม่กลายเป็นสำเร็จ และไม่คิดค่าโฆษณา", async () => {
  set("UPDATE orders SET status = 'ready', from_ad = 1");
  meanwhile = () => set("UPDATE orders SET status = 'rejected'");
  await call("cus", "/orders/o/received", {}, 409);
  assert.equal(status(), "rejected");
  assert.equal(count("ad_orders"), 0);
});

test("ออเดอร์จากโฆษณา: ลูกค้ากดจบหรือร้านกดจบ คิดค่าโฆษณาเท่ากันและครั้งเดียว", async () => {
  addOrder("p", "ready");
  set("UPDATE orders SET status = 'ready', from_ad = 1");
  const balance = () => one("SELECT token_balance AS b FROM shops").b;
  await call("cus", "/orders/o/received", {}, 200);
  assert.equal(balance(), 8);
  await call("own", "/shop/orders/o/advance", {}, 409);
  await call("cus", "/orders/o/received", {}, 409);
  assert.equal(balance(), 8);
  await call("own", "/shop/orders/p/advance", {}, 200);
  await call("cus", "/orders/p/received", {}, 409);
  assert.equal(balance(), 6);
  assert.equal(count("token_ledger WHERE kind = 'ad_order' AND delta = -2"), 2);
});

test("ออเดอร์ปกติ: ลูกค้ากดจบ ไม่คิดค่าโฆษณา", async () => {
  set("UPDATE orders SET status = 'ready'");
  await call("cus", "/orders/o/received", {}, 200);
  assert.equal(one("SELECT token_balance AS b FROM shops").b, 10);
});

// ---------- แนบสลิป ----------
const newSlip = (tail: string) => {
  const ref = bkkDate(sec()).replace(/-/g, "") + tail.padEnd(17, "x");
  const body = tlv("00", tlv("00", "000001") + tlv("01", "014") + tlv("02", ref)) + tlv("51", "TH") + "9104";
  slipQr = body + crc16(body);
  return slipQr;
};
function slipForm(qr: string, shot = 1) {
  const f = new FormData();
  f.append("file", new File([new Uint8Array([137, 80, 78, 71, shot])], "slip.png", { type: "image/png" }));
  f.append("qr", qr);
  return f;
}

test("ลูกค้ายกเลิกระหว่างระบบตรวจสลิป: ออเดอร์ไม่ฟื้น ไม่กินเลขคิว ไม่แจ้งร้าน และใช้สลิปใบนั้นกับออเดอร์ใหม่ได้", async () => {
  set("UPDATE orders SET status = 'pending_payment'");
  const qr = newSlip("R1");
  meanwhile = () => set("UPDATE orders SET status = 'cancelled'");
  await call("cus", "/orders/o/slip", slipForm(qr), 409);
  assert.equal(status(), "cancelled");
  assert.equal(count("queue_counters"), 0);
  assert.equal(notes("own", "order_new"), 0);
  assert.equal(files.size, 0, "ไม่เหลือรูปสลิปค้างในที่เก็บ");
  addOrder("n", "pending_payment");
  await call("cus", "/orders/n/slip", slipForm(qr), 200);
  assert.equal(status("n"), "slip_review");
  assert.equal(one("SELECT queue_no AS q FROM orders WHERE id = 'n'").q, 1);
  assert.equal(notes("own", "order_new"), 1);
});

test("แนบสลิปซ้อนกันสองครั้ง: ใบที่ช้ากว่าไม่ทับ ไม่แจ้งร้านซ้ำ และสลิปใบแรกยังใช้กับออเดอร์อื่นไม่ได้", async () => {
  set("UPDATE orders SET status = 'pending_payment'");
  const qr = newSlip("R2");
  await call("cus", "/orders/o/slip", slipForm(qr), 200);
  const key = one("SELECT slip_key AS k FROM orders").k;
  // คำขอที่สองอ่านออเดอร์ตอนยังไม่มีสลิป
  set("UPDATE orders SET status = 'pending_payment'");
  meanwhile = () => set("UPDATE orders SET status = 'slip_review'");
  await call("cus", "/orders/o/slip", slipForm(qr), 409);
  assert.equal(one("SELECT slip_key AS k FROM orders").k, key);
  assert.deepEqual([...files.keys()], [key], "รูปของใบที่บันทึกแล้วต้องยังอยู่");
  assert.equal(notes("own", "order_new"), 1);
  addOrder("n", "pending_payment");
  await call("cus", "/orders/n/slip", slipForm(qr, 2), 409);
});
