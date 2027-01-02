/**
 * เติม Token และคืนเงิน เมื่อมีสองคำขอมาพร้อมกัน หรือมีคนเปลี่ยนรายการไประหว่างที่ระบบกำลังทำ
 * สำเร็จได้หนึ่ง ที่เหลือได้ 409 และไม่มีผลข้างเคียงซ้ำ (Token สมุดบัญชี เรื่องร้องเรียน แจ้งเตือน)
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { fakeSlipReader } from "./helpers/slip-reader.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { refreshRefund, type Refund } from "../../worker/services/refunds.ts";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { bkkDate } from "../../shared/slip.ts";

const site = (name: string) => `https://kin-taew-nee${name}.kintaewnee.workers.dev`;
const origins = { own: site("-shop"), cus: site(""), adm: site("-admin"), ad2: site("-admin") };
type Who = keyof typeof origins;
const sec = () => Math.floor(Date.now() / 1000);
const realFetch = globalThis.fetch;

let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
let files: Map<string, ArrayBuffer>;
/** ทำครั้งเดียว ตรงก่อนคำสั่งแรกที่ตรงกับ at = อีกคนกดเสร็จไปก่อน */
let meanwhile: { at: RegExp; run: () => void } | null = null;
let inImage = "";
let n = 0;

const one = (sql: string) => raw.prepare(sql).get() as any;
const count = (sql: string) => Number(one(`SELECT COUNT(*) AS n FROM ${sql}`).n);
const set = (sql: string) => raw.prepare(sql).run();
const refund = () => one("SELECT * FROM refunds");
const topup = (id = "tp") => one(`SELECT * FROM token_topups WHERE id = '${id}'`);
const balance = () => one("SELECT token_balance AS b FROM shops").b as number;
const ledger = () => Number(one("SELECT COALESCE(SUM(delta), 0) AS s FROM token_ledger").s);
const told = (user: Who, kind: string) => count(`notifications WHERE user_id = '${user}' AND kind = '${kind}'`);

beforeEach(async () => {
  meanwhile = null;
  files = new Map();
  const db = makeD1();
  raw = db.raw;
  const DB = {
    prepare(sql: string) {
      if (meanwhile?.at.test(sql)) {
        const { run } = meanwhile;
        meanwhile = null;
        run();
      }
      return db.d1.prepare(sql);
    },
    batch: (list: D1PreparedStatement[]) => db.d1.batch(list),
  };
  env = {
    DB,
    APP_URL: origins.cus,
    ADMIN_EMAILS: "adm@x.co,ad2@x.co",
    DEV_LOGIN: "false",
    DATA_KEY: Buffer.alloc(32, 7).toString("base64"),
    SLIPS: {
      put: async (k: string, v: ArrayBuffer) => void files.set(k, v),
      get: async () => null,
      delete: async (k: string) => void files.delete(k),
    },
    SLIP_QR: fakeSlipReader(() => inImage),
  };
  const t = sec();
  for (const u of Object.keys(origins)) {
    raw
      .prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(u, `${u}@x.co`, u, u.startsWith("ad") ? "admin" : "customer", t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 80 * 86400);
  }
  raw.prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s','own','s','x','x','approved', ?)").run(t);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES ('o', 'A1', 's', 'cus', 'pickup', 'rejected', 5000, 5000, 'x', ?, ?, ?)`
    )
    .run(t, t, t);
  addTopup("tp");
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

function addTopup(id: string) {
  raw.prepare("INSERT INTO token_topups (id, shop_id, amount, qr_payload, created_at) VALUES (?, 's', 100, 'x', ?)").run(id, sec());
}
function addRefund(status: string) {
  raw
    .prepare("INSERT INTO refunds (id, order_id, amount, reason, status, created_at, updated_at) VALUES ('r', 'o', 5000, 'ของหมด', ?, ?, ?)")
    .run(status, sec(), sec());
}
function addDispute(kind = "refund_not_received") {
  raw.prepare("INSERT INTO disputes (id, kind, order_id, shop_id, customer_id, created_at) VALUES ('d', ?, 'o', 's', 'cus', ?)").run(kind, sec());
}
/** ธนาคารยืนยันสลิปเติม 100 บาทเข้าบัญชีของแอป */
function bankSaysPaid() {
  env.SLIPXPAY_API_KEY = "test-key";
  raw.exec("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('topup_promptpay_id', '0811111111'), ('topup_promptpay_name', 'นาย ทดสอบ ระบบดี')");
  globalThis.fetch = (async () =>
    Response.json({
      success: true,
      data: {
        status: "verified",
        duplicate: false,
        slip: {
          transactionRef: refOf(inImage),
          amount: 100,
          transactionAt: new Date().toISOString(),
          sender: { name: "นาย ผู้โอน ล", account: "xxx-x-x9999-x" },
          receiver: { name: "นาย ทดสอบ ร", account: "xxx-x-x1234-x", proxyType: "MSISDN", proxyId: "xxx-xxx-1111" },
        },
      },
    })) as typeof fetch;
}
const refs = new Map<string, string>();
const refOf = (qr: string) => refs.get(qr) ?? "";
function slip(tail: string, shot = 1) {
  const ref = bkkDate(sec()).replace(/-/g, "") + tail.padEnd(17, "x");
  const body = tlv("00", tlv("00", "000001") + tlv("01", "014") + tlv("02", ref)) + tlv("51", "TH") + "9104";
  inImage = body + crc16(body);
  refs.set(inImage, ref);
  const f = new FormData();
  f.append("file", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, shot])], "s.png", { type: "image/png" }));
  f.append("qr", inImage);
  f.append("text", "โอนเงินสำเร็จ\nจำนวนเงิน 100.00 บาท\nค่าธรรมเนียม 0.00");
  return f;
}

