/** แชทออเดอร์และเรื่องเงินของออเดอร์: กำลังพิมพ์ ส่งรูป ยินยอมให้ดูสลิป แจ้งเงินไม่เข้า และรับเงินคืน (กดพร้อมกันดู money-status-race) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { imageForm, makeApp } from "./helpers/app.ts";

test("กำลังพิมพ์: ขึ้นให้อีกฝั่งเห็น · คนนอกออเดอร์และแอดมินส่งไม่ได้ · แชทปิดแล้วไม่บันทึก", async () => {
  const a = await makeApp();
  const o = a.order();
  const path = `/orders/${o}/typing`;
  const at = (id = o) => ({ ...a.one("SELECT typing_customer_at > 0 AS customer, typing_shop_at > 0 AS shop FROM orders WHERE id = ?", id) });
  await a.refuse(404, ["other", "owner2", "front2", "admin"], "POST", path);
  assert.deepEqual(at(), { customer: 0, shop: 0 });
  await a.expect(200, "customer", "POST", path);
  assert.deepEqual(at(), { customer: 1, shop: 0 });
  assert.equal((await a.expect(200, "owner", "GET", `/orders/${o}/messages`)).peer_typing, true);
  await a.expect(200, "front", "POST", path);
  assert.deepEqual(at(), { customer: 1, shop: 1 });
  const old = a.order({ status: "completed", updated_at: a.t - 2 * 86400 });
  await a.expect(200, "customer", "POST", `/orders/${old}/typing`);
  assert.deepEqual(at(old), { customer: 0, shop: 0 });
});

test("ส่งรูปในแชท: เก็บรูปและแจ้งอีกฝั่ง · ไม่ใช่รูป แชทปิด หรือถูกบล็อก ส่งไม่ได้และไม่มีไฟล์ค้าง · ส่งซ้ำได้ข้อความเดียว", async () => {
  const a = await makeApp();
  const o = a.order();
  const path = `/orders/${o}/messages/photo`;
  const rows = () => a.all("SELECT sender, kind FROM order_messages WHERE order_id = ?", o);
  await a.refuse(404, ["other", "owner2", "admin"], "POST", path, imageForm());
  await a.expect(400, "customer", "POST", path, imageForm(new File(["ไม่ใช่รูป"], "a.png", { type: "image/png" })));
  const old = a.order({ status: "completed", updated_at: a.t - 2 * 86400 });
  await a.expect(409, "customer", "POST", `/orders/${old}/messages/photo`, imageForm());
  assert.deepEqual([rows(), a.files.size], [[], 0]);
  const send = (n: string) => a.call("customer", "POST", path, imageForm(), { "X-Send-Id": "11111111-1111-4111-8111-111111111111", "X-Send-Try": n });
  const one = await send("1");
  const two = await send("2");
  assert.deepEqual([one.status, two.status, one.json.id], [200, 200, two.json.id]);
  assert.deepEqual([rows(), a.files.size], [[{ sender: "customer", kind: "image" }], 1]);
  assert.equal(a.notes("owner", "chat").length, 1);
  await a.expect(200, "front", "POST", path, imageForm());
  assert.equal(a.notes("customer", "chat").length, 1);
  await a.expect(200, "customer", "POST", "/shops/s1/block");
  await a.expect(403, "owner", "POST", path, imageForm());
  assert.equal(rows().length, 2);
});

test("ยินยอมให้ทีมงานดูสลิป: เฉพาะเจ้าของสลิป · แอดมินเปิดได้หลังยินยอมเท่านั้น", async () => {
  const a = await makeApp();
  const o = a.order({ status: "completed", paid_at: a.t - 100, slip_key: "slips/x.png" });
  a.files.set("slips/x.png", new Uint8Array([1, 2, 3]).buffer);
  const path = `/orders/${o}/dispute/share-slip`;
  await a.expect(409, "customer", "POST", path);
  a.insert("disputes", { id: "d1", kind: "payment_not_received", order_id: o, shop_id: "s1", customer_id: a.id.customer, created_at: a.t });
  await a.refuse(404, ["other", "owner2"], "POST", path);
  await a.expect(409, "owner", "POST", path);
  await a.expect(403, "admin", "GET", "/admin/disputes/d1/slip");
  assert.equal(a.one("SELECT slip_shared_at AS x FROM disputes").x, null);
  await a.expect(200, "customer", "POST", path);
  const first = a.one("SELECT slip_shared_at AS x FROM disputes").x;
  a.run("UPDATE disputes SET slip_shared_at = ?", first - 50);
  await a.expect(200, "customer", "POST", path);
  assert.equal(a.one("SELECT slip_shared_at AS x FROM disputes").x, first - 50);
  await a.expect(200, "admin", "GET", "/admin/disputes/d1/slip");
});

test("ร้านแจ้งว่าเงินไม่เข้า: เปิดเรื่องเดียวต่อออเดอร์ แจ้งแอดมินครั้งเดียว · ก่อนยืนยันเงินหรือเกิน 7 วันแจ้งไม่ได้", async () => {
  const a = await makeApp();
  const verify = () => a.one("SELECT verify_mode AS v FROM users WHERE id = ?", a.id.customer).v;
  const path = (o: string) => `/shop/orders/${o}/not-paid`;
  const o = a.order({ status: "completed", paid_at: a.t - 100 });
  await a.expect(409, "owner", "POST", path(a.order()));
  await a.expect(409, "owner", "POST", path(a.order({ status: "completed", paid_at: a.t - 8 * 86400 })));
  await a.expect(404, "owner2", "POST", path(o));
  // เรื่องเงินเข้าไม่เข้า พนักงานหน้าร้านกดแทนเจ้าของไม่ได้
  await a.expect(403, "front", "POST", path(o));
  assert.deepEqual([verify(), a.one("SELECT COUNT(*) AS n FROM disputes").n], [0, 0]);
  for (let i = 0; i < 2; i++) await a.expect(200, "owner", "POST", path(o), { note: "เช็กแล้วไม่มี" });
  assert.deepEqual(a.all("SELECT kind, order_id, status, note FROM disputes"), [
    { kind: "payment_not_received", order_id: o, status: "open", note: "เช็กแล้วไม่มี" },
  ]);
  assert.equal(verify(), 1);
  assert.equal(a.notes("admin").length, 1);
});

for (const outcome of ["ok", "fake", "unclear"])
  test(`แอดมินปิดเรื่องเงินไม่เข้าแล้ว (${outcome}): ร้านแจ้งซ้ำไม่ได้ ลูกค้าไม่ติดธงใหม่ และผลเดิมไม่ถูกทับ`, async () => {
    const a = await makeApp();
    const o = a.order({ status: "completed", paid_at: a.t - 100 });
    const path = `/shop/orders/${o}/not-paid`;
    const report = async () => (await a.expect(200, "owner", "GET", "/shop/orders")).orders.find((x: { id: string }) => x.id === o).not_paid_report;
    assert.equal(await report(), null);
    await a.expect(200, "owner", "POST", path);
    assert.equal(await report(), "open");
    const id = a.one("SELECT id FROM disputes").id;
    await a.expect(200, "admin", "POST", `/admin/disputes/${id}/resolve`, { outcome });
    assert.equal(await report(), "closed");
    // ลูกค้าสั่งปกติจนธงหายแล้ว
    a.run("UPDATE users SET verify_mode = 0, clean_orders_since_flag = 4 WHERE id = ?", a.id.customer);
    const all = () => [
      a.all("SELECT * FROM disputes"),
      a.one("SELECT verify_mode, clean_orders_since_flag FROM users WHERE id = ?", a.id.customer),
      a.one("SELECT false_reports FROM shops WHERE id = 's1'"),
      a.notes("admin").length,
    ];
    const before = all();
    const { error } = await a.expect(409, "owner", "POST", path, { note: "แจ้งอีกครั้ง" });
    assert.match(error, /ทีมงานตรวจ.*ปิดแล้ว/);
    assert.deepEqual(all(), before);
  });

test("ออเดอร์ที่ทีมงานตรวจแล้วว่าเงินเข้า: ยกเลิกแบบไม่พบเงินเข้าไม่ได้ แต่ยกเลิกแบบคืนเงินได้", async () => {
  const a = await makeApp();
  const order = async (outcome: string) => {
    const o = a.order({ status: "preparing", paid_at: a.t - 100, slip_check: JSON.stringify({ auto_passed: true }) });
    await a.expect(200, "owner", "POST", `/shop/orders/${o}/not-paid`);
    const id = a.one("SELECT id FROM disputes WHERE order_id = ?", o).id;
    await a.expect(200, "admin", "POST", `/admin/disputes/${id}/resolve`, { outcome });
    a.run("UPDATE users SET verify_mode = 0 WHERE id = ?", a.id.customer);
    return o;
  };
  const state = (o: string) => [
    a.one("SELECT status FROM orders WHERE id = ?", o).status,
    a.one("SELECT COUNT(*) AS n FROM refunds WHERE order_id = ?", o).n,
    a.one("SELECT verify_mode AS v FROM users WHERE id = ?", a.id.customer).v,
  ];
  const o = await order("ok");
  const { error } = await a.expect(409, "owner", "POST", `/shop/orders/${o}/reject`, { not_paid: true });
  assert.match(error, /เงินเข้า.*คืนเงิน/);
  assert.deepEqual(state(o), ["preparing", 0, 0]);
  await a.expect(200, "owner", "POST", `/shop/orders/${o}/reject`, { reason: "ของหมด" });
  assert.deepEqual(state(o), ["rejected", 1, 0]);
  // หลักฐานไม่ชัด: ร้านยังยกเลิกโดยไม่คืนเงินได้ แต่ลูกค้าไม่ติดธงซ้ำจากเรื่องที่ปิดแล้ว
  const o2 = await order("unclear");
  await a.expect(200, "owner", "POST", `/shop/orders/${o2}/reject`, { not_paid: true });
  assert.deepEqual(state(o2), ["rejected", 0, 0]);
});

test("ร้านที่เคยแจ้งผิด 3 ครั้ง: เปิดเรื่องได้ แต่ลูกค้าไม่ติดธงจนกว่าแอดมินตัดสิน", async () => {
  const a = await makeApp();
  a.run("UPDATE shops SET false_reports = 3 WHERE id = 's1'");
  await a.expect(200, "owner", "POST", `/shop/orders/${a.order({ status: "completed", paid_at: a.t - 100 })}/not-paid`);
  assert.equal(a.one("SELECT COUNT(*) AS n FROM disputes").n, 1);
  assert.equal(a.one("SELECT verify_mode AS v FROM users WHERE id = ?", a.id.customer).v, 0);
});

test("ลูกค้ากดได้เงินคืนแล้ว: ปิดเรื่องและลบเลขบัญชี · ร้านยังไม่โอนกดไม่ได้ · คนอื่นกดแทนไม่ได้", async () => {
  const a = await makeApp();
  const o = a.order({ status: "rejected", paid_at: a.t - 100 });
  a.insert("refunds", {
    id: "r1",
    order_id: o,
    amount: 5000,
    reason: "ของหมด",
    status: "awaiting_transfer",
    channel: "promptpay",
    account_no: "0800000000",
    account_name: "ทดสอบ",
    created_at: a.t,
    updated_at: a.t,
  });
  const row = () => ({ ...a.one("SELECT status, account_no, account_name FROM refunds") });
  const path = `/orders/${o}/refund-received`;
  await a.expect(409, "customer", "POST", path);
  a.run("UPDATE refunds SET status = 'sent'");
  await a.refuse(409, ["other", "owner", "owner2"], "POST", path);
  assert.deepEqual(row(), { status: "sent", account_no: "0800000000", account_name: "ทดสอบ" });
  await a.expect(200, "customer", "POST", path);
  assert.deepEqual(row(), { status: "done", account_no: null, account_name: null });
  await a.expect(409, "customer", "POST", path);
});
