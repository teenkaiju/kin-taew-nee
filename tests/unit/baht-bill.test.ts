/** ค่าบริการเป็นบิลเงินบาท: ช่วงฟรี ออกบิล จ่ายผ่านลิงก์ เลยกำหนด และแอดมินย้อนได้ (เลขสลิปเป็นค่าสมมติ) */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { fakeSlipReader } from "./helpers/slip-reader.ts";
import worker from "../../worker/index.ts";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { bkkMonth, monthStart, nextMonth, prevMonth } from "../../worker/lib/bkk-time.ts";
import { addMonths, freeUntil, isFreeMonth } from "../../worker/lib/platform-fee.ts";
import {
  addFreeMonths,
  ensureFeesForMonth,
  payBill,
  refreshOverdue,
  rejectBillSlip,
  runDailyBilling,
  setBilling,
  tellBills,
} from "../../worker/services/billing.ts";
import { findShopCode, giveCodeTokens } from "../../worker/services/shop-codes.ts";
import { bkkDate } from "../../shared/slip.ts";
import { isShopOpen, nextOpenAt } from "../../shared/hours.ts";
import { SHOP_TERMS_VERSION } from "../../shared/terms.ts";
import type { Env } from "../../worker/types.ts";

const ORIGIN = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const NOW = Math.floor(Date.now() / 1000);
const THIS = bkkMonth(NOW);
const LAST = prevMonth(THIS);
let raw: ReturnType<typeof makeD1>["raw"];
let env: Env;
let ipN = 0;
const pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p.catch(() => {})), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  const files = new Map<string, ArrayBuffer>();
  env = {
    DB: db.d1,
    APP_URL: ORIGIN,
    ASSETS: { fetch: async () => new Response("asset") },
    SLIPS: { put: async (k: string, v: ArrayBuffer) => void files.set(k, v), get: async () => null },
    SLIP_QR: fakeSlipReader(() => inImage),
  } as unknown as Env;
  raw.prepare("INSERT INTO users (id, email, created_at) VALUES ('u1', 'owner@example.com', ?)").run(NOW);
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at, approved_at) VALUES ('s1', 'u1', 'ร้านทดสอบ', '0800000000', 'ทดสอบ', 'approved', ?, ?)"
    )
    .run(NOW, monthStart(addMonths("2026-01", 0)));
  raw
    .prepare(
      "INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('topup_promptpay_id', '0811111111'), ('topup_promptpay_name', 'บัญชีทดสอบ'), ('billing_from', '2026-01')"
    )
    .run();
  raw.prepare("UPDATE shops SET token_balance = 500").run();
});

type Fee = { id: string; status: string; fee: number; free: number; pay_token: string; slip_status: string | null; due_at: number; told: number };
const fee = () => raw.prepare("SELECT * FROM platform_fees WHERE shop_id = 's1'").get() as Fee;
const shop = () =>
  raw.prepare("SELECT token_balance, fee_overdue, free_until FROM shops WHERE id = 's1'").get() as {
    token_balance: number;
    fee_overdue: number;
    free_until: string | null;
  };
const payload = (ref: string) => {
  const body = tlv("00", tlv("00", "000001") + tlv("01", "014") + tlv("02", ref)) + tlv("51", "TH") + "9104";
  return body + crc16(body);
};
const ref = (tail: string, at = NOW) => bkkDate(at).replace(/-/g, "") + tail.padEnd(17, "x").slice(0, 17);
let img = 0;
let inImage: string | null = null;
const PAID = "โอนเงินสำเร็จ\nจำนวนเงิน 100.00 บาท\nค่าธรรมเนียม 0.00";
function form(r: string, text = PAID) {
  inImage = payload(r);
  const f = new FormData();
  f.append("file", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ++img])], "s.png", { type: "image/png" }));
  f.append("qr", payload(r));
  f.append("text", text);
  return f;
}
async function call(method: string, path: string, body?: FormData) {
  const res = await worker.fetch(
    new Request(ORIGIN + path, { method, headers: { Origin: ORIGIN, "CF-Connecting-IP": `10.9.0.${++ipN}` }, body }) as never,
    env as never,
    ctx
  );
  await Promise.all(pending.splice(0));
  return { status: res.status, json: (await res.json().catch(() => ({}))) as any };
}

