/** ถามธนาคารผ่าน SlipXPay: เทียบผู้รับ ยอด เวลา · ใช้ไม่ได้ค่อยใช้ระบบเรา (ข้อมูลสมมติทั้งหมด) */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { fakeSlipReader } from "./helpers/slip-reader.ts";
import worker from "../../worker/index.ts";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { bkkDate } from "../../shared/slip.ts";
import { checkBankSlip, holderMark, proxyMark } from "../../shared/slip-bank.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
const NOW = Math.floor(Date.now() / 1000);
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
let token = "";
let inImage: string | null = null;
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
  token = "";
  const files = new Map<string, ArrayBuffer>();
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    DEV_LOGIN: "true",
    ASSETS: { fetch: async () => new Response("asset") },
    SLIPS: { put: async (k: string, v: ArrayBuffer) => void files.set(k, v), get: async () => null },
    SLIP_QR: fakeSlipReader(() => inImage),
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
