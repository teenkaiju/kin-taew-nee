/** ถามธนาคารผ่าน SlipXPay: เทียบผู้รับ ยอด เวลา · ใช้ไม่ได้ค่อยใช้ระบบเรา (ข้อมูลสมมติทั้งหมด) */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { fakeSlipReader } from "./helpers/slip-reader.ts";
import worker from "../../worker/index.ts";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { bkkDate } from "../../shared/slip.ts";
import { recheck } from "../../worker/services/slip-recheck.ts";
import { refundDue } from "../../worker/services/refund-due.ts";
import { forgetPayees, learnPayee, slipStats } from "../../worker/services/slip-memory.ts";
import { checkBankSlip, holderMark, proxyMark } from "../../shared/slip-bank.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
const NOW = Math.floor(Date.now() / 1000);
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
let token = "";
let inImage: string | null = null;
/** ตั้งไว้เมื่ออยากให้ QR ในรูปต่างจากที่แอปส่ง */
let shownInImage: string | null = null;
let n = 0;
const pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p.catch(() => {})), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const realFetch = globalThis.fetch;
/** คำตอบของบริการ และสิ่งที่เราส่งไป */
let reply: () => Response | Promise<Response>;
let sent: { body: string; key: string | null }[] = [];

const payload = (r: string) => {
  const body = tlv("00", tlv("00", "000001") + tlv("01", "014") + tlv("02", r)) + tlv("51", "TH") + "9104";
  return body + crc16(body);
};
const ref = (tail: string) => bkkDate(NOW).replace(/-/g, "") + tail.padEnd(17, "x").slice(0, 17);
const bank = (r: string, over: Record<string, unknown> = {}, to: Record<string, unknown> = {}) =>
  Response.json({
    success: true,
    data: {
      status: "verified",
      duplicate: false,
      slip: {
        transactionRef: r,
        amount: 100,
        transactionAt: new Date(NOW * 1000).toISOString(),
        sender: { name: "นาย ผู้โอน ล", account: "xxx-x-x9999-x" },
        receiver: { name: "นาย ทดสอบ ร", account: "xxx-x-x1234-x", proxyType: "MSISDN", proxyId: "xxx-xxx-1111", ...to },
        ...over,
      },
    },
  });
const fail = (status: number, code: string) => Response.json({ success: false, error: { code } }, { status });

async function call(path: string, body?: BodyInit, json = false) {
  const headers: Record<string, string> = { "X-Client": "app", "CF-Connecting-IP": `10.7.0.${++n}` };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers["Content-Type"] = "application/json";
  const res = await worker.fetch(new Request(ORIGIN + path, { method: "POST", headers, body }) as never, env as never, ctx);
  const out = (await res.json().catch(() => ({}))) as any;
  await Promise.all(pending.splice(0));
  return { status: res.status, json: out };
}
function form(r: string, text = "โอนเงินสำเร็จ\nจำนวนเงิน 100.00 บาท\nค่าธรรมเนียม 0.00", code = payload(r)) {
  inImage = code;
  const f = new FormData();
  f.append("file", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ++n])], "s.png", { type: "image/png" }));
  f.append("qr", code);
  f.append("text", text);
  return f;
}
const printed = () => {
  const s = new Date((NOW + 7 * 3600) * 1000).toISOString();
  const [y, m, d] = s.slice(0, 10).split("-");
  return `โอนเงินสำเร็จ\n${d}/${m}/${y} ${s.slice(11, 16)}\nจำนวนเงิน 100.00 บาท\nค่าธรรมเนียม 0.00`;
};
const balance = () => (raw.prepare("SELECT token_balance AS b FROM shops WHERE id = 's1'").get() as { b: number }).b;
const check = () => JSON.parse((raw.prepare("SELECT check_result AS c FROM token_topups ORDER BY rowid DESC LIMIT 1").get() as { c: string }).c);
async function topup(f: FormData) {
  const t = await call("/api/shop/tokens/topups", JSON.stringify({ amount: 100 }), true);
  assert.equal(t.status, 200, JSON.stringify(t.json));
  return call(`/api/shop/tokens/topups/${t.json.id}/slip`, f);
}

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  sent = [];
  shownInImage = null;
  token = "";
  const files = new Map<string, ArrayBuffer>();
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    DEV_LOGIN: "true",
    ASSETS: { fetch: async () => new Response("asset") },
    SLIPS: { put: async (k: string, v: ArrayBuffer) => void files.set(k, v), get: async () => null },
    SLIP_QR: fakeSlipReader(() => shownInImage ?? inImage),
    SLIPXPAY_API_KEY: "test-key",
  };
  globalThis.fetch = (async (u: string, o: RequestInit) => {
    assert.match(String(u), /^https:\/\/api\.slipxpay\.com\//);
    sent.push({ body: String(o.body), key: new Headers(o.headers).get("X-API-Key") });
    return reply();
  }) as typeof fetch;
  const l = await call("/api/auth/dev", JSON.stringify({ email: `shop${n}@example.com`, name: "ทดสอบ", device_name: "t", platform: "android" }), true);
  token = l.json.access_token;
  const u = raw.prepare("SELECT id FROM users LIMIT 1").get() as { id: string };
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', ?, 'ร้านทดสอบ', '0800000000', 'ทดสอบ', 'approved', ?)"
    )
    .run(u.id, NOW);
  raw
    .prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('topup_promptpay_id', '0811111111'), ('topup_promptpay_name', 'นาย ทดสอบ ระบบดี')")
    .run();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("เลขพร้อมเพย์ที่ปิดบางหลัก", () => {
  assert.equal(proxyMark("xxx-xxx-5678", "0812345678"), "match");
  assert.equal(proxyMark("0066812345678", "0812345678"), "match");
  assert.equal(proxyMark("xxx-xxx-5679", "0812345678"), "mismatch");
  assert.equal(proxyMark("xxxxxxx678", "0812345678"), null);
  assert.equal(proxyMark("5678", "0812345678"), null);
  assert.equal(proxyMark("x-xxxx-xxxx1-23-4", "1100000001234"), "match");
  assert.equal(proxyMark(null, "0812345678"), null);
});

