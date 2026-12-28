/**
 * สลิปผ่านอัตโนมัติ (ออเดอร์): ผ่านครบ → เริ่มทำทันที · ธนาคารที่ไม่มีวันที่ / ลูกค้าถูกตั้งธง → รอร้านตรวจ
 * วันที่ไม่ตรง → บล็อก · ร้านกด "เงินไม่เข้า" ย้อนออเดอร์ที่ผ่านอัตโนมัติได้
 * เลขอ้างอิงในเทสต์เป็นค่าสมมติตามรูปแบบ ไม่ใช่สลิปจริงของใคร
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { fakeSlipReader } from "./helpers/slip-reader.ts";
import worker from "../../worker/index.ts";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { bkkDate } from "../../shared/slip.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
let env: Record<string, unknown>;
let raw: ReturnType<typeof makeD1>["raw"];
let ipN = 0;
let ip = "";
const pending: Promise<unknown>[] = [];
const ctx = {
  waitUntil(p: Promise<unknown>) {
    pending.push(p.catch(() => {}));
  },
  passThroughOnException() {},
  props: {},
} as unknown as ExecutionContext;

/** R2 ปลอม (เก็บรูปสลิปในหน่วยความจำ) */
function fakeR2() {
  const m = new Map<string, ArrayBuffer>();
  return {
    async put(k: string, v: ArrayBuffer) {
      m.set(k, v);
    },
    async get(k: string) {
      const v = m.get(k);
      return v ? { body: v, arrayBuffer: async () => v, httpMetadata: { contentType: "image/png" } } : null;
    },
  };
}

/** Workers AI ปลอม: ตอบยอดเงินบนสลิปตามที่ตั้ง (null = อ่านไม่ได้) */
let slipBaht: number | null = 50;
let slipExtra: Record<string, string> = {};
/** วันเวลาที่พิมพ์บนสลิป ห่างจากตอนนี้กี่วินาที (null = อ่านไม่ได้) */
let slipAgo: number | null = 0;
const printed = (ago: number) => {
  const s = new Date(Date.now() + (7 * 3600 - ago) * 1000).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
};
let aiRuns = 0;
/** QR ที่อยู่ในรูปจริง (ปกติใบเดียวกับที่แอปส่ง) */
let inImage: string | null = null;
const fakeAI = {
  async run() {
    aiRuns++;
    return { response: JSON.stringify({ amount: slipBaht, ...(slipAgo == null ? {} : printed(slipAgo)), ...slipExtra }) };
  },
};

beforeEach(() => {
  slipBaht = 50;
  slipExtra = {};
  slipAgo = 0;
  aiRuns = 0;
  const db = makeD1();
  raw = db.raw;
  ip = `10.1.0.${++ipN}`;
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    DEV_LOGIN: "true",
    QR_TTL_MIN: "15",
    ROAD_FACTOR: "1.3",
    ASSETS: { fetch: async () => new Response("asset") },
    SLIPS: fakeR2(),
    AI: fakeAI,
    SLIP_QR: fakeSlipReader(() => inImage),
  };
});

async function req(method: string, path: string, bearer: string, body?: BodyInit, json = false) {
  const headers: Record<string, string> = { Authorization: `Bearer ${bearer}`, "CF-Connecting-IP": ip };
  if (json) headers["Content-Type"] = "application/json";
  const res = await worker.fetch(new Request(ORIGIN + path, { method, headers, body }) as never, env as never, ctx);
  const out = await res.json().catch(() => ({}));
  await Promise.all(pending.splice(0));
  return { status: res.status, json: out as Record<string, unknown> };
}

async function login(email: string) {
  const res = await worker.fetch(
    new Request(ORIGIN + "/api/auth/dev", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client": "app", "CF-Connecting-IP": ip },
      body: JSON.stringify({ email, name: "ทดสอบ", device_name: "test", platform: "android" }),
    }) as never,
    env as never,
    ctx
  );
  const j = (await res.json()) as { access_token: string };
  const u = raw.prepare("SELECT id FROM users WHERE email = ?").get(email) as { id: string };
  return { token: j.access_token, id: u.id };
}