async function send(who: Who, path: string, body: unknown = {}) {
  const jobs: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p.catch(() => {})), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
  const form = body instanceof FormData;
  const res = await worker.fetch(
    new Request(`${origins[who]}/api${path}`, {
      method: "POST",
      headers: {
        Cookie: `ktn_sid=t-${who}`,
        Origin: origins[who],
        "CF-Connecting-IP": `10.11.${n >> 8}.${n++ & 255}`,
        ...(form ? {} : { "Content-Type": "application/json" }),
      },
      body: form ? body : JSON.stringify(body),
    }) as never,
    env as never,
    ctx
  );
  while (jobs.length) await Promise.all(jobs.splice(0));
  const text = await res.text();
  return { status: res.status, json: JSON.parse(text) as Record<string, any> };
}
async function call(who: Who, path: string, body: unknown, want: number) {
  const r = await send(who, path, body);
  assert.equal(r.status, want, `${path}: ${JSON.stringify(r.json)}`);
  return r.json;
}
/** สองคำขอพร้อมกัน: สำเร็จหนึ่ง ได้ 409 หนึ่ง */
async function both(a: () => ReturnType<typeof send>, b = a) {
  const got = await Promise.all([a(), b()]);
  assert.deepEqual(got.map((r) => r.status).sort(), [200, 409], JSON.stringify(got));
}

// ---------- เติม Token ----------
const topupSlip = "/shop/tokens/topups/tp/slip";

test("เติม Token: แนบสลิปสองครั้งพร้อมกัน Token เข้าครั้งเดียว และสมุดบัญชีตรงกับยอด", async () => {
  bankSaysPaid();
  await both(() => send("own", topupSlip, slip("T1")));
  assert.equal(topup().status, "approved");
  assert.deepEqual([balance(), ledger(), count("token_ledger")], [100, 100, 1]);
  assert.deepEqual([...files.keys()], [topup().slip_key], "เหลือรูปเดียวคือใบที่บันทึก");
  await call("own", topupSlip, slip("T1"), 409);
  await call("own", topupSlip, slip("T2", 2), 409);
  assert.deepEqual([balance(), ledger(), count("token_ledger")], [100, 100, 1]);
});