test("ช่วงฟรี: เดือนที่เปิดร้านไม่นับ แล้วฟรีอีก 3 เดือนเต็ม", () => {
  assert.equal(freeUntil("2027-01", 3), "2027-04");
  assert.equal(freeUntil("2026-11", 3), "2027-02");
  assert.equal(freeUntil("2027-01", 0), null);
  assert.ok(isFreeMonth("2027-04", "2027-04"));
  assert.ok(!isFreeMonth("2027-05", "2027-04"));
  assert.ok(!isFreeMonth("2027-01", null));
});

test("อยู่ในช่วงฟรี: บันทึก 0 บาท ไม่มีลิงก์จ่าย ไม่แจ้ง", async () => {
  raw.prepare("UPDATE shops SET free_until = ?").run(LAST);
  await ensureFeesForMonth(env, LAST);
  assert.equal(fee().status, "waived");
  assert.equal(fee().fee, 0);
  assert.equal(fee().free, 1);
  assert.equal(fee().pay_token, null);
  assert.equal(await tellBills(env), 0);
});

test("พ้นช่วงฟรี: ออกบิลเป็นบาท ไม่หัก Token · ออกซ้ำไม่ได้บิลใหม่", async () => {
  await ensureFeesForMonth(env, LAST);
  await ensureFeesForMonth(env, LAST);
  await refreshOverdue(env);
  assert.equal(fee().status, "unpaid");
  assert.equal(fee().fee, 100);
  assert.match(fee().pay_token, /^[0-9a-f]{48}$/);
  assert.equal(shop().token_balance, 500);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM platform_fees").get() as { n: number }).n, 1);
  assert.ok(fee().due_at >= NOW + 7 * 86400 - 5, "มีเวลาจ่ายครบแม้ออกบิลช้า");
});

test("ลิงก์บิล: เห็นเฉพาะบิลนี้ ไม่มีข้อมูลเจ้าของ · ลิงก์มั่วไม่เจอ", async () => {
  await ensureFeesForMonth(env, LAST);
  const r = await call("GET", `/api/bills/${fee().pay_token}`);
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.json.bill).sort(), [
    "created_at",
    "due_at",
    "fee",
    "month",
    "no",
    "note",
    "orders",
    "paid_at",
    "receipt_no",
    "shop",
    "slip_status",
    "status",
    "tier",
  ]);
  assert.ok(!JSON.stringify(r.json).includes("owner@"));
  assert.ok(!JSON.stringify(r.json).includes("0800000000"));
  assert.equal((await call("GET", `/api/bills/${"a".repeat(48)}`)).status, 404);
  assert.equal((await call("GET", "/api/bills/xyz")).status, 404);
});

test("แนบสลิปที่ผ่าน: จ่ายแล้วทันที ร้านที่ถูกซ่อนกลับมา · สลิปเดิมใช้อีกบิลไม่ได้", async () => {
  await ensureFeesForMonth(env, LAST);
  raw.prepare("UPDATE platform_fees SET due_at = ?").run(NOW - 10);
  await refreshOverdue(env);
  assert.equal(shop().fee_overdue, 1);
  // ค้างบิล = ปิดรับออเดอร์ ไม่ว่าสวิตช์หรือตารางเวลาจะเปิดอยู่
  const open = { is_open: 1, hours: JSON.stringify({ auto: true, days: Array(7).fill([[0, 1440]]) }) };
  assert.equal(isShopOpen({ ...open, fee_overdue: 0 }, NOW), true);
  assert.equal(isShopOpen({ ...open, fee_overdue: 1 }, NOW), false);
  assert.equal(nextOpenAt({ ...open, fee_overdue: 1 }, NOW), null);
  const r = await call("POST", `/api/bills/${fee().pay_token}/slip`, form(ref("A1")));
  assert.deepEqual(r.json, { ok: true, paid: true });
  assert.equal(fee().status, "paid");
  assert.equal(shop().fee_overdue, 0);
  assert.equal(shop().token_balance, 500);
  assert.equal((await call("POST", `/api/bills/${fee().pay_token}/slip`, form(ref("A2")))).status, 409);

  await ensureFeesForMonth(env, prevMonth(LAST));
  const old = raw.prepare("SELECT pay_token FROM platform_fees WHERE month = ?").get(prevMonth(LAST)) as { pay_token: string };
  assert.equal((await call("POST", `/api/bills/${old.pay_token}/slip`, form(ref("A1")))).status, 409);
});