const slipPayload = (bank: string, ref: string) => {
  const body = tlv("00", tlv("00", "000001") + tlv("01", bank) + tlv("02", ref)) + tlv("51", "TH") + "9104";
  return body + crc16(body);
};
/** เลขอ้างอิงแบบ SCB: วันที่ YYYYMMDD นำหน้า */
const scbRef = (ymd: string, tail: string) => ymd.replace(/-/g, "") + tail.padEnd(17, "x").slice(0, 17);

let orderN = 0;
async function setup(opts: { flagged?: boolean } = {}) {
  const shop = await login(`shop${ipN}@example.com`);
  const cust = await login(`cust${ipN}@example.com`);
  const t = Math.floor(Date.now() / 1000);
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', ?, 'ร้านทดสอบ', '0800000000', 'ทดสอบ', 'approved', ?)"
    )
    .run(shop.id, t);
  if (opts.flagged) raw.prepare("UPDATE users SET verify_mode = 1 WHERE id = ?").run(cust.id);
  const id = `o${++orderN}`;
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES (?, ?, 's1', ?, 'pickup', 'pending_payment', 5000, 5000, 'x', ?, ?, ?)`
    )
    .run(id, `A${orderN}`, cust.id, t + 900, t, t);
  return { shop, cust, id, t };
}

let shot = 0;
function slipForm(qr: string, real: string | null = qr) {
  inImage = real;
  const form = new FormData();
  form.append("file", new File([new Uint8Array([137, 80, 78, 71, orderN, ipN, ++shot])], "slip.png", { type: "image/png" }));
  form.append("qr", qr);
  return form;
}
const orderRow = (id: string) =>
  raw.prepare("SELECT status, paid_at, slip_check FROM orders WHERE id = ?").get(id) as { status: string; paid_at: number | null; slip_check: string };

test("สลิป SCB วันที่ตรง → ติดป้ายผ่านอัตโนมัติ แต่รอร้านกดรับออเดอร์", async () => {
  const s = await setup();
  const r = await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "A1"))));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.status, "slip_review");
  let o = orderRow(s.id);
  assert.equal(o.status, "slip_review");
  assert.equal(o.paid_at, null);
  assert.equal(JSON.parse(o.slip_check).auto_passed, true);
  // ร้านกดรับออเดอร์ → เริ่มทำ
  const a = await req("POST", `/api/shop/orders/${s.id}/confirm-payment`, s.shop.token);
  assert.equal(a.status, 200, JSON.stringify(a.json));
  o = orderRow(s.id);
  assert.equal(o.status, "preparing");
  assert.ok(o.paid_at);
});

test("ยอดในสลิปไม่ตรงกับออเดอร์ → ไม่ผ่านอัตโนมัติ ร้านตรวจเอง และบันทึกยอดที่อ่านได้", async () => {
  slipBaht = 20;
  const s = await setup();
  const r = await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "AM"))));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const check = JSON.parse(orderRow(s.id).slip_check);
  assert.equal(check.auto_passed, undefined);
  assert.equal(check.amount_read, 2000);
  assert.equal(check.amount_expected, 5000);
  assert.equal(check.amount_match, false);
});

test("อ่านยอดในสลิปไม่ได้ → ไม่ผ่านอัตโนมัติ (amount_match = null)", async () => {
  slipBaht = null;
  const s = await setup();
  await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "AN"))));
  const check = JSON.parse(orderRow(s.id).slip_check);
  assert.equal(check.auto_passed, undefined);
  assert.equal(check.amount_match, null);
});

test("ธนาคารที่ QR ไม่มีวันที่ → รอร้านตรวจ (ไม่ผ่านอัตโนมัติ)", async () => {
  const s = await setup();
  const r = await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("006", "006TESTREF0000123")));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(orderRow(s.id).status, "slip_review");
  assert.equal(orderRow(s.id).paid_at, null);
});

test("ลูกค้าที่ถูกตั้งธง → รอร้านตรวจ แม้สลิปผ่านครบ", async () => {
  const s = await setup({ flagged: true });
  await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "B2"))));
  assert.equal(orderRow(s.id).status, "slip_review");
});

test("สลิปเก่า (วันที่ไม่ตรง) → บล็อก ไม่แนบ", async () => {
  const s = await setup();
  const r = await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t - 3 * 86400), "C3"))));
  assert.equal(r.status, 422);
  assert.equal(r.json.code, "slip_date_mismatch");
  assert.equal(orderRow(s.id).status, "pending_payment");
});

test("สลิปซ้ำกับออเดอร์อื่น → บล็อก", async () => {
  const s = await setup();
  const qr = slipPayload("014", scbRef(bkkDate(s.t), "D4"));
  assert.equal((await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(qr))).status, 200);
  const id2 = `o${++orderN}`;
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES (?, ?, 's1', ?, 'pickup', 'pending_payment', 5000, 5000, 'x', ?, ?, ?)`
    )
    .run(id2, `A${orderN}`, s.cust.id, s.t + 900, s.t, s.t);
  const r = await req("POST", `/api/orders/${id2}/slip`, s.cust.token, slipForm(qr));
  assert.equal(r.status, 409);
});