test("เติม Token: สองใบคนละใบพร้อมกัน รอตรวจใบเดียว แจ้งแอดมินครั้งเดียว", async () => {
  const [a, b] = [slip("T3"), slip("T4", 2)];
  const first = [...refs.keys()].at(-2)!;
  // QR ในรูปต้องตรงกับใบที่กำลังตรวจ
  const seen = [first, inImage];
  env.SLIP_QR = fakeSlipReader(() => seen.shift() ?? inImage);
  await both(
    () => send("own", topupSlip, a),
    () => send("own", topupSlip, b)
  );
  assert.equal(topup().status, "pending");
  assert.equal(files.size, 1);
  assert.equal(told("adm", "admin_topup"), 1);
  assert.equal(balance(), 0);
});

test("เติม Token: รายการถูกตัดสินไประหว่างตรวจสลิป ไม่ทับผลเดิม และไม่เติมเพิ่ม", async () => {
  for (const st of ["approved", "rejected"]) {
    set("UPDATE token_topups SET status = 'pending', slip_key = 'old', decided_at = NULL");
    bankSaysPaid();
    meanwhile = { at: /^\s*UPDATE token_topups/, run: () => set(`UPDATE token_topups SET status = '${st}', decided_at = 5`) };
    const r = await call("own", topupSlip, slip(`T5${st}`), 409);
    assert.equal(r.error, "รายการเติมนี้เปลี่ยนไปแล้ว รีเฟรชดูอีกครั้ง");
    assert.deepEqual([topup().status, topup().slip_key, topup().decided_at], [st, "old", 5]);
    assert.deepEqual([balance(), count("token_ledger"), files.size], [0, 0, 0]);
  }
});

test("เติม Token: แอดมินไม่ให้ผ่านหลังบันทึกสลิป แต่ก่อนเติมอัตโนมัติ = ไม่เติม", async () => {
  bankSaysPaid();
  meanwhile = { at: /^\s*UPDATE token_topups SET status = 'approved'/, run: () => set("UPDATE token_topups SET status = 'rejected'") };
  await call("own", topupSlip, slip("T6"), 409);
  assert.equal(topup().status, "rejected");
  assert.deepEqual([balance(), count("token_ledger")], [0, 0]);
});

test("เติม Token: ร้านยกเลิกระหว่างส่งสลิป ใช้สลิปใบนั้นกับรายการใหม่ได้", async () => {
  bankSaysPaid();
  meanwhile = { at: /^\s*UPDATE token_topups/, run: () => set("UPDATE token_topups SET status = 'cancelled'") };
  await call("own", topupSlip, slip("T7"), 409);
  assert.deepEqual([topup().status, files.size, balance()], ["cancelled", 0, 0]);
  addTopup("t2");
  await call("own", "/shop/tokens/topups/t2/slip", slip("T7"), 200);
  assert.deepEqual([topup("t2").status, balance(), ledger()], ["approved", 100, 100]);
});

test("เติม Token: แอดมินสองคนกดอนุมัติพร้อมกัน เข้าครั้งเดียว · ย้อนพร้อมกัน หักครั้งเดียว", async () => {
  set(`UPDATE token_topups SET status = 'pending', check_result = '{"auto_passed":true}'`);
  const go = (path: string) =>
    both(
      () => send("adm", path),
      () => send("ad2", path)
    );
  await go("/admin/topups/tp/approve");
  assert.deepEqual([balance(), ledger(), count("token_ledger")], [100, 100, 1]);
  await go("/admin/topups/tp/reverse");
  assert.deepEqual([balance(), ledger(), count("token_ledger")], [0, 0, 2]);
});

test("เติม Token: ยกเลิกหลังแนบสลิปแล้วไม่ได้ · ยกเลิกซ้ำไม่ฟ้องข้อผิดพลาด", async () => {
  set("UPDATE token_topups SET status = 'pending'");
  await call("own", "/shop/tokens/topups/tp/cancel", {}, 409);
  assert.equal(topup().status, "pending");
  set("UPDATE token_topups SET status = 'awaiting_slip'");
  await call("own", "/shop/tokens/topups/tp/cancel", {}, 200);
  await call("own", "/shop/tokens/topups/tp/cancel", {}, 200);
  assert.equal(topup().status, "cancelled");
});