test("ชื่อผู้รับจากธนาคาร: ชื่อต้นตรงอย่างเดียวยังไม่พอ", () => {
  assert.equal(holderMark("นาย สมชาย ใ", "นาย สมชาย ใจดี"), "match");
  assert.equal(holderMark("นาย สมชาย ร***", "สมชาย ใจดี"), "mismatch");
  assert.equal(holderMark("นาย สมชาย", "สมชาย ใจดี"), null);
  assert.equal(holderMark("นาย สมชัย ใ", "สมชาย ใจดี"), "mismatch");
  assert.equal(holderMark("MR. SOMCHAI J", "สมชาย ใจดี"), null);
  assert.equal(holderMark("MR. SOMCHAI J", "Somchai Jaidee"), "match");
});

test("เลขอ้างอิงที่ธนาคารตอบไม่ตรงทุกตัว: ไม่ผ่านเอง (กันแปลงตัวเล็กใหญ่ใช้ซ้ำ)", () => {
  const want = { ref: "abc123", amount: 100, from: 0, to: 10, promptpay: "0811111111", name: "x" };
  const s = { ref: "ABC123", amount: 100, at: 5, to: { name: null, proxy: "xxx-xxx-1111" } };
  assert.equal(checkBankSlip(s, want).state, "unsure");
  assert.equal(checkBankSlip({ ...s, ref: "abc123" }, want).state, "ok");
  assert.equal(checkBankSlip({ ...s, ref: "abc123", at: null }, want).state, "unsure");
});

test("ธนาคารยืนยันครบ: Token เข้าเองแม้อ่านตัวหนังสือบนรูปไม่ได้ · ส่งแค่ QR และไม่เก็บชื่อผู้โอน", async () => {
  reply = () => bank(ref("A1"));
  const r = await topup(form(ref("A1"), ""));
  assert.equal(r.json.approved, true, JSON.stringify(check()));
  assert.equal(r.json.check.bank, undefined);
  assert.equal(balance(), 100);
  assert.deepEqual(sent, [{ body: JSON.stringify({ qr: payload(ref("A1")) }), key: "test-key" }]);
  assert.equal(JSON.stringify(check()).includes("ผู้โอน"), false);
});

test("แต่งยอดในรูปเป็น 100 แต่โอนจริง 1 บาท: ไม่เข้า", async () => {
  reply = () => bank(ref("B1"), { amount: 1 });
  const r = await topup(form(ref("B1"), printed()));
  assert.equal(r.json.approved, undefined);
  assert.equal(balance(), 0);
  assert.equal(check().bank.state, "bad");
  assert.equal(check().bank.amount, 100);
});