test("ร้านกด เงินไม่เข้า กับออเดอร์ที่ผ่านอัตโนมัติ (รับแล้ว) → ยกเลิก + เปิดเรื่องให้แอดมิน ไม่คืนเงิน", async () => {
  const s = await setup();
  await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "E5"))));
  await req("POST", `/api/shop/orders/${s.id}/confirm-payment`, s.shop.token);
  assert.equal(orderRow(s.id).status, "preparing");
  const r = await req("POST", `/api/shop/orders/${s.id}/reject`, s.shop.token, JSON.stringify({ not_paid: true }), true);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(orderRow(s.id).status, "rejected");
  const d = raw.prepare("SELECT kind FROM disputes WHERE order_id = ?").get(s.id) as { kind: string } | undefined;
  assert.equal(d?.kind, "payment_not_received");
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM refunds WHERE order_id = ?").get(s.id)!.n, 0);
});

test("ออเดอร์ที่ร้านยืนยันเอง (ไม่ใช่อัตโนมัติ) กด เงินไม่เข้า ตอนกำลังทำ → ไม่ใช่ทางนี้ (เป็นการปฏิเสธ+คืนเงิน)", async () => {
  const s = await setup();
  await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("006", "006TESTREF0000999")));
  await req("POST", `/api/shop/orders/${s.id}/confirm-payment`, s.shop.token);
  assert.equal(orderRow(s.id).status, "preparing");
  await req("POST", `/api/shop/orders/${s.id}/reject`, s.shop.token, JSON.stringify({ not_paid: true }), true);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM disputes WHERE order_id = ?").get(s.id)!.n, 0);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM refunds WHERE order_id = ?").get(s.id)!.n, 1);
});

test("รูปบอกชื่อผู้รับอื่น → ไม่ผ่านอัตโนมัติ ร้านเห็นเหตุผล ลูกค้าไม่เห็น", async () => {
  slipExtra = { to: "นาย วิชัย มั่งมี" };
  const s = await setup();
  raw.prepare("UPDATE shops SET promptpay_name = 'สมชาย ใจดี'").run();
  const r = await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "X1"))));
  assert.equal(r.status, 200, "ต้องไม่ปฏิเสธสลิป");
  assert.equal((r.json.check as Record<string, unknown>).cross, undefined);
  const check = JSON.parse(orderRow(s.id).slip_check);
  assert.deepEqual(check.cross, { ref: null, payee: "mismatch", time: "match" });
  assert.equal(check.auto_passed, undefined);
  assert.equal(check.verdict, "warn");
  assert.ok(!orderRow(s.id).slip_check.includes("วิชัย"), "ห้ามเก็บชื่อที่อ่านได้");
  const mine = await req("GET", `/api/orders/${s.id}`, s.cust.token);
  assert.equal((mine.json.order as { slip_check: Record<string, unknown> }).slip_check.cross, undefined);
  const shop = await req("GET", "/api/shop/orders", s.shop.token);
  assert.equal((shop.json.orders as { slip_check: { cross: { payee: string } } }[])[0].slip_check.cross.payee, "mismatch");
});