// ---------- คืนเงิน ----------
const account = { channel: "promptpay", account_no: "0800000000", account_name: "ทดสอบ" };

test("คืนเงิน: ร้านโอนแล้วระหว่างที่ลูกค้าแก้บัญชี ไม่ย้อนกลับไปรอโอน", async () => {
  addRefund("awaiting_transfer");
  meanwhile = { at: /^\s*UPDATE refunds SET status = 'awaiting_transfer'/, run: () => set("UPDATE refunds SET status = 'sent'") };
  const r = await call("cus", "/orders/o/refund-info", account, 409);
  assert.equal(r.error, "เรื่องคืนเงินเปลี่ยนไปแล้ว รีเฟรชดูอีกครั้ง");
  assert.deepEqual([refund().status, refund().account_no, refund().deadline_at], ["sent", null, null]);
  set("UPDATE refunds SET status = 'awaiting_info'");
  await call("cus", "/orders/o/refund-info", account, 200);
  assert.equal(refund().status, "awaiting_transfer");
});

test("คืนเงิน: ร้านส่งสลิปโอนคืนสองครั้งพร้อมกัน บันทึกและแจ้งลูกค้าครั้งเดียว", async () => {
  addRefund("awaiting_transfer");
  await both(() => send("own", "/shop/refunds/r/slip", slip("F1")));
  assert.equal(refund().status, "sent");
  assert.equal(count("notifications WHERE user_id = 'cus'"), 1);
  assert.deepEqual([...files.keys()], [refund().slip_key]);
});

test("คืนเงิน: ลูกค้ากดยังไม่ได้เงินสองครั้งพร้อมกัน เปิดเรื่องเดียว แจ้งแอดมินครั้งเดียว", async () => {
  addRefund("sent");
  await both(() => send("cus", "/orders/o/refund-not-received", { note: "ไม่เข้า" }));
  assert.deepEqual([refund().status, count("disputes"), told("adm", "admin_dispute")], ["disputed", 1, 1]);
});

test("คืนเงิน: กดได้เงินแล้วพร้อมกับกดยังไม่ได้เงิน เหลือผลเดียว ไม่มีเรื่องค้าง", async () => {
  addRefund("sent");
  meanwhile = { at: /INTO disputes/, run: () => set("UPDATE refunds SET status = 'done'") };
  await call("cus", "/orders/o/refund-not-received", {}, 409);
  assert.deepEqual([refund().status, count("disputes"), told("adm", "admin_dispute")], ["done", 0, 0]);
  set("UPDATE refunds SET status = 'sent', account_no = 'x'");
  meanwhile = { at: /^\s*UPDATE refunds SET status = 'done'/, run: () => set("UPDATE refunds SET status = 'disputed'") };
  await call("cus", "/orders/o/refund-received", {}, 409);
  assert.deepEqual([refund().status, refund().account_no], ["disputed", "x"], "เรื่องที่กำลังตรวจต้องยังมีเลขบัญชี");
});

test("คืนเงิน: ปิดเองหลัง 3 วัน ไม่ทับเรื่องที่ลูกค้าเพิ่งแจ้ง", async () => {
  addRefund("sent");
  set("UPDATE refunds SET updated_at = updated_at - 4 * 86400");
  const read = refund() as Refund;
  set("UPDATE refunds SET status = 'disputed'");
  assert.equal((await refreshRefund(env as never, read)).status, "disputed");
  assert.equal(refund().status, "disputed");
  set("UPDATE refunds SET status = 'sent'");
  assert.equal((await refreshRefund(env as never, read)).status, "done");
  assert.equal(refund().status, "done");
});