test("ยอดในรูปไม่ตรงกับบิล: รอแอดมินตรวจ และไม่ถูกซ่อนระหว่างรอ", async () => {
  await ensureFeesForMonth(env, LAST);
  const r = await call("POST", `/api/bills/${fee().pay_token}/slip`, form(ref("B1"), "โอนเงินสำเร็จ\nไปยัง\nบัญชีทดสอบ\nจำนวนเงิน 10.00 บาท\nค่าธรรมเนียม 0.00"));
  assert.deepEqual(r.json, { ok: true, paid: false });
  assert.equal(fee().slip_status, "pending");
  raw.prepare("UPDATE platform_fees SET due_at = ?").run(NOW - 10);
  await refreshOverdue(env);
  assert.equal(shop().fee_overdue, 0);
});

test("สลิปโอนก่อนออกบิล: ไม่รับ", async () => {
  await ensureFeesForMonth(env, LAST);
  assert.equal((await call("POST", `/api/bills/${fee().pay_token}/slip`, form(ref("C1", NOW - 3 * 86400)))).status, 422);
});

test("ผ่านอัตโนมัติแล้วเงินไม่เข้า: ย้อนได้ใน 7 วัน ให้เวลาจ่ายใหม่ และสลิปเดิมไม่ผ่านซ้ำ", async () => {
  await ensureFeesForMonth(env, LAST);
  await call("POST", `/api/bills/${fee().pay_token}/slip`, form(ref("D1")));
  raw.prepare("UPDATE platform_fees SET due_at = ?").run(NOW - 10);
  assert.equal(await rejectBillSlip(env, fee().id, "ไม่พบเงิน"), "s1");
  assert.equal(fee().status, "unpaid");
  assert.ok(fee().due_at >= NOW + 2 * 86400 - 5);
  assert.equal(shop().fee_overdue, 0);
  assert.deepEqual((await call("POST", `/api/bills/${fee().pay_token}/slip`, form(ref("D1")))).json, { ok: true, paid: false });
  raw.prepare("UPDATE platform_fees SET status = 'paid', slip_status = 'approved', paid_at = ?").run(NOW - 8 * 86400);
  assert.equal(await rejectBillSlip(env, fee().id, "x"), null);
});

test("แจ้งร้านขั้นละครั้ง ในแอปไม่มีลิงก์จ่าย", async () => {
  await ensureFeesForMonth(env, LAST);
  assert.equal(await tellBills(env), 1);
  assert.equal(await tellBills(env), 0);
  raw.prepare("UPDATE platform_fees SET due_at = ?").run(NOW + 86400);
  assert.equal(await tellBills(env), 1);
  raw.prepare("UPDATE platform_fees SET due_at = ?").run(NOW - 10);
  await refreshOverdue(env);
  assert.equal(await tellBills(env), 1);
  const notes = raw.prepare("SELECT title, body, url FROM notifications WHERE user_id = 'u1'").all() as { title: string; body: string; url: string }[];
  assert.equal(notes.length, 3);
  assert.ok(notes.every((x) => x.url === "/shop/tokens" && !/bill\/|http/.test(x.title + x.body)));
});

test("แอดมินยังไม่ตั้งบัญชีรับเงิน: ไม่แจ้ง ไม่ซ่อนร้าน", async () => {
  raw.prepare("UPDATE platform_settings SET value = '' WHERE key = 'topup_promptpay_id'").run();
  await ensureFeesForMonth(env, LAST);
  raw.prepare("UPDATE platform_fees SET due_at = ?").run(NOW - 10);
  await refreshOverdue(env);
  assert.equal(shop().fee_overdue, 0);
  assert.equal(await tellBills(env), 0);
  assert.equal((await call("GET", `/api/bills/${fee().pay_token}`)).json.payable, false);
});

