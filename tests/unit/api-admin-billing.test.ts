/** แอดมิน: Token โค้ดร้านใหม่ ค่าบริการ และแบนเนอร์ ผ่าน API จริง · ยอดในสมุดตรงกับยอดคงเหลือ กดซ้ำได้ผลครั้งเดียว (สิทธิ์ทุกคำสั่งดู api-permissions) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, type App } from "./helpers/app.ts";
import { bkkMonth, prevMonth } from "../../worker/lib/bkk-time.ts";

const thisMonth = bkkMonth(Math.floor(Date.now() / 1000));
const fee = (a: App, row: Record<string, unknown> = {}) =>
  a.insert("platform_fees", {
    id: "f1",
    shop_id: "s1",
    month: "2026-01",
    completed_orders: 10,
    tier: 1,
    fee: 100,
    due_at: a.t + 86400,
    created_at: a.t - 86400,
    pay_token: "tok1",
    ...row,
  });
const feeRow = (a: App, id = "f1") => a.one("SELECT status, slip_status, paid_at, receipt_no, admin_note, due_at FROM platform_fees WHERE id = ?", id);
const banner = (a: App, row: Record<string, unknown> = {}) =>
  a.insert("ad_banners", {
    id: "b1",
    shop_id: "s1",
    image_key: "k",
    price: 0,
    starts_at: a.t,
    ends_at: a.t + 7 * 86400,
    created_at: a.t,
    review: "pending",
    billing: "per_view",
    daily_budget: 40,
    ...row,
  });
const bannerRow = (a: App, id = "b1") => a.one("SELECT status, review, review_note, starts_at, ends_at FROM ad_banners WHERE id = ?", id);
const audits = (a: App) => a.all("SELECT detail FROM admin_audit").map((x) => x.detail);

test("ตั้งค่าแพลตฟอร์ม: ค่านอกช่วงไม่บันทึกอะไรเลย · ช่องที่ไม่รู้จักและวันเริ่มคิดเงินแก้ทางนี้ไม่ได้", async () => {
  const a = await makeApp();
  const saved = () => Object.fromEntries(a.all("SELECT key, value FROM platform_settings").map((r) => [r.key, r.value]));
  const before = saved();
  await a.expect(400, "admin", "PUT", "/admin/settings", { ad_order_price: 3, banner_slots: 21 });
  await a.expect(400, "admin", "PUT", "/admin/settings", { cpc_price: "abc" });
  await a.expect(400, "admin", "PUT", "/admin/settings", { topup_promptpay_id: "123" });
  await a.expect(400, "admin", "PUT", "/admin/settings", { issuer_tax_id: "12" });
  assert.deepEqual(saved(), before);
  const r = await a.expect(200, "admin", "PUT", "/admin/settings", {
    ad_order_price: 3,
    topup_promptpay_id: "089-999-9999",
    topup_promptpay_name: " กินแถวนี้ ",
    billing_from: "2020-01",
    zzz: 1,
  });
  assert.deepEqual([r.settings.ad_order_price, r.settings.topup_promptpay_name], [3, "กินแถวนี้"]);
  assert.deepEqual(saved(), { ...before, ad_order_price: "3", topup_promptpay_id: "0899999999", topup_promptpay_name: "กินแถวนี้" });
});

test("ปรับ Token ด้วยมือ: ต้องมีเหตุผล · หักเกินยอดไม่ได้ · ทุกครั้งลงสมุด", async () => {
  const a = await makeApp();
  const path = "/admin/shops/s1/tokens";
  for (const b of [{}, { amount: 10 }, { amount: 0, note: "x" }, { amount: 100001, note: "x" }]) await a.expect(400, "admin", "POST", path, b);
  await a.expect(200, "admin", "POST", path, { amount: 50, note: "ชดเชย" });
  assert.equal(a.balance(), 550);
  await a.expect(409, "admin", "POST", path, { amount: -551, note: "หัก" });
  assert.equal(a.balance(), 550);
  await a.expect(200, "admin", "POST", path, { amount: -550, note: "หัก" });
  assert.equal(a.balance(), 0);
  assert.deepEqual(
    a.ledger().map((l) => [l.delta, l.kind]),
    [
      [50, "admin_adjust"],
      [-550, "admin_adjust"],
    ]
  );
  assert.equal(a.balance("s2"), 500);
});

test("โค้ดร้านใหม่: ตรวจทุกช่อง · ซ้ำกับโค้ดเดิมหรือรหัสชวนไม่ได้ · เปิดปิดได้", async () => {
  const a = await makeApp();
  const ok = { code: "NEW2027", months: 2, tokens: 100, title: "เปิดร้าน", max_shops: 10, days: 30 };
  for (const bad of [{ code: "ab" }, { months: 25 }, { tokens: 10001 }, { months: 0, tokens: 0 }, { max_shops: 0 }, { days: 366 }])
    await a.expect(400, "admin", "POST", "/admin/shop-codes", { ...ok, ...bad });
  a.run("UPDATE shops SET ref_code = 'FRIEND1' WHERE id = 's1'");
  await a.expect(409, "admin", "POST", "/admin/shop-codes", { ...ok, code: "friend1" });
  const r = await a.expect(200, "admin", "POST", "/admin/shop-codes", ok);
  assert.deepEqual([r.codes.length, r.codes[0].code, r.codes[0].tokens, r.codes[0].active], [1, "NEW2027", 100, 1]);
  await a.expect(409, "admin", "POST", "/admin/shop-codes", { ...ok, tokens: 9000 });
  assert.equal(a.one("SELECT tokens FROM shop_codes WHERE code = 'NEW2027'").tokens, 100, "ออกซ้ำไม่ทับของเดิม");

  await a.expect(404, "admin", "POST", "/admin/shop-codes/NONE/active", { active: false });
  for (const active of [false, true]) {
    await a.expect(200, "admin", "POST", "/admin/shop-codes/NEW2027/active", { active });
    assert.equal(a.one("SELECT active FROM shop_codes WHERE code = 'NEW2027'").active, active ? 1 : 0);
  }
});

test("ออกบิล: เดือนที่ยังไม่จบออกไม่ได้ · กดซ้ำไม่ได้บิลซ้ำ · ระบบคิดเงินปิดอยู่ = บิล 0 บาท", async () => {
  const a = await makeApp();
  const month = prevMonth(thisMonth);
  for (const m of [undefined, "2026-13", thisMonth]) await a.expect(400, "admin", "POST", "/admin/billing/generate", { month: m });
  assert.equal((await a.expect(200, "admin", "POST", "/admin/billing/generate", { month })).created, 2);
  assert.equal((await a.expect(200, "admin", "POST", "/admin/billing/generate", { month })).created, 0);
  assert.equal((await a.expect(200, "admin", "POST", "/admin/billing/run")).created, 0, "งานประจำวันไม่ออกซ้ำ");
  assert.deepEqual(
    a.all("SELECT shop_id, fee, status, free FROM platform_fees ORDER BY shop_id"),
    ["s1", "s2"].map((shop_id) => ({ shop_id, fee: 0, status: "waived", free: 1 }))
  );
});

test("เปิดปิดระบบคิดเงิน: เริ่มคิดเดือนถัดไป · เปิดซ้ำไม่แจ้งซ้ำ · ปิดแล้วร้านที่ถูกปิดกลับมา", async () => {
  const a = await makeApp();
  await a.expect(400, "admin", "POST", "/admin/billing/switch", { on: "yes" });
  const on = await a.expect(200, "admin", "POST", "/admin/billing/switch", { on: true });
  assert.ok(on.settings.billing_from > thisMonth);
  await a.expect(200, "admin", "POST", "/admin/billing/switch", { on: true });
  assert.equal(a.notes("owner", "bill").length, 1);
  a.setting("topup_promptpay_id", "0899999999");
  fee(a, { status: "overdue", due_at: a.t - 1 });
  a.run("UPDATE shops SET fee_overdue = 1 WHERE id = 's1'");
  await a.expect(200, "admin", "POST", "/admin/billing/switch", { on: false });
  assert.equal(a.one("SELECT fee_overdue FROM shops WHERE id = 's1'").fee_overdue, 0);
  assert.equal(a.one("SELECT value FROM platform_settings WHERE key = 'billing_from'").value, "");
});

test("บิลค่าบริการ: ยกเว้นหรือรับเงินได้เฉพาะที่ค้าง กดซ้ำไม่ได้ · ร้านกลับมาเปิด · ได้เลขใบเสร็จ", async () => {
  const a = await makeApp();
  a.setting("topup_promptpay_id", "0899999999");
  a.setting("billing_from", "2026-01");
  fee(a, { status: "overdue", due_at: a.t - 10 });
  fee(a, { id: "f2", month: "2026-02", pay_token: "tok2" });
  a.run("UPDATE shops SET fee_overdue = 1 WHERE id = 's1'");
  await a.expect(200, "admin", "POST", "/admin/fees/f1/paid");
  assert.equal(feeRow(a).status, "paid");
  assert.match(feeRow(a).receipt_no, /^RC-\d{4}-\d{2}-0001$/);
  assert.equal(a.one("SELECT fee_overdue FROM shops WHERE id = 's1'").fee_overdue, 0);
  await a.expect(409, "admin", "POST", "/admin/fees/f1/paid");
  await a.expect(409, "admin", "POST", "/admin/fees/f1/waive");
  assert.equal(feeRow(a).status, "paid");
  await a.expect(200, "admin", "POST", "/admin/fees/f2/waive");
  assert.equal(feeRow(a, "f2").status, "waived");
  for (const p of ["waive", "paid", "reject"]) {
    await a.expect(409, "admin", "POST", `/admin/fees/f2/${p}`);
    await a.expect(409, "admin", "POST", `/admin/fees/none/${p}`);
  }
  assert.equal(a.balance(), 500, "ค่าบริการเป็นเงินบาท ไม่หัก Token");
});

test("สลิปบิลไม่ผ่าน: กลับไปรอจ่ายพร้อมเหตุผล ได้เวลาเพิ่ม และแจ้งร้านครั้งเดียว · แอดมินรับเงินเองแล้วย้อนไม่ได้", async () => {
  const a = await makeApp();
  fee(a, { slip_status: "pending", slip_key: "k" });
  await a.expect(200, "admin", "POST", "/admin/fees/f1/reject", { note: "ยอดไม่ตรง" });
  assert.deepEqual([feeRow(a).status, feeRow(a).slip_status, feeRow(a).admin_note], ["unpaid", "rejected", "ยอดไม่ตรง"]);
  assert.ok(feeRow(a).due_at >= a.t + 2 * 86400);
  assert.match(a.notes("owner", "bill")[0].body, /ยอดไม่ตรง/);
  await a.expect(409, "admin", "POST", "/admin/fees/f1/reject");
  assert.equal(a.notes("owner", "bill").length, 1);
  await a.expect(200, "admin", "POST", "/admin/fees/f1/paid");
  await a.expect(409, "admin", "POST", "/admin/fees/f1/reject");
  assert.equal(feeRow(a).status, "paid");
});

test("ให้ใช้ฟรีเพิ่ม: ครั้งละ 1–12 เดือน · ต่อจากช่วงเดิม · ร้านที่ยังไม่อนุมัติไม่ได้", async () => {
  const a = await makeApp();
  const path = "/admin/shops/s1/free-months";
  for (const months of [0, 13, "x"]) await a.expect(400, "admin", "POST", path, { months });
  await a.expect(404, "admin", "POST", "/admin/shops/none/free-months", { months: 1 });
  assert.equal((await a.expect(200, "admin", "POST", path, { months: 1 })).free_until, thisMonth, "หมดไปแล้ว = เริ่มเดือนนี้");
  assert.ok((await a.expect(200, "admin", "POST", path, { months: 1 })).free_until > thisMonth);
  a.run("UPDATE shops SET status = 'pending' WHERE id = 's2'");
  await a.expect(404, "admin", "POST", "/admin/shops/s2/free-months", { months: 1 });
});

test("ตรวจแบนเนอร์: ผ่านแล้วเริ่มแสดงและแจ้งร้าน · ตรวจซ้ำไม่ได้ · ช่องแบบเหมาเต็มต้องรอ", async () => {
  const a = await makeApp();
  banner(a, { starts_at: a.t - 1000 });
  await a.expect(200, "admin", "POST", "/admin/banners/b1/approve");
  assert.equal(bannerRow(a).review, "approved");
  assert.ok(bannerRow(a).starts_at >= a.t);
  assert.equal(a.notes("owner", "banner_review").length, 1);
  await a.expect(409, "admin", "POST", "/admin/banners/b1/approve");
  await a.expect(409, "admin", "POST", "/admin/banners/b1/reject", { note: "x" });
  await a.expect(409, "admin", "POST", "/admin/banners/none/approve");
  assert.equal(a.notes("owner", "banner_review").length, 1);
  a.setting("banner_slots", "0");
  banner(a, { id: "b2", shop_id: "s2", billing: "flat", price: 300 });
  await a.expect(409, "admin", "POST", "/admin/banners/b2/approve");
  assert.equal(bannerRow(a, "b2").review, "pending");
});

test("แบนเนอร์ไม่ผ่าน: ต้องบอกเหตุผล · แบบเหมาคืน Token ครั้งเดียว · แบบคิดตามการแสดงไม่มีอะไรคืน", async () => {
  const a = await makeApp();
  banner(a, { billing: "flat", price: 300 });
  await a.expect(400, "admin", "POST", "/admin/banners/b1/reject", {});
  assert.equal((await a.expect(200, "admin", "POST", "/admin/banners/b1/reject", { note: "รูปไม่ชัด" })).refund, 300);
  await a.expect(409, "admin", "POST", "/admin/banners/b1/reject", { note: "รูปไม่ชัด" });
  assert.equal(a.balance(), 800);
  assert.deepEqual(a.ledger(), [{ delta: 300, kind: "ad_refund", ref: "b1" }]);
  assert.match(a.notes("owner", "banner_review")[0].body, /รูปไม่ชัด.*300/);
  banner(a, { id: "b2", shop_id: "s2" });
  assert.equal((await a.expect(200, "admin", "POST", "/admin/banners/b2/reject", { note: "x" })).refund, 0);
  assert.equal(a.balance("s2"), 500);
});

test("ยกเลิกแบนเนอร์ที่แสดงอยู่: คืน Token ตามวันที่เหลือเมื่อเลือกคืน · ยกเลิกซ้ำไม่คืนซ้ำ", async () => {
  const a = await makeApp();
  const live = { review: "approved", billing: "flat", price: 700, starts_at: a.t - 7 * 43200, ends_at: a.t + 7 * 43200 };
  banner(a, live);
  banner(a, { ...live, id: "b2", shop_id: "s2" });
  banner(a, { id: "b3", shop_id: "s2" });
  const r = await a.expect(200, "admin", "POST", "/admin/banners/b1/cancel", { refund: true });
  assert.ok(r.refund >= 349 && r.refund <= 350, `เหลือครึ่งทาง คืนครึ่งหนึ่ง (${r.refund})`);
  assert.equal(a.balance(), 500 + r.refund);
  await a.expect(404, "admin", "POST", "/admin/banners/b1/cancel", { refund: true });
  assert.equal(a.balance(), 500 + r.refund);
  assert.equal((await a.expect(200, "admin", "POST", "/admin/banners/b2/cancel")).refund, 0);
  assert.equal(a.balance("s2"), 500);
  await a.expect(404, "admin", "POST", "/admin/banners/b3/cancel", { refund: true });
});

test("เงินที่แอดมินเปลี่ยนมีบันทึกว่าใครทำอะไร", async () => {
  const a = await makeApp();
  fee(a);
  await a.expect(200, "admin", "POST", "/admin/fees/f1/paid");
  await a.expect(200, "admin", "POST", "/admin/shops/s1/free-months", { months: 2 });
  await a.expect(200, "admin", "POST", "/admin/shops/s1/tokens", { amount: 5, note: "ทดลอง" });
  assert.equal(audits(a).length, 3);
  assert.match(audits(a).join(), /เงินเข้าแล้ว/);
  assert.match(audits(a).join(), /ฟรีเพิ่ม 2 เดือน/);
});
