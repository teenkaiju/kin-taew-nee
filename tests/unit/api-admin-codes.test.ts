/** แอดมินเรื่องโค้ดและเงินที่แพลตฟอร์มออก: โค้ดร้าน โค้ดแจกลูกค้า ชวนเพื่อน ส่วนลดเติม Token โอนคืนร้าน และทวงบิล (สิทธิ์ทุกคำสั่งดู api-permissions) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, type App } from "./helpers/app.ts";

const audits = (a: App) => a.all("SELECT detail FROM admin_audit WHERE status < 400 ORDER BY created_at, rowid").map((x) => x.detail as string);
const count = (a: App, table: string, where = "1") => a.one(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).n as number;

test("ระงับโค้ดร้าน: ต้องบอกเหตุผล · โค้ดหยุดใช้และแจ้งเจ้าของ · ยกเลิกระงับแล้วร้านต้องเปิดเอง", async () => {
  const a = await makeApp();
  a.insert("discount_codes", { id: "d1", shop_id: "s1", code: "LESS10", kind: "baht", value: 1000, starts_at: a.t - 60, created_at: a.t, updated_at: a.t });
  const row = () => ({ ...a.one("SELECT active, admin_suspended_at IS NOT NULL AS stop, admin_suspend_reason AS why FROM discount_codes") });
  const quote = async () =>
    (await a.expect(200, "customer", "POST", "/quote", { shopId: "s1", method: "pickup", items: [{ id: "m1", qty: 1 }], discountCode: "LESS10" })).discount;
  assert.equal(await quote(), 1000);
  const path = "/admin/discount-codes/d1";
  await a.expect(400, "admin", "POST", `${path}/suspend`, { reason: "งง" });
  await a.expect(404, "admin", "POST", "/admin/discount-codes/none/suspend", { reason: "ใช้ผิดปกติ" });
  await a.expect(404, "admin", "POST", `${path}/unsuspend`);
  assert.deepEqual(row(), { active: 1, stop: 0, why: null });
  await a.expect(200, "admin", "POST", `${path}/suspend`, { reason: "ใช้ผิดปกติ" });
  assert.deepEqual(row(), { active: 0, stop: 1, why: "ใช้ผิดปกติ" });
  assert.equal(await quote(), 0);
  assert.deepEqual([a.notes("owner", "code_suspended").length, a.notes("owner2").length], [1, 0]);
  await a.expect(200, "admin", "POST", `${path}/unsuspend`);
  assert.deepEqual(row(), { active: 0, stop: 0, why: null });
  await a.expect(404, "admin", "POST", `${path}/unsuspend`);
});

test("ชวนเพื่อน: ค่าผิดช่องเดียวไม่บันทึกเลย · ส่งบางช่อง ช่องอื่นคงเดิม", async () => {
  const a = await makeApp();
  const put = (status: number, b: unknown) => a.expect(status, "admin", "PUT", "/admin/invite", b);
  const before = (await put(200, {})).settings;
  for (const b of [
    { enabled: true, friend_amount: -1 },
    { enabled: true, friend_amount: 100001 },
    { enabled: true, reward_days: 366 },
    { enabled: true, max_per_month: 1001 },
  ])
    await put(400, b);
  assert.deepEqual((await put(200, {})).settings, before);
  assert.deepEqual((await put(200, { enabled: true, friend_amount: 1500 })).settings, { ...before, enabled: true, friend_amount: 1500 });
});

test("โค้ดแจกลูกค้า: ออก แก้ ปิด · ชื่อซ้ำไม่ออก · ลดจำนวนต่ำกว่าที่ใช้ไปแล้วไม่ได้ · ร้านที่เลือกไม่ได้ไม่ออก", async () => {
  const a = await makeApp();
  const b = { code: "APP20", baht: 20, min_baht: 50, max_uses: 5, days: 7 };
  const add = (status: number, x: Record<string, unknown> = {}) => a.expect(status, "admin", "POST", "/admin/customer-codes", { ...b, ...x });
  for (const x of [{ code: "A" }, { baht: 501 }, { max_uses: 0 }, { days: 366 }, { shop_ids: [] }]) await add(400, x);
  await add(409, { shop_ids: ["s1", "none"] });
  assert.equal(count(a, "platform_codes"), 0);
  await add(200, { shop_ids: ["s1"] });
  await add(409);
  const code = () => ({ ...a.one("SELECT id, amount, min_order, max_uses, active FROM platform_codes") });
  const { id, ...first } = code();
  assert.deepEqual(first, { amount: 2000, min_order: 5000, max_uses: 5, active: 1 });
  assert.deepEqual(a.all("SELECT shop_id FROM platform_code_shops"), [{ shop_id: "s1" }]);
  for (const o of ["u1", "u2"])
    a.order({ id: o, platform_code_id: id, platform_discount: 2000, paid_at: a.t, customer_id: o === "u1" ? a.id.customer : a.id.other });
  const put = (status: number, x: unknown, i = id) => a.expect(status, "admin", "PUT", `/admin/customer-codes/${i}`, x);
  await put(404, { max_uses: 9 }, "none");
  for (const x of [{}, { max_uses: 0 }, { shop_ids: [] }]) await put(400, x);
  await put(409, { max_uses: 1 });
  await put(409, { shop_ids: ["none"] });
  await put(200, { max_uses: 2, shop_ids: null, baht: 500 });
  // ส่วนลดที่ลูกค้าเห็นไปแล้วแก้ไม่ได้
  assert.deepEqual(code(), { id, ...first, max_uses: 2 });
  assert.equal(count(a, "platform_code_shops"), 0);
  const active = `/admin/customer-codes/${id}/active`;
  await a.expect(400, "admin", "POST", active, { active: "no" });
  await a.expect(404, "admin", "POST", "/admin/customer-codes/none/active", { active: false });
  for (let i = 0; i < 2; i++) await a.expect(200, "admin", "POST", active, { active: false });
  assert.equal(code().active, 0);
});

test("ส่วนลดเติม Token: สร้างแล้วร้านที่เลือกได้ราคาใหม่ ร้านอื่นราคาเดิม · ปิดแล้วเลิกลด", async () => {
  const a = await makeApp();
  const b = { name: "เปิดเทอม", kind: "pct", value: 10, min: 100, audience: "some", shop_ids: ["s1"], per_shop: 1 };
  const add = (status: number, x: Record<string, unknown> = {}) => a.expect(status, "admin", "POST", "/admin/token-promos", { ...b, ...x });
  for (const x of [{ name: "" }, { value: 0 }, { kind: "free" }, { shop_ids: [] }, { starts: "31/12/2026" }]) await add(400, x);
  await add(409, { shop_ids: ["none"] });
  assert.deepEqual([count(a, "token_promos"), count(a, "token_promo_shops")], [0, 0]);
  await add(200);
  const id = a.one("SELECT id FROM token_promos").id;
  const promos = async (w: "owner" | "owner2") => (await a.expect(200, w, "GET", "/shop/token-promos")).promos.length;
  assert.deepEqual([await promos("owner"), await promos("owner2")], [1, 0]);
  const active = `/admin/token-promos/${id}/active`;
  await a.expect(400, "admin", "POST", active, {});
  await a.expect(404, "admin", "POST", "/admin/token-promos/none/active", { active: false });
  await a.expect(200, "admin", "POST", active, { active: false });
  assert.equal(await promos("owner"), 0);
  await a.expect(200, "admin", "POST", active, { active: true });
  assert.equal(await promos("owner"), 1);
});

test("ไม่ให้เติม Token ผ่าน: ร้านไม่ได้ Token · รายการที่ตัดสินไปแล้วกดซ้ำหรือกลับมาให้ผ่านไม่ได้", async () => {
  const a = await makeApp();
  const topup = (id: string, status: string) => a.insert("token_topups", { id, shop_id: "s1", amount: 100, qr_payload: "x", status, created_at: a.t });
  topup("t1", "pending");
  topup("t2", "awaiting_slip");
  topup("t3", "approved");
  const rows = () => a.all("SELECT status, admin_note FROM token_topups ORDER BY id").map((r) => [r.status, r.admin_note]);
  for (const id of ["t2", "t3", "none"]) await a.expect(409, "admin", "POST", `/admin/topups/${id}/reject`);
  await a.expect(200, "admin", "POST", "/admin/topups/t1/reject", { note: " ยอดไม่ตรง " });
  for (const act of ["reject", "approve"]) await a.expect(409, "admin", "POST", `/admin/topups/t1/${act}`);
  assert.deepEqual(rows(), [
    ["rejected", "ยอดไม่ตรง"],
    ["awaiting_slip", null],
    ["approved", null],
  ]);
  assert.deepEqual([a.balance(), a.ledger()], [500, []]);
});

test("โอนคืนร้าน: ยอดคิดจากออเดอร์ที่ค้างของร้านนั้น · บันทึกซ้ำไม่ได้ ออเดอร์ไม่ถูกนับสองรอบ", async () => {
  const a = await makeApp();
  const due = (o: Record<string, unknown>) =>
    a.order({ status: "completed", paid_at: a.t - 2 * 86400, created_at: a.t - 2 * 86400, platform_discount: 1500, ...o });
  due({});
  due({ platform_discount: 500 });
  due({ status: "rejected" });
  due({ paid_at: null });
  due({ shop_id: "s2" });
  const pay = (status: number, b: unknown) => a.expect(status, "admin", "POST", "/admin/paybacks", b);
  await pay(400, {});
  await pay(400, { shop_id: "s1", slip_ref: "12" });
  await pay(409, { shop_id: "none", slip_ref: "REF123" });
  assert.equal(count(a, "paybacks"), 0);
  const r = await pay(200, { shop_id: "s1", slip_ref: "REF123" });
  assert.deepEqual([r.amount, r.order_count], [2000, 2]);
  await pay(409, { shop_id: "s1", slip_ref: "REF123" });
  assert.deepEqual(a.all("SELECT shop_id, amount, order_count, slip_ref, paid_by FROM paybacks"), [
    { shop_id: "s1", amount: 2000, order_count: 2, slip_ref: "REF123", paid_by: a.id.admin },
  ]);
  assert.equal(count(a, "orders", "payback_id IS NOT NULL"), 2);
  assert.deepEqual([a.notes("owner", "payback").length, a.notes("owner2", "payback").length], [1, 0]);
});

const fee = (a: App, id: string, row: Record<string, unknown> = {}) =>
  a.insert("platform_fees", {
    id,
    shop_id: "s1",
    month: "2026-10",
    completed_orders: 10,
    tier: 1,
    fee: 100,
    due_at: a.t + 86400,
    created_at: a.t - 86400,
    ...row,
  });

test("ทวงบิล: ส่งเข้าแชทและแจ้งเจ้าของ · บิลที่จ่ายแล้วหรือใช้ฟรีทวงไม่ได้ · ข้อความไม่มีลิงก์จ่าย", async () => {
  const a = await makeApp();
  fee(a, "f1", { pay_token: "tok1" });
  fee(a, "f2", { month: "2026-09", status: "paid" });
  fee(a, "f3", { month: "2026-08", free: 1 });
  for (const id of ["f2", "f3", "none"]) await a.expect(409, "admin", "POST", `/admin/fees/${id}/tell`);
  assert.equal(count(a, "support_messages"), 0);
  await a.expect(200, "admin", "POST", "/admin/fees/f1/tell");
  assert.deepEqual([count(a, "support_messages", "shop_id = 's1' AND sender = 'team'"), a.notes("owner", "bill").length], [1, 1]);
  const seen = JSON.stringify(await a.expect(200, "owner", "GET", "/shop/support"));
  assert.ok(seen.includes("บิลค่าบริการ") && !seen.includes("tok1"));
});

test("เลื่อนกำหนดบิล: นับจากวันที่ช้ากว่า · บิลเลยกำหนดกลับมาเป็นรอจ่ายและร้านพ้นสถานะค้าง · จ่ายแล้วเลื่อนไม่ได้", async () => {
  const a = await makeApp();
  a.run("UPDATE shops SET fee_overdue = 1 WHERE id = 's1'");
  fee(a, "f1", { status: "overdue", due_at: a.t - 5 * 86400 });
  fee(a, "f2", { month: "2026-09", status: "paid" });
  await a.expect(409, "admin", "POST", "/admin/fees/f2/extend");
  const r = await a.expect(200, "admin", "POST", "/admin/fees/f1/extend");
  assert.ok(Math.abs(r.due_at - (a.t + 7 * 86400)) < 5);
  assert.equal(a.one("SELECT status FROM platform_fees WHERE id = 'f1'").status, "unpaid");
  assert.equal(a.one("SELECT fee_overdue AS n FROM shops WHERE id = 's1'").n, 0);
  assert.equal((await a.expect(200, "admin", "POST", "/admin/fees/f1/extend")).due_at, r.due_at + 7 * 86400);
});

test("เตือนบิลทุกร้าน: วันละครั้ง · ร้านที่แนบสลิปรอตรวจไม่โดนเตือน · ไม่มีร้านค้างไม่กินสิทธิ์วันนี้", async () => {
  const a = await makeApp();
  await a.expect(409, "admin", "POST", "/admin/bills/remind");
  fee(a, "f1");
  fee(a, "f2", { shop_id: "s2", slip_status: "pending" });
  const r = await a.expect(200, "admin", "POST", "/admin/bills/remind");
  assert.equal(r.n, 1);
  await a.expect(409, "admin", "POST", "/admin/bills/remind");
  assert.deepEqual([a.notes("owner", "bill").length, a.notes("owner2", "bill").length], [1, 0]);
  assert.deepEqual(audits(a), ["เตือนบิลค้างจ่าย 1 ใบ"]);
});