test("โอนเข้าบัญชีอื่น หรือสลิปเก่า: ไม่เข้า", async () => {
  reply = () => bank(ref("C1"), {}, { proxyId: "xxx-xxx-2222" });
  await topup(form(ref("C1"), printed()));
  assert.equal(check().bank.payee, "mismatch");
  reply = () => bank(ref("C2"), { transactionAt: new Date((NOW - 3600) * 1000).toISOString() });
  await topup(form(ref("C2"), printed()));
  assert.equal(check().bank.time, "mismatch");
  assert.equal(balance(), 0);
});

test("ไม่พบรายการ หรือบริการไม่รับ QR ใบนี้: ไม่ใช้ระบบสำรอง", async () => {
  const say = [
    () => Response.json({ success: true, data: { status: "not_found", slip: null } }),
    () => Response.json({ success: true, data: { status: "invalid_qr", slip: null } }),
    () => fail(400, "VALIDATION_FAILED"),
  ];
  for (const [i, f] of say.entries()) {
    reply = f;
    await topup(form(ref(`D${i}`), printed()));
    assert.equal(check().bank.state, "not_found");
  }
  assert.equal(balance(), 0);
});

test("บริการล่ม เครดิตหมด หรือไม่ตอบ: ใช้ระบบของเรา และแจ้งแอดมินวันละครั้ง", async () => {
  raw.prepare("INSERT INTO users (id, email, role, created_at) VALUES ('ad', 'admin@example.com', 'admin', ?)").run(NOW);
  const say = [
    () => fail(503, "VERIFICATION_UNAVAILABLE"),
    () => fail(402, "INSUFFICIENT_CREDITS"),
    () => fail(402, "INSUFFICIENT_CREDITS"),
    () => Promise.reject(new Error("timeout")),
  ];
  for (const [i, f] of say.entries()) {
    reply = f;
    const r = await topup(form(ref(`E${i}`), printed()));
    assert.equal(r.json.approved, true, JSON.stringify(check()));
    assert.equal(check().bank.state, "off");
  }
  assert.equal(balance(), 400);
  const told = raw.prepare("SELECT value FROM platform_settings WHERE key = 'slip_bank_alert_day'").get() as { value: string };
  assert.equal(told.value, bkkDate(NOW));
  // ระบบของเรายังกันยอดไม่ตรงเหมือนเดิม
  reply = say[0];
  await topup(form(ref("E9"), printed().replace("100.00", "10.00")));
  assert.equal(balance(), 400);
});

test("สลิปทรูมันนี่: แอดมินตรวจ ไม่ถามบริการ", async () => {
  const d = bkkDate(NOW).split("-").reverse().join("");
  const body = tlv("00", tlv("00", "01") + tlv("01", "01") + tlv("02", "P2P") + tlv("03", "50012345678901") + tlv("04", d)) + tlv("51", "TH") + "9104";
  await topup(form("", printed(), body + crc16(body).toLowerCase()));
  assert.equal(check().bank.state, "unsupported");
  assert.equal(sent.length, 0);
  assert.equal(balance(), 0);
});

test("ไม่ตั้งกุญแจ: ทำงานแบบเดิม ไม่ติดต่อบริการ", async () => {
  delete env.SLIPXPAY_API_KEY;
  const r = await topup(form(ref("F1"), printed()));
  assert.equal(r.json.approved, true, JSON.stringify(check()));
  assert.equal(check().bank, undefined);
  assert.equal(sent.length, 0);
});