test("คืนเงิน: แอดมินสองคนตัดสินพร้อมกันคนละแบบ นับคนเดียว", async () => {
  addRefund("disputed");
  addDispute();
  const got = await Promise.all([send("adm", "/admin/disputes/d/resolve", { outcome: "ok" }), send("ad2", "/admin/disputes/d/resolve", { outcome: "fake" })]);
  // คนที่ช้ากว่าได้ 404 (ปิดไปก่อนที่จะเปิดอ่าน) หรือ 409 (ปิดระหว่างบันทึก)
  assert.equal(got.filter((r) => r.status === 200).length, 1, JSON.stringify(got));
  const d = one("SELECT status FROM disputes").status;
  assert.equal(refund().status, d === "resolved_ok" ? "done" : "awaiting_transfer");
});

test("ตัดสินช้ากว่า: ไม่ทับผลคืนเงิน ไม่ปลดธง ไม่นับสถิติร้านซ้ำ ไม่ระงับลูกค้า", async () => {
  addRefund("disputed");
  addDispute();
  const at = /UPDATE disputes SET status/;
  const late = () => set("UPDATE disputes SET status = 'resolved_ok', admin_note = 'คนแรก'");
  meanwhile = { at, run: late };
  const r = await call("ad2", "/admin/disputes/d/resolve", { outcome: "fake", note: "คนที่สอง" }, 409);
  assert.equal(r.error, "เรื่องนี้มีคนตัดสินไปแล้ว รีเฟรชดูอีกครั้ง");
  assert.equal(refund().status, "disputed");
  assert.equal(one("SELECT admin_note AS a FROM disputes").a, "คนแรก");

  set("UPDATE users SET verify_mode = 1 WHERE id = 'cus'");
  for (const outcome of ["ok", "fake", "unclear"]) {
    set("UPDATE disputes SET status = 'open', kind = 'payment_not_received'");
    meanwhile = { at, run: late };
    await call("ad2", "/admin/disputes/d/resolve", { outcome }, 409);
    const u = one("SELECT verify_mode, suspended_at FROM users WHERE id = 'cus'");
    assert.deepEqual([u.verify_mode, u.suspended_at, count("sessions WHERE user_id = 'cus'")], [1, null, 1]);
    assert.equal(one("SELECT false_reports AS f FROM shops").f, 0);
  }
  set("UPDATE disputes SET status = 'open'");
  await call("adm", "/admin/disputes/d/resolve", { outcome: "ok" }, 200);
  assert.equal(one("SELECT false_reports AS f FROM shops").f, 1);
});

/** แอดมินตัดสินว่าเงินเข้า เสร็จไปก่อนคำสั่งแรกของร้านที่จะเขียน */
const adminSaysPaid = () => {
  set("UPDATE disputes SET status = 'resolved_ok', resolved_at = 1");
  set("UPDATE users SET verify_mode = 0 WHERE id = 'cus'");
};
const flagged = () => one("SELECT verify_mode AS v FROM users WHERE id = 'cus'").v;

test("เงินไม่เข้า: แอดมินปิดเรื่องพอดีตอนร้านกดซ้ำ ร้านได้ข้อความว่าปิดแล้ว ลูกค้าไม่ติดธงใหม่", async () => {
  set(`UPDATE orders SET status = 'completed', paid_at = ${sec()}`);
  addDispute("payment_not_received");
  meanwhile = { at: /INTO disputes/, run: adminSaysPaid };
  await call("own", "/shop/orders/o/not-paid", {}, 409);
  assert.deepEqual([flagged(), one("SELECT status FROM disputes").status, told("adm", "dispute")], [0, "resolved_ok", 0]);
});

test("ยกเลิกแบบไม่พบเงินเข้า: แอดมินเพิ่งตัดสินว่าเงินเข้า ออเดอร์ไม่ถูกยกเลิก ลูกค้าไม่ติดธง", async () => {
  set(`UPDATE orders SET status = 'preparing', paid_at = ${sec()}, slip_check = '{"auto_passed":true}'`);
  addDispute("payment_not_received");
  meanwhile = { at: /INTO disputes/, run: adminSaysPaid };
  await call("own", "/shop/orders/o/reject", { not_paid: true }, 409);
  assert.deepEqual([flagged(), one("SELECT status FROM orders").status, told("cus", "order")], [0, "preparing", 0]);
});