test("ให้ฟรีเพิ่ม: ต่อจากช่วงเดิม หรือเริ่มเดือนนี้ถ้าหมดแล้ว", async () => {
  assert.equal(await addFreeMonths(env, "s1", 1), THIS);
  assert.equal(await addFreeMonths(env, "s1", 1), nextMonth(THIS));
  assert.equal(await addFreeMonths(env, "ไม่มี", 1), null);
});

test("โค้ดใช้ฟรี: ใส่ตอนสมัคร มีผลตอนอนุมัติ ได้จำนวนที่มากกว่า · อนุมัติซ้ำไม่ได้ฟรีใหม่", async () => {
  Object.assign(env, { DEV_LOGIN: "true", ADMIN_EMAILS: "boss@example.com" });
  const as = async (email: string) => {
    const res = await worker.fetch(
      new Request(ORIGIN + "/api/auth/dev", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Client": "app", "CF-Connecting-IP": `10.8.0.${++ipN}` },
        body: JSON.stringify({ email, name: "ทดสอบ", device_name: "t", platform: "ios" }),
      }) as never,
      env as never,
      ctx
    );
    const { access_token } = (await res.json()) as { access_token: string };
    return async (method: string, path: string, json?: unknown) => {
      const r = await worker.fetch(
        new Request(ORIGIN + path, {
          method,
          headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json", "CF-Connecting-IP": `10.8.0.${++ipN}` },
          body: json ? JSON.stringify(json) : undefined,
        }) as never,
        env as never,
        ctx
      );
      await Promise.all(pending.splice(0));
      return { status: r.status, json: (await r.json().catch(() => ({}))) as any };
    };
  };
  const owner = await as("new@example.com");
  const late = await as("late@example.com");
  raw.prepare("UPDATE users SET shop_terms_version = ?").run(SHOP_TERMS_VERSION);
  raw
    .prepare("INSERT INTO shop_codes (code, months, max_shops, created_by, created_at) VALUES ('OPEN6', 6, 1, 'u1', ?), ('OLD1', 1, 5, 'u1', ?)")
    .run(NOW, NOW);
  raw.prepare("UPDATE shop_codes SET expires_at = ? WHERE code = 'OLD1'").run(NOW - 5);

  assert.deepEqual((await owner("POST", "/api/shop/code-check", { ref_code: "open6" })).json, { kind: "free", months: 6, tokens: 0, title: "" });
  assert.equal((await owner("POST", "/api/shop/code-check", { ref_code: "OLD1" })).status, 400);
  assert.equal((await owner("POST", "/api/shop/code-check", { ref_code: "NOPE99" })).status, 400);

  const body = { name: "ร้านใหม่", promptpay_id: "0899999999", promptpay_name: "ใหม่", ref_code: "open6" };
  const made = await owner("POST", "/api/shop", body);
  assert.equal(made.status, 200, JSON.stringify(made.json));
  const row = () => raw.prepare("SELECT status, signup_code, free_until FROM shops WHERE id = ?").get(made.json.id) as Record<string, string | null>;
  assert.deepEqual({ ...row() }, { status: "pending", signup_code: "OPEN6", free_until: null });
  // ใช้ครบจำนวนร้านแล้ว
  assert.equal((await late("POST", "/api/shop", body)).status, 400);

  // ลืมใส่ตอนสมัคร: ใส่ได้ระหว่างรอ · โค้ดเต็มแล้ว/มั่วไม่เปลี่ยนของเดิม
  const made2 = await late("POST", "/api/shop", { ...body, ref_code: "" });
  assert.equal(made2.status, 200, JSON.stringify(made2.json));
  assert.deepEqual((await late("GET", "/api/shop/signup-code")).json, { code: null });
  assert.equal((await late("PUT", "/api/shop/signup-code", { ref_code: "OPEN6" })).status, 400);
  raw.prepare("UPDATE shop_codes SET max_shops = 2 WHERE code = 'OPEN6'").run();
  assert.deepEqual((await late("PUT", "/api/shop/signup-code", { ref_code: "open6" })).json, {
    code: { kind: "free", code: "OPEN6", months: 6, tokens: 0, title: "" },
  });
  assert.equal((await late("PUT", "/api/shop/signup-code", { ref_code: "NOPE99" })).status, 400);
  assert.equal((await late("PUT", "/api/shop/signup-code", { ref_code: "OPEN6" })).status, 200);
  assert.equal((await late("GET", "/api/shop/signup-code")).json.code.months, 6);

  const boss = await as("boss@example.com");
  raw.prepare("UPDATE users SET role = 'admin' WHERE email = 'boss@example.com'").run();
  const ok = await boss("POST", `/api/admin/shops/${made.json.id}/decision`, { decision: "approve" });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.equal(row().free_until, addMonths(THIS, 6));
  // โค้ดที่มี Token: เข้าผ่านการอนุมัติจริง
  raw.prepare("UPDATE shop_codes SET tokens = 50 WHERE code = 'OPEN6'").run();
  await boss("POST", `/api/admin/shops/${made2.json.id}/decision`, { decision: "approve" });
  await boss("POST", `/api/admin/shops/${made2.json.id}/decision`, { decision: "approve" });
  assert.equal((raw.prepare("SELECT token_balance AS n FROM shops WHERE id = ?").get(made2.json.id) as { n: number }).n, 50);
  raw.prepare("UPDATE shops SET free_until = '2020-01' WHERE id = ?").run(made.json.id);
  await boss("POST", `/api/admin/shops/${made.json.id}/decision`, { decision: "approve" });
  assert.equal(row().free_until, "2020-01");
  // อนุมัติแล้วเปลี่ยนโค้ดไม่ได้
  assert.equal((await owner("PUT", "/api/shop/signup-code", { ref_code: "OPEN6" })).status, 409);
});