test("ข้อมูลในรูปตรงทุกข้อ → ผ่านอัตโนมัติ", async () => {
  const s = await setup();
  const ref = scbRef(bkkDate(s.t), "OK");
  const hm = new Date((s.t + 7 * 3600) * 1000).toISOString();
  slipExtra = { to: "นาย ทดสอบ ใ***", ref, date: hm.slice(0, 10), time: hm.slice(11, 16) };
  await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", ref)));
  const check = JSON.parse(orderRow(s.id).slip_check);
  assert.deepEqual(check.cross, { ref: "match", payee: "match", time: "match" });
  assert.equal(check.auto_passed, true);
});

test("เครื่องลูกค้าอ่านสลิปมาให้แล้ว → ไม่เรียก AI และใช้ยอดจากข้อความนั้น", async () => {
  const s = await setup();
  const ref = scbRef(bkkDate(s.t), "DV");
  const form = slipForm(slipPayload("014", ref));
  const when = printed(0);
  form.append("text", `โอนเงินสำเร็จ\n${when.date} ${when.time}\nรหัสอ้างอิง: ${ref}\nไปยัง\nนาย ทดสอบ ใ***\nจำนวนเงิน 50.00\nค่าธรรมเนียม 0.00`);
  await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, form);
  const check = JSON.parse(orderRow(s.id).slip_check);
  assert.equal(aiRuns, 0);
  assert.equal(check.amount_read, 5000);
  assert.deepEqual(check.cross, { ref: "match", payee: "match", time: "match" });
  assert.equal(check.auto_passed, true);
});

test("ข้อความสั้นเกิน (อ่านไม่ออก) → อ่านด้วยวิธีเดิม", async () => {
  const s = await setup();
  const form = slipForm(slipPayload("014", scbRef(bkkDate(s.t), "SH")));
  form.append("text", "??");
  await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, form);
  assert.equal(aiRuns, 1);
});

/** ให้ออเดอร์สั่งไว้เมื่อ N นาทีก่อน QR อายุ 10 นาที */
const orderedAgo = (id: string, min: number) => {
  const t = Math.floor(Date.now() / 1000) - min * 60;
  raw.prepare("UPDATE orders SET created_at = ?, qr_expires_at = ? WHERE id = ?").run(t, t + 600, id);
  return t;
};

test("โอนและแนบช้ากว่าอายุ QR แต่เวลายังใกล้กับตอนสั่ง → ผ่าน ไม่เตือนร้าน", async () => {
  const s = await setup();
  const t = orderedAgo(s.id, 25);
  slipAgo = 5 * 60; // โอนนาทีที่ 20
  const r = await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(t), "L1"))));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal((r.json.check as Record<string, unknown>).transfer, undefined);
  const check = JSON.parse(orderRow(s.id).slip_check);
  assert.equal(check.transfer.state, "ok");
  assert.equal(check.transfer.ordered, t);
  assert.deepEqual(check.reasons, []);
  assert.equal(check.verdict, "pass");
  assert.equal(check.auto_passed, true);
  const mine = await req("GET", `/api/orders/${s.id}`, s.cust.token);
  assert.equal((mine.json.order as { slip_check: Record<string, unknown> }).slip_check.transfer, undefined);
});

test("โอนก่อนสั่ง (สลิปเก่าวันเดียวกัน) → ไม่ผ่านอัตโนมัติ", async () => {
  const s = await setup();
  slipAgo = 20 * 60;
  await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "L2"))));
  const check = JSON.parse(orderRow(s.id).slip_check);
  assert.equal(check.transfer.state, "far");
  assert.equal(check.auto_passed, undefined);
});