test("ร้านโอนใหม่แล้วลูกค้ายังไม่ได้เงินอีก: แอดมินเห็นเรื่องอีกครั้ง และตัดสินได้", async () => {
  addRefund("sent");
  await call("cus", "/orders/o/refund-not-received", { note: "รอบแรก" }, 200);
  await call("adm", `/admin/disputes/${one("SELECT id FROM disputes").id}/resolve`, { outcome: "fake" }, 200);
  assert.equal(refund().status, "awaiting_transfer");
  await call("own", "/shop/refunds/r/slip", slip("F2"), 200);
  await call("cus", "/orders/o/refund-not-received", { note: "รอบสอง" }, 200);
  assert.deepEqual([count("disputes"), count("disputes WHERE status = 'open' AND note = 'รอบสอง'"), told("adm", "admin_dispute")], [1, 1, 2]);
  await call("adm", `/admin/disputes/${one("SELECT id FROM disputes").id}/resolve`, { outcome: "ok" }, 200);
  assert.equal(refund().status, "done");
});

// ---------- แบนเนอร์และส่วนเพิ่ม ----------
test("ยกเลิกแบนเนอร์พร้อมกัน: คืน Token ครั้งเดียว", async () => {
  const t = sec();
  raw
    .prepare(
      `INSERT INTO ad_banners (id, shop_id, image_key, status, review, price, starts_at, ends_at, created_at) VALUES ('b', 's', 'x', 'active', 'approved', 100, ?, ?, ?)`
    )
    .run(t, t + 86400, t);
  const got = await Promise.all([send("adm", "/admin/banners/b/cancel", { refund: true }), send("ad2", "/admin/banners/b/cancel", { refund: true })]);
  assert.equal(got.filter((r) => r.status === 200).length, 1, JSON.stringify(got));
  assert.equal(count("token_ledger"), 1);
  assert.equal(balance(), ledger());
  set("UPDATE ad_banners SET status = 'active'");
  meanwhile = { at: /^\s*UPDATE ad_banners SET status/, run: () => set("UPDATE ad_banners SET status = 'cancelled'") };
  await call("adm", "/admin/banners/b/cancel", { refund: true }, 409);
  assert.equal(count("token_ledger"), 1);
});

test("สลิปส่วนเพิ่ม: แนบพร้อมกันสองครั้ง ข้อความเดียว แจ้งร้านครั้งเดียว", async () => {
  set("UPDATE orders SET status = 'preparing'");
  raw
    .prepare("INSERT INTO order_extras (id, order_id, items, amount, status, created_at, updated_at) VALUES ('e', 'o', '[]', 1000, 'accepted', ?, ?)")
    .run(sec(), sec());
  await both(() => send("cus", "/orders/o/extras/e/slip", slip("E1")));
  assert.equal(one("SELECT status AS s FROM order_extras").s, "paid_review");
  assert.deepEqual([count("order_messages"), told("own", "chat"), files.size], [1, 1, 1]);
});

// ---------- จ่ายกับร้านโดยตรง ----------
test("แจ้งว่าจ่ายที่ร้านแล้ว: กดสองครั้งพร้อมกัน เลขคิวเดียว แจ้งร้านครั้งเดียว · ยกเลิกไปก่อน ไม่มีอะไรเปลี่ยน", async () => {
  set("UPDATE orders SET status = 'pending_payment', pay_method = 'payshop'");
  await both(() => send("cus", "/orders/o/paid-at-shop"));
  assert.deepEqual([one("SELECT status AS s FROM orders").s, one("SELECT last FROM queue_counters").last, told("own", "order_new")], ["slip_review", 1, 1]);
  set("UPDATE orders SET status = 'pending_payment', queue_no = NULL");
  meanwhile = { at: /^\s*UPDATE orders SET status = 'slip_review'/, run: () => set("UPDATE orders SET status = 'cancelled'") };
  await call("cus", "/orders/o/paid-at-shop", {}, 409);
  assert.deepEqual([one("SELECT status AS s FROM orders").s, one("SELECT last FROM queue_counters").last, told("own", "order_new")], ["cancelled", 1, 1]);
});