const setFrom = (v: string) => raw.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('billing_from', ?)").run(v);

test("ปิดระบบคิดเงิน (ค่าเริ่มต้น): ไม่ออกบิล ไม่แจ้ง และเปิดทีหลังไม่คิดย้อน", async () => {
  raw.prepare("DELETE FROM platform_settings WHERE key = 'billing_from'").run();
  await runDailyBilling(env);
  assert.deepEqual([fee().status, fee().fee, fee().free, fee().pay_token], ["waived", 0, 1, null]);
  assert.equal(await setBilling(env, true), true);
  assert.equal(await setBilling(env, true), false);
  // เริ่มเดือนถัดไป: เดือนนี้ยังไม่คิด
  await ensureFeesForMonth(env, THIS);
  const rows = raw
    .prepare("SELECT month, fee, free FROM platform_fees ORDER BY month")
    .all()
    .map((x) => ({ ...(x as object) }));
  assert.deepEqual(rows, [
    { month: LAST, fee: 0, free: 1 },
    { month: THIS, fee: 0, free: 1 },
  ]);
  await ensureFeesForMonth(env, nextMonth(THIS));
  const next = raw.prepare("SELECT fee, free FROM platform_fees WHERE month = ?").get(nextMonth(THIS)) as { fee: number; free: number };
  assert.deepEqual([next.fee, next.free], [100, 0]);
});

test("ปิดระหว่างที่ร้านค้างจ่าย: ร้านกลับมาเปิดได้ · เปิดใหม่ได้เวลาจ่ายเต็มก่อนถูกปิดอีก", async () => {
  await ensureFeesForMonth(env, LAST);
  raw.prepare("UPDATE platform_fees SET due_at = ?").run(NOW - 86400);
  await refreshOverdue(env);
  assert.equal(shop().fee_overdue, 1);
  await setBilling(env, false);
  assert.equal(shop().fee_overdue, 0);
  await runDailyBilling(env);
  assert.equal(shop().fee_overdue, 0);
  assert.equal(await tellBills(env), 0);
  await setBilling(env, true);
  await refreshOverdue(env);
  assert.equal(fee().status, "unpaid");
  assert.ok(fee().due_at >= NOW + 6 * 86400);
  assert.equal(shop().fee_overdue, 0);
  setFrom("2026-01");
});