test("อ่านเวลาโอนไม่ได้ → รอร้านตรวจ ไม่ขึ้นว่าข้อมูลขัดกัน", async () => {
  const s = await setup();
  slipAgo = null;
  await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "L3"))));
  const check = JSON.parse(orderRow(s.id).slip_check);
  assert.equal(check.transfer.state, "unread");
  assert.equal(check.cross.time, null);
  assert.equal(check.verdict, "warn");
  assert.equal(check.auto_passed, undefined);
});

test("แอปส่ง QR คนละใบกับในรูป → ให้แนบใหม่ก่อน ส่งซ้ำจึงให้ร้านตรวจ และกันซ้ำด้วยเลขในรูป", async () => {
  const s = await setup();
  const real = slipPayload("014", scbRef(bkkDate(s.t), "RR"));
  const send = () => req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "FK")), real));
  // ครั้งแรกตีกลับให้แนบใหม่ · แนบใบเดิมซ้ำ = ส่งให้ร้านตรวจ
  assert.equal((await send()).json.code, "slip_refused");
  const r = await send();
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal((r.json.check as Record<string, unknown>).image_qr, undefined);
  const check = JSON.parse(orderRow(s.id).slip_check);
  assert.equal(check.cross.ref, "mismatch");
  assert.equal(check.verdict, "warn");
  assert.equal(check.auto_passed, undefined);
  const mine = await req("GET", `/api/orders/${s.id}`, s.cust.token);
  assert.equal((mine.json.order as { slip_check: Record<string, unknown> }).slip_check.image_qr, undefined);
  // เปลี่ยนเลขที่แอปส่งแล้วใช้รูปเดิมกับอีกออเดอร์
  raw
    .prepare(
      "INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES ('again', 'AG', 's1', ?, 'pickup', 'pending_payment', 5000, 5000, 'x', ?, ?, ?)"
    )
    .run(s.cust.id, s.t + 900, s.t, s.t);
  assert.equal((await req("POST", "/api/orders/again/slip", s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "F2")), real))).status, 409);
});

test("เซิร์ฟเวอร์อ่าน QR ในรูปไม่ออก → ยังส่งได้ แต่ไม่ผ่านอัตโนมัติ", async () => {
  const s = await setup();
  const r = await req("POST", `/api/orders/${s.id}/slip`, s.cust.token, slipForm(slipPayload("014", scbRef(bkkDate(s.t), "UN")), null));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(JSON.parse(orderRow(s.id).slip_check).auto_passed, undefined);
});

test("เติม Token: ยอดบนสลิปต้องตรงจึงเติมเอง · โอน 1 บาทแล้วเติม 1,000 ไม่ได้", async () => {
  const s = await setup();
  const send = async (id: string, tail: string, baht: string | null, real?: string | null) => {
    raw
      .prepare(
        "INSERT INTO token_topups (id, shop_id, amount, pay, bonus, qr_payload, status, created_at) VALUES (?, 's1', 1000, 900, 0, 'x', 'awaiting_slip', ?)"
      )
      .run(id, s.t);
    const ref = scbRef(bkkDate(s.t), tail);
    const form = real === undefined ? slipForm(slipPayload("014", ref)) : slipForm(slipPayload("014", ref), real);
    const when = printed(0);
    if (baht) form.append("text", `โอนเงินสำเร็จ\n${when.date} ${when.time}\nรหัสอ้างอิง: ${ref}\nจำนวนเงิน ${baht}\nค่าธรรมเนียม 0.00`);
    const r = await req("POST", `/api/shop/tokens/topups/${id}/slip`, s.shop.token, form);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal((r.json.check as Record<string, unknown>).cross, undefined);
    return (raw.prepare("SELECT status FROM token_topups WHERE id = ?").get(id) as { status: string }).status;
  };
  assert.equal(await send("t1", "T1", "1.00"), "pending");
  assert.equal(await send("t2", "T2", null), "pending", "อ่านยอดไม่ได้ = แอดมินตรวจ");
  assert.equal(await send("t3", "T3", "900.00", null), "pending", "อ่าน QR ในรูปไม่ออก = แอดมินตรวจ");
  assert.equal(await send("t4", "T4", "900.00"), "approved");
});