// ---------- สลิปที่ลูกค้าโอนให้ร้าน ----------
async function shopOn(on = true) {
  raw.prepare("UPDATE shops SET promptpay_id = '0822222222', promptpay_name = 'นาย แม่ค้า ขายดี', slip_bank = ?").run(on ? 1 : 0);
}
let orders = 0;
/** ลูกค้าอีกคนสั่ง 50 บาทแล้วแนบสลิป · คืนคำตอบที่ลูกค้าเห็นและผลที่เก็บไว้ */
async function order(r: string, text = "โอนเงินสำเร็จ\nจำนวนเงิน 50.00 บาท", code?: string) {
  const shopToken = token;
  token = "";
  const l = await call("/api/auth/dev", JSON.stringify({ email: "cust@example.com", name: "ลูกค้า", device_name: "t", platform: "android" }), true);
  token = l.json.access_token;
  const u = raw.prepare("SELECT id FROM users WHERE email = 'cust@example.com'").get() as { id: string };
  const id = `o${++orders}`;
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES (?, ?, 's1', ?, 'pickup', 'pending_payment', 5000, 5000, 'x', ?, ?, ?)`
    )
    .run(id, `B${orders}`, u.id, NOW + 900, NOW, NOW);
  const f = () => form(r, text, code ?? payload(r));
  const first = await call(`/api/orders/${id}/slip`, f());
  // ตีกลับ: ออเดอร์ต้องยังไม่เข้าร้าน แล้วลูกค้าแนบใบเดิมซ้ำเพื่อให้ร้านตรวจ
  const refused = first.json.code === "slip_refused";
  if (refused)
    assert.deepEqual({ ...(raw.prepare("SELECT status, slip_key FROM orders WHERE id = ?").get(id) as object) }, { status: "pending_payment", slip_key: null });
  const res = refused ? await call(`/api/orders/${id}/slip`, f()) : first;
  token = shopToken;
  const row = raw.prepare("SELECT slip_check, status FROM orders WHERE id = ?").get(id) as { slip_check: string; status: string };
  return { id, refused, res, status: row.status, check: JSON.parse(row.slip_check) };
}
const toShop = { name: "นาย แม่ค้า ข", proxyId: "xxx-xxx-2222" };
const used = () => (raw.prepare("SELECT slip_bank_used AS n FROM shops").get() as { n: number }).n;

test("ออเดอร์: ร้านไม่ได้เปิด ไม่ส่งข้อมูลออกไป", async () => {
  await shopOn(false);
  const o = await order(ref("O1"));
  assert.equal(sent.length, 0);
  assert.equal(o.check.bank, undefined);
});

test("ออเดอร์: ธนาคารยืนยัน ติดป้ายผ่านแม้อ่านรูปไม่ได้ ร้านยังต้องกดรับเอง และลูกค้าไม่เห็นผลธนาคาร", async () => {
  await shopOn();
  reply = () => bank(ref("O2"), { amount: 50 }, toShop);
  const o = await order(ref("O2"), "อ่านไม่ออกเลยสักตัว ไม่มียอดเงิน");
  assert.equal(o.res.json.check.auto_passed, true, JSON.stringify(o.check));
  assert.equal(o.res.json.check.bank, undefined);
  assert.equal(o.status, "slip_review");
  assert.deepEqual([o.check.verdict, o.check.amount_read, o.check.amount_match, o.check.transfer.state], ["pass", 5000, true, "ok"]);
  assert.equal(used(), 1);
});

test("ออเดอร์: รูปเขียน 50 แต่โอนจริง 5 บาท ช่องเดิมต้องขึ้นยอดจริง (แอปรุ่นเก่าเห็นด้วย)", async () => {
  await shopOn();
  reply = () => bank(ref("O3"), { amount: 5 }, toShop);
  const o = await order(ref("O3"));
  assert.deepEqual([o.check.amount_read, o.check.amount_match, o.check.verdict, o.check.auto_passed], [500, false, "warn", undefined]);
});

test("ออเดอร์: เงินเข้าบัญชีร้านอื่น หรือธนาคารไม่พบ ต้องเปิดดูสลิปก่อน", async () => {
  await shopOn();
  reply = () => bank(ref("O4"), { amount: 50 }, { name: "นาย คนอื่น ก", proxyId: "xxx-xxx-3333" });
  const a = await order(ref("O4"));
  assert.equal(a.refused, true);
  assert.deepEqual([a.check.cross.payee, a.check.verdict, a.check.auto_passed], ["mismatch", "warn", undefined]);
  reply = () => Response.json({ success: true, data: { status: "not_found", slip: null } });
  const b = await order(ref("O5"), printed().replace("100.00", "50.00"));
  assert.deepEqual([b.check.bank.state, b.check.verdict, b.check.auto_passed], ["not_found", "warn", undefined]);
  // ไม่พบรายการ บริการไม่คิดเงิน จึงไม่นับ
  assert.equal(used(), 2);
});

test("ตีกลับแล้วแนบใบที่ถูก: ผ่านเอง · ใบที่ตีกลับยังใช้กับออเดอร์ของมันได้", async () => {
  await shopOn();
  const shopToken = token;
  reply = () => bank(ref("W1"), { amount: 50 }, { name: "นาย คนอื่น ก", proxyId: "xxx-xxx-3333" });
  await order(ref("W0")); // สร้างลูกค้า
  const u = raw.prepare("SELECT id FROM users WHERE email = 'cust@example.com'").get() as { id: string };
  const add = (id: string) =>
    raw
      .prepare(
        `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at)
         VALUES (?, ?, 's1', ?, 'pickup', 'pending_payment', 5000, 5000, 'x', ?, ?, ?)`
      )
      .run(id, id.toUpperCase(), u.id, NOW + 900, NOW, NOW);
  add("wa");
  add("wb");
  token = (await call("/api/auth/dev", JSON.stringify({ email: "cust@example.com", name: "ลูกค้า", device_name: "t", platform: "android" }), true)).json
    .access_token;
  const no = await call("/api/orders/wa/slip", form(ref("W1")));
  assert.deepEqual([no.status, no.json.code], [422, "slip_refused"]);
  reply = () => bank(ref("W2"), { amount: 50 }, toShop);
  assert.equal((await call("/api/orders/wa/slip", form(ref("W2")))).json.check.auto_passed, true);
  // ใบที่ใช้ไปแล้วยังใช้ซ้ำไม่ได้ แต่ใบที่ถูกตีกลับไม่ถูกล็อก
  assert.equal((await call("/api/orders/wb/slip", form(ref("W2")))).status, 409);
  reply = () => bank(ref("W1"), { amount: 50 }, toShop);
  assert.equal((await call("/api/orders/wb/slip", form(ref("W1")))).json.check.auto_passed, true);
  token = shopToken;
});

test("ชื่อบัญชีไม่ตรง: เลขพร้อมเพย์ตรงก็ไม่ผ่านเอง ไม่ตีกลับลูกค้า และบอกเจ้าของร้านวันละครั้ง", async () => {
  await shopOn();
  const told = () => (raw.prepare("SELECT COUNT(*) AS n FROM notifications WHERE kind = 'payout_name'").get() as { n: number }).n;
  reply = () => bank(ref("N1"), { amount: 50 }, { name: "นาย คนละคน ข", proxyId: "xxx-xxx-2222" });
  const a = await order(ref("N1"));
  assert.equal(a.refused, false, "เงินเข้าร้านแล้ว ไม่ให้ลูกค้าโอนใหม่");
  assert.deepEqual([a.check.bank.state, a.check.bank.payee, a.check.bank.name], ["unsure", "match", "mismatch"]);
  assert.deepEqual([a.check.verdict, a.check.auto_passed, a.check.cross.payee], ["warn", undefined, "mismatch"]);
  reply = () => bank(ref("N2"), { amount: 50 }, { name: "นาย คนละคน ข", proxyId: "xxx-xxx-2222" });
  await order(ref("N2"));
  assert.equal(told(), 1);
  // ชื่อภาษาอังกฤษเทียบกับชื่อไทยไม่ได้ ใช้เลขพร้อมเพย์ตัดสิน
  reply = () => bank(ref("N3"), { amount: 50 }, { name: "MR. MAEKHA K", proxyId: "xxx-xxx-2222" });
  assert.equal((await order(ref("N3"))).check.auto_passed, true);
  // แก้ชื่อให้ตรงแล้วผ่านเอง
  raw.prepare("UPDATE shops SET promptpay_name = 'นาย คนละคน ขยัน'").run();
  reply = () => bank(ref("N4"), { amount: 50 }, { name: "นาย คนละคน ข", proxyId: "xxx-xxx-2222" });
  assert.equal((await order(ref("N4"))).check.auto_passed, true);
});

test("เติม Token: ชื่อบัญชีแพลตฟอร์มไม่ตรง ไม่เข้าเอง", async () => {
  raw.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('topup_promptpay_name', 'นางสาว อื่น คนอื่น')").run();
  reply = () => bank(ref("N5"));
  await topup(form(ref("N5")));
  assert.deepEqual([check().bank.payee, check().bank.name, balance()], ["match", "mismatch", 0]);
});

test("ออเดอร์: QR ในรูปไม่ใช่ใบที่ส่งมา ไม่ผ่าน และไม่ส่งไปถามธนาคาร", async () => {
  await shopOn();
  reply = () => bank(ref("O6"), { amount: 50 }, toShop);
  shownInImage = payload(ref("O6"));
  const o = await order(ref("O7"));
  assert.deepEqual([o.check.image_qr, o.check.verdict, o.check.auto_passed], ["mismatch", "warn", undefined]);
  assert.equal(sent.length, 0, "ด่านของเราไม่ผ่านแล้ว ไม่เสียเครดิตถามธนาคาร");
});

test("ออเดอร์: ครบจำนวนของเดือน ใช้ระบบเดิม เดือนใหม่เริ่มนับใหม่", async () => {
  await shopOn();
  raw.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('slip_bank_cap', '1')").run();
  reply = () => bank(ref("P1"), { amount: 50 }, toShop);
  await order(ref("P1"));
  const o = await order(ref("P2"), printed().replace("100.00", "50.00"));
  assert.equal(sent.length, 1);
  assert.equal(o.check.bank, undefined);
  assert.equal(o.check.auto_passed, true);
  raw.prepare("UPDATE shops SET slip_bank_month = '2020-01'").run();
  reply = () => bank(ref("P3"), { amount: 50 }, toShop);
  await order(ref("P3"));
  assert.equal(sent.length, 2);
  assert.equal(used(), 1);
});

test("ออเดอร์: บริการล่ม ใช้ระบบเดิม และไม่นับจำนวน", async () => {
  await shopOn();
  reply = () => fail(503, "VERIFICATION_UNAVAILABLE");
  const o = await order(ref("Q1"), printed().replace("100.00", "50.00"));
  assert.deepEqual([o.check.bank.state, o.check.auto_passed], ["off", true]);
  assert.equal(used(), 0);
});

test("สวิตช์ของร้าน: เปิดปิดได้ และเปิดไม่ได้เมื่อแอดมินตั้ง 0", async () => {
  const on = await call("/api/shop/slip-bank", JSON.stringify({ on: true }), true);
  assert.deepEqual(on.json, { available: true, on: true, used: 0, cap: 300 });
  assert.equal((await call("/api/shop/slip-bank", JSON.stringify({ on: false }), true)).json.on, false);
  raw.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('slip_bank_cap', '0')").run();
  assert.equal((await call("/api/shop/slip-bank", JSON.stringify({ on: true }), true)).status, 409);
});

// ---------- ตรวจซ้ำ โอนขาด จำบัญชี คืนเงิน และสถิติ ----------
const NOT_FOUND = () => Response.json({ success: true, data: { status: "not_found", slip: null } });
const lastOrder = () => raw.prepare("SELECT * FROM orders ORDER BY rowid DESC LIMIT 1").get() as any;
const orderCheck = () => JSON.parse(lastOrder().slip_check);
async function asCustomer<T>(f: () => Promise<T>) {
  const keep = token;
  token = "";
  const l = await call("/api/auth/dev", JSON.stringify({ email: "cust@example.com", name: "ลูกค้า", device_name: "t", platform: "android" }), true);
  token = l.json.access_token;
  const r = await f();
  token = keep;
  return r;
}

test("ตรวจซ้ำ: ครั้งแรกไม่พบ ตั้งงานไว้ แล้วพบทีหลัง ติดป้ายผ่าน", async () => {
  await shopOn();
  const jobs: any[] = [];
  env.SLIP_QR = { idFromName: (s: string) => s, get: () => ({ read: async () => inImage, later: async (j: any) => void jobs.push(j) }) };
  reply = NOT_FOUND;
  await order(ref("R1"));
  assert.deepEqual([jobs.length, jobs[0].kind, orderCheck().bank.state], [1, "order", "not_found"]);
  assert.equal(await recheck(env as never, jobs[0]), "again");
  reply = () => bank(ref("R1"), { amount: 50 }, toShop);
  assert.equal(await recheck(env as never, jobs[0]), "done");
  assert.deepEqual([orderCheck().bank.state, orderCheck().auto_passed, orderCheck().verdict], ["ok", true, "pass"]);
  // ร้านรับไปแล้ว หรือลูกค้าแนบใบใหม่: ไม่แตะ
  raw.prepare("UPDATE orders SET slip_key = 'x'").run();
  const n0 = sent.length;
  assert.equal(await recheck(env as never, jobs[0]), "done");
  assert.equal(sent.length, n0);
});

test("ตรวจซ้ำ: เติม Token เข้าเองเมื่อธนาคารพบทีหลัง และเข้าครั้งเดียว", async () => {
  const jobs: any[] = [];
  env.SLIP_QR = { idFromName: (s: string) => s, get: () => ({ read: async () => inImage, later: async (j: any) => void jobs.push(j) }) };
  reply = NOT_FOUND;
  await topup(form(ref("R2")));
  assert.equal(balance(), 0);
  reply = () => bank(ref("R2"));
  assert.equal(await recheck(env as never, jobs[0]), "done");
  assert.equal(await recheck(env as never, jobs[0]), "done");
  assert.equal(balance(), 100);
});

test("ร้านกดตรวจอีกครั้ง: ได้ผลใหม่ · ร้านที่ไม่ได้เปิดกดไม่ได้", async () => {
  await shopOn();
  reply = NOT_FOUND;
  await order(ref("R3"));
  const path = `/api/shop/orders/${lastOrder().id}/recheck-slip`;
  assert.deepEqual((await call(path)).json, { ok: true, found: false });
  reply = () => bank(ref("R3"), { amount: 50 }, toShop);
  assert.deepEqual((await call(path)).json, { ok: true, found: true });
  assert.equal(orderCheck().auto_passed, true);
  await shopOn(false);
  assert.equal((await call(path)).status, 409);
});

test("โอนขาด: จ่ายส่วนที่เหลือ ใช้สลิปเดิมซ้ำไม่ได้ ครบแล้วติดป้ายผ่าน", async () => {
  await shopOn();
  reply = () => bank(ref("S1"), { amount: 20 }, toShop);
  const o = await order(ref("S1"));
  assert.deepEqual(o.check.rest, { paid: 2000, due: 3000 });
  const id = lastOrder().id;
  await asCustomer(async () => {
    const res = await worker.fetch(
      new Request(`${ORIGIN}/api/orders/${id}/rest-qr`, { headers: { Authorization: `Bearer ${token}`, "CF-Connecting-IP": "10.8.0.1" } }) as never,
      env as never,
      ctx
    );
    const q = (await res.json()) as any;
    assert.equal(q.amount, 3000);
    assert.match(q.payload, /540530\.00/);
    assert.equal((await call(`/api/orders/${id}/rest-slip`, form(ref("S1")))).status, 409);
    reply = NOT_FOUND;
    assert.deepEqual((await call(`/api/orders/${id}/rest-slip`, form(ref("S2")))).json, { ok: true, paid: false });
    assert.deepEqual([orderCheck().rest.state, orderCheck().auto_passed], ["not_found", undefined]);
    reply = () => bank(ref("S3"), { amount: 30 }, toShop);
    assert.deepEqual((await call(`/api/orders/${id}/rest-slip`, form(ref("S3")))).json, { ok: true, paid: true });
    assert.equal((await call(`/api/orders/${id}/rest-slip`, form(ref("S4")))).status, 409);
  });
  const c = orderCheck();
  assert.deepEqual([c.amount_read, c.amount_match, c.auto_passed, c.verdict, c.rest.state], [5000, true, true, "pass", "ok"]);
});

test("โอนขาดแล้วยกเลิก: คืนเท่าที่เข้าจริง · โอนผิดบัญชีไม่ให้จ่ายส่วนที่เหลือ", async () => {
  assert.equal(
    await refundDue(env as never, { id: "x", total: 5000, slip_check: JSON.stringify({ bank: { state: "bad", amount: 2000, payee: "match" } }) }),
    2000
  );
  assert.equal(
    await refundDue(env as never, { id: "x", total: 5000, slip_check: JSON.stringify({ bank: { state: "bad", amount: 2000, payee: "mismatch" } }) }),
    5000
  );
  assert.equal(await refundDue(env as never, { id: "x", total: 5000, slip_check: null }), 5000);
  await shopOn();
  reply = () => bank(ref("S5"), { amount: 20 }, { proxyId: "xxx-xxx-9999" });
  assert.equal((await order(ref("S5"))).check.rest, undefined);
});

test("จำบัญชีร้าน: ต้องร้านยืนยันจากลูกค้า 2 คน และลืมเมื่อเปลี่ยนพร้อมเพย์", async () => {
  await shopOn();
  const hidden = { name: "MISS MAEKHA K", proxyId: null, account: "xxx-x-x4321-x" };
  const c = { bank: { mark: "", payee: null, amount_ok: true, time: "match" } };
  reply = () => bank(ref("T1"), { amount: 50 }, hidden);
  const a = await order(ref("T1"));
  assert.deepEqual([a.check.bank.state, a.check.bank.payee], ["unsure", null]);
  assert.match(a.check.bank.mark, /^[0-9a-f]{32}$/);
  c.bank.mark = a.check.bank.mark;
  await call(`/api/shop/orders/${lastOrder().id}/confirm-payment`);
  // คนเดิมยืนยันซ้ำไม่นับ
  await learnPayee(env as never, "s1", c, lastOrder().customer_id);
  reply = () => bank(ref("T2"), { amount: 50 }, hidden);
  assert.equal((await order(ref("T2"))).check.bank.state, "unsure");
  await learnPayee(env as never, "s1", c, "another-customer");
  reply = () => bank(ref("T3"), { amount: 50 }, hidden);
  assert.equal((await order(ref("T3"))).check.bank.state, "ok");
  // บัญชีอื่นชื่อคล้ายกันไม่ผ่าน
  reply = () => bank(ref("T4"), { amount: 50 }, { ...hidden, account: "xxx-x-x4322-x" });
  assert.equal((await order(ref("T4"))).check.bank.state, "unsure");
  await forgetPayees(env as never, "s1");
  reply = () => bank(ref("T5"), { amount: 50 }, hidden);
  assert.equal((await order(ref("T5"))).check.bank.state, "unsure");
});

test("สลิปคืนเงิน: ใช้สลิปอื่นหรือโอนไม่ครบไม่ได้ · อ่าน QR ไม่ออกยังส่งได้", async () => {
  await shopOn();
  reply = () => bank(ref("U1"), { amount: 50 }, toShop);
  await order(ref("U1"));
  const id = lastOrder().id;
  raw
    .prepare(
      "INSERT INTO refunds (id, order_id, amount, reason, status, channel, account_no, account_name, created_at, updated_at) VALUES ('rf', ?, 5000, 'x', 'awaiting_transfer', 'promptpay', '0899998888', 'นาย ลูกค้า ใจดี', ?, ?)"
    )
    .run(id, NOW, NOW);
  const path = "/api/shop/refunds/rf/slip";
  const row = () => raw.prepare("SELECT status, slip_check FROM refunds").get() as { status: string; slip_check: string | null };
  // เอาสลิปที่ลูกค้าโอนมาใช้เป็นสลิปคืน
  assert.equal((await call(path, form(ref("U1")))).status, 409);
  const toCust = { name: "นาย ลูกค้า ใ", proxyId: "xxx-xxx-8888" };
  reply = () => bank(ref("U2"), { amount: 5 }, toCust);
  const short = await call(path, form(ref("U2")));
  assert.deepEqual([short.status, short.json.code, row().status], [422, "refund_short", "awaiting_transfer"]);
  reply = () => bank(ref("U3"), { amount: 50 }, toCust);
  assert.equal((await call(path, form(ref("U3")))).status, 200);
  assert.equal(row().status, "sent");
  assert.equal(JSON.parse(row().slip_check!).bank.state, "ok");
  raw.prepare("UPDATE refunds SET status = 'awaiting_transfer', slip_check = NULL").run();
  const blank = form(ref("U4"));
  blank.delete("qr");
  inImage = null;
  assert.equal((await call(path, blank)).status, 200);
  assert.deepEqual({ ...row() }, { status: "sent", slip_check: null });
});

test("สลิปผิดปกติ: โอนขาดเฉย ๆ ไม่นับ แต่งยอดนับ ครบ 3 แจ้งแอดมิน ไม่ตั้งธงเอง", async () => {
  await shopOn();
  raw.prepare("INSERT INTO users (id, email, role, created_at) VALUES ('ad', 'admin@example.com', 'admin', ?)").run(NOW);
  const strikes = () => (raw.prepare("SELECT COUNT(*) AS n FROM slip_strikes").get() as { n: number }).n;
  reply = () => bank(ref("V0"), { amount: 20 }, toShop);
  await order(ref("V0"), "โอนเงินสำเร็จ\nจำนวนเงิน 20.00 บาท");
  assert.equal(strikes(), 0);
  for (let i = 1; i <= 3; i++) {
    reply = () => bank(ref(`V${i}`), { amount: 5 }, toShop);
    await order(ref(`V${i}`));
  }
  assert.equal(strikes(), 3);
  const notes = raw.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = 'ad' AND kind = 'admin_problem'").get() as { n: number };
  assert.equal(notes.n, 1);
  assert.equal((raw.prepare("SELECT verify_mode AS v FROM users WHERE email = 'cust@example.com'").get() as { v: number }).v, 0);
});

test("เครดิตใกล้หมด: เตือนครั้งเดียวต่อวัน · สถิติไม่มียอดเงิน", async () => {
  raw.prepare("INSERT INTO users (id, email, role, created_at) VALUES ('ad', 'admin@example.com', 'admin', ?)").run(NOW);
  for (const [i, left] of [30, 20, 19].entries()) {
    reply = async () => {
      const j = (await bank(ref(`W${i}`)).json()) as any;
      j.data.balance = i ? { credits: left } : left;
      return Response.json(j);
    };
    await topup(form(ref(`W${i}`)));
  }
  const notes = raw.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = 'ad' AND kind = 'admin_quota'").get() as { n: number };
  assert.equal(notes.n, 1);
  const s = await slipStats(env as never);
  assert.equal(s.credits, 19);
  assert.deepEqual(
    s.rows.map((r) => ({ ...r })),
    [{ kind: "topup", result: "ok", n: 3 }]
  );
});