test("โค้ดให้ Token อย่างเดียว: เข้าร้านครั้งเดียวตอนอนุมัติ และยังได้ช่วงฟรีปกติ", async () => {
  const add = (code: string, months: number, tokens: number) =>
    raw
      .prepare("INSERT INTO shop_codes (code, months, tokens, title, max_shops, created_by, created_at) VALUES (?, ?, ?, 'ต้อนรับ', 5, 'u1', ?)")
      .run(code, months, tokens, NOW);
  add("GIFT200", 0, 200);
  assert.throws(() => add("NONE1", 0, 0));
  assert.deepEqual((await findShopCode(env, "gift200")) as object, { code: "GIFT200", months: 0, tokens: 200, title: "ต้อนรับ" });
  raw.prepare("UPDATE shops SET status = 'pending', signup_code = 'GIFT200', token_balance = 0 WHERE id = 's1'").run();
  assert.equal(await giveCodeTokens(env, "s1", "GIFT200", 200), false);
  raw.prepare("UPDATE shops SET status = 'approved' WHERE id = 's1'").run();
  assert.equal(await giveCodeTokens(env, "s1", "GIFT200", 200), true);
  assert.equal(await giveCodeTokens(env, "s1", "GIFT200", 200), false);
  assert.equal(shop().token_balance, 200);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM token_ledger WHERE kind = 'signup_code'").get() as { n: number }).n, 1);
});

test("เลขที่บิลเรียงในเดือน เลขใบเสร็จเรียงตามเดือนที่รับเงิน ย้อนแล้วจ่ายใหม่ได้เลขเดิม", async () => {
  const add = raw.prepare(
    "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at, approved_at) VALUES (?, ?, ?, '0', 'x', 'approved', ?, ?)"
  );
  for (const i of [2, 3]) {
    raw.prepare("INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)").run(`u${i}`, `o${i}@example.com`, NOW);
    add.run(`s${i}`, `u${i}`, `ร้าน ${i}`, NOW, monthStart("2026-01"));
  }
  raw.prepare("UPDATE shops SET free_until = ? WHERE id = 's3'").run(LAST);
  await ensureFeesForMonth(env, LAST);
  const be = (m: string) => `${Number(m.slice(0, 4)) + 543}-${m.slice(5)}`;
  const all = () =>
    raw.prepare("SELECT id, shop_id, bill_no, receipt_no, pay_token FROM platform_fees ORDER BY shop_id").all() as Record<string, string | null>[];
  assert.deepEqual(
    all()
      .map((f) => f.bill_no)
      .sort(),
    [`KTN-${be(LAST)}-0001`, `KTN-${be(LAST)}-0002`, null].sort()
  );
  const [a, b, free] = all();
  assert.equal(free.bill_no, null);
  assert.ok(await payBill(env, b.id!));
  assert.ok(await payBill(env, a.id!));
  assert.equal(all()[1].receipt_no, `RC-${be(THIS)}-0001`);
  assert.equal(all()[0].receipt_no, `RC-${be(THIS)}-0002`);
  // ย้อนแล้วใบเสร็จไม่แสดง · จ่ายใหม่ได้เลขเดิม ไม่ข้ามเลข
  raw.prepare("UPDATE platform_fees SET slip_status = 'approved', check_result = '{\"auto_passed\":true}' WHERE id = ?").run(b.id!);
  assert.ok(await rejectBillSlip(env, b.id!, "เงินไม่เข้า"));
  assert.equal((await call("GET", `/api/bills/${b.pay_token}`)).json.bill.receipt_no, null);
  assert.ok(await payBill(env, b.id!));
  const r = await call("GET", `/api/bills/${b.pay_token}`);
  assert.equal(r.json.bill.receipt_no, `RC-${be(THIS)}-0001`);
  assert.equal(r.json.tiers.at(-1).max, null);
  assert.deepEqual(r.json.issuer, { name: "", address: "", tax_id: "" });
});
