/** ร้านเก็บเงินเพิ่มในแชทด้วย QR (#211): ขอ จ่าย ยืนยัน ไม่จ่าย ยกเลิก · ยอดรวมและยอดคืนต้องตรงทุกกรณี */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, slipForm, slipQr, type App } from "./helpers/app.ts";

const row = (a: App, id: string) => a.one("SELECT status, amount, asked_by, items, slip_key, in_refund FROM order_extras WHERE id = ?", id);
const charge = async (a: App, o: string, amount = 3500, note?: string) =>
  (await a.expect(200, "owner", "POST", `/orders/${o}/charges`, { amount, note })).id as string;
const pay = (a: App, o: string, e: string, qr: string, want = 200) => a.expect(want, "customer", "POST", `/orders/${o}/extras/${e}/slip`, slipForm(slipQr(qr)));
const card = async (a: App, o: string, e: string, who: "customer" | "owner" = "customer") =>
  (await a.expect(200, who, "GET", `/orders/${o}/messages`)).extras.find((x: any) => x.id === e);
/** ทำแทรกตรงก่อนคำสั่งแรกที่ตรงกับ at = อีกเครื่องกดเสร็จไปก่อน */
function meanwhile(a: App, at: RegExp, run: () => void) {
  const db = a.env.DB as D1Database;
  let left = true;
  a.env.DB = {
    prepare(sql: string) {
      if (left && at.test(sql)) {
        left = false;
        run();
      }
      return db.prepare(sql);
    },
    batch: (l: D1PreparedStatement[]) => db.batch(l),
  };
}

test("ขอ จ่าย ยืนยัน: การ์ด QR ยอดรวม และข้อความตรงกันทั้งสองฝั่ง", async () => {
  const a = await makeApp();
  const o = a.order();
  assert.equal((await a.expect(200, "owner", "GET", `/orders/${o}/messages`)).can_charge, true);
  const e = await charge(a, o, 3550, " ค่าส่งเพิ่ม\nหอไกล ");
  assert.deepEqual([row(a, e).status, row(a, e).amount, row(a, e).asked_by, row(a, e).items], ["accepted", 3550, "shop", "[]"]);
  const room = await a.expect(200, "customer", "GET", `/orders/${o}/messages`);
  const msg = room.messages.find((m: any) => m.kind === "charge");
  assert.deepEqual([msg.body, msg.sender, msg.meta.extra_id], ["ขอเก็บเงินเพิ่ม 35.50฿: ค่าส่งเพิ่ม หอไกล", "shop", e], "แอปรุ่นเก่าอ่าน body รู้เรื่อง");
  assert.deepEqual([room.extras[0].note, room.extras[0].asked_by, room.extras[0].in_refund], ["ค่าส่งเพิ่ม หอไกล", "shop", undefined]);
  assert.deepEqual([room.can_charge, room.order.new_total], [false, 5000], "ยังไม่จ่าย ยอดรวมต้องไม่เปลี่ยน");
  assert.equal((await a.expect(200, "customer", "GET", `/orders/${o}`)).extras_total, 0);
  assert.match(a.notes("customer", "chat")[0].body, /35\.50฿/);

  // QR ใช้พร้อมเพย์ปัจจุบันของร้านเสมอ
  const qr = async () => (await a.expect(200, "customer", "GET", `/orders/${o}/extras/${e}/qr`)).payload as string;
  const before = await qr();
  assert.match(before, /540535\.50/);
  a.run("UPDATE shops SET promptpay_id = '0899999999' WHERE id = 's1'");
  assert.notEqual(await qr(), before);
  await a.refuse(404, ["owner", "front", "other", "admin"], "GET", `/orders/${o}/extras/${e}/qr`);

  await pay(a, o, e, "CH1");
  await a.refuse(404, ["rider", "other", "owner2", "admin"], "POST", `/orders/${o}/extras/${e}/confirm`, { ok: true });
  await a.expect(200, "front", "POST", `/orders/${o}/extras/${e}/confirm`, { ok: true });
  assert.equal(row(a, e).status, "paid");
  const o2 = await a.expect(200, "customer", "GET", `/orders/${o}`);
  assert.deepEqual([o2.extras_total, o2.order.total], [3550, 5000]);
  assert.equal((await a.expect(200, "owner", "GET", `/orders/${o}/messages`)).order.new_total, 8550);
  assert.equal((await a.expect(200, "owner", "GET", "/shop/orders")).orders[0].extras_paid, 3550);
});

test("ขอไม่ได้: คนอื่น คนส่ง ยอดผิด เกิน 500฿ จ่ายที่ร้าน ไม่มีพร้อมเพย์ ยังไม่จ่าย และจบแล้ว", async () => {
  const a = await makeApp();
  const o = a.order({ method: "delivery", courier_id: a.id.rider });
  const path = `/orders/${o}/charges`;
  await a.refuse(401, ["guest"], "POST", path, { amount: 3500 });
  await a.refuse(404, ["customer", "other", "rider", "owner2", "front2", "admin"], "POST", path, { amount: 3500 });
  for (const amount of [0, 99, -500, 35.5, "3500", null, 50001, 90000, 1e12]) await a.expect(400, "owner", "POST", path, { amount });
  assert.equal((await a.expect(400, "owner", "POST", path, { amount: 50001 })).code, "too_much");
  assert.equal(a.all("SELECT 1 FROM order_extras").length, 0);
  await a.expect(200, "front", "POST", path, { amount: 50000 });
  for (const over of [
    { pay_method: "payshop" },
    { status: "pending_payment" },
    { status: "awaiting_slip" },
    { status: "completed" },
    { status: "cancelled" },
  ]) {
    const x = a.order(over);
    await a.expect(409, "owner", "POST", `/orders/${x}/charges`, { amount: 3500 });
    assert.equal((await a.expect(200, "owner", "GET", `/orders/${x}/messages`)).can_charge, false);
  }
  assert.equal((await a.expect(200, "rider", "GET", `/orders/${o}/messages`)).can_charge, false);
  a.run("UPDATE shops SET promptpay_id = '' WHERE id = 's1'");
  await a.expect(409, "owner", "POST", path, { amount: 100 });
  assert.equal((await a.expect(200, "owner", "GET", `/orders/${o}/messages`)).can_charge, false);
});

test("สองเครื่องกดส่งพร้อมกัน: ได้คำขอเดียว · ค้างได้ไม่เกิน 3 · ออเดอร์จบระหว่างกด = ไม่มีคำขอ", async () => {
  const a = await makeApp();
  const o = a.order();
  const got = await Promise.all(["owner", "front"].map((w) => a.call(w as "owner", "POST", `/orders/${o}/charges`, { amount: 3500 })));
  assert.deepEqual(got.map((r) => r.status).sort(), [200, 409]);
  assert.equal(a.all("SELECT 1 FROM order_extras").length, 1);
  assert.equal(a.all("SELECT 1 FROM order_messages WHERE kind = 'charge'").length, 1);
  await charge(a, o, 1000);
  await charge(a, o, 2000);
  await a.expect(409, "owner", "POST", `/orders/${o}/charges`, { amount: 4000 });

  const o2 = a.order();
  meanwhile(a, /^\s*INSERT INTO order_extras/, () => a.run("UPDATE orders SET status = 'completed' WHERE id = ?", o2));
  await a.expect(409, "owner", "POST", `/orders/${o2}/charges`, { amount: 3500 });
  assert.equal(a.all("SELECT 1 FROM order_extras WHERE order_id = ?", o2).length, 0);
});

test("ลูกค้าไม่จ่าย และร้านยกเลิก: คนละสถานะ กดซ้ำไม่ได้ · แนบสลิปแล้วยกเลิกไม่ได้ทั้งคู่", async () => {
  const a = await makeApp();
  const o = a.order();
  const drop = (e: string) => `/orders/${o}/extras/${e}/cancel`;
  const no = await charge(a, o, 1000);
  await a.refuse(404, ["other", "rider", "owner2", "admin"], "POST", drop(no));
  await a.expect(200, "customer", "POST", drop(no));
  assert.equal(row(a, no).status, "rejected");
  assert.equal(a.notes("owner", "chat").length, 1);
  await a.expect(409, "customer", "POST", drop(no));
  await a.expect(409, "owner", "POST", drop(no));
  await a.expect(410, "customer", "GET", `/orders/${o}/extras/${no}/qr`);
  await pay(a, o, no, "NO1", 409);

  const back = await charge(a, o, 2000);
  await a.expect(200, "front", "POST", drop(back));
  assert.equal(row(a, back).status, "cancelled");

  const paid = await charge(a, o, 3000);
  await pay(a, o, paid, "PD1");
  await a.expect(409, "owner", "POST", drop(paid));
  await a.expect(409, "customer", "POST", drop(paid));
  assert.equal(row(a, paid).status, "paid_review");
  assert.equal(a.one("SELECT status FROM orders WHERE id = ?", o).status, "preparing", "ออเดอร์เดิมทำต่อ");
});

test("กดไม่จ่ายพร้อมกับแนบสลิปจากอีกเครื่อง: สำเร็จอย่างเดียว ไม่มีสลิปค้างในคำขอที่ปิดไปแล้ว", async () => {
  const a = await makeApp();
  const o = a.order();
  const e = await charge(a, o);
  meanwhile(a, /^\s*UPDATE order_extras SET status = 'paid_review'/, () => a.run("UPDATE order_extras SET status = 'rejected' WHERE id = ?", e));
  await pay(a, o, e, "RC1", 409);
  assert.deepEqual([row(a, e).status, row(a, e).slip_key, a.files.size], ["rejected", null, 0]);
});

test("สลิปซ้ำ: สลิปออเดอร์หรือคำขออื่นใช้กับคำขอนี้ไม่ได้", async () => {
  const a = await makeApp();
  const o = a.order();
  const [e1, e2] = [await charge(a, o, 1000), await charge(a, o, 2000)];
  await pay(a, o, e1, "DUP");
  await pay(a, o, e2, "DUP", 409);
  assert.equal(row(a, e2).status, "accepted");
});

test("ไม่พบเงินเข้า: ลูกค้าแนบใหม่ได้ ร้านยกเลิกได้ หรือยืนยันจากสลิปเดิมเมื่อเงินเข้าทีหลัง · ขอเพิ่มเมนูใช้ทางนี้ไม่ได้", async () => {
  const a = await makeApp();
  const o = a.order();
  const e = await charge(a, o);
  await a.expect(409, "owner", "POST", `/orders/${o}/extras/${e}/confirm`, { ok: true });
  await pay(a, o, e, "LT1");
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e}/confirm`, { ok: false });
  assert.deepEqual([(await card(a, o, e)).status, (await card(a, o, e)).has_slip], ["accepted", true]);
  assert.equal((await a.expect(200, "customer", "GET", `/orders/${o}`)).extras_total, 0);
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e}/confirm`, { ok: true });
  assert.equal(row(a, e).status, "paid");
  await a.expect(409, "front", "POST", `/orders/${o}/extras/${e}/confirm`, { ok: true });

  a.insert("order_extras", { id: "menu", order_id: o, items: "[]", amount: 1000, status: "accepted", slip_key: "slips/x", created_at: a.t, updated_at: a.t });
  await a.expect(409, "owner", "POST", `/orders/${o}/extras/menu/confirm`, { ok: true });
});

test("ยกเลิกออเดอร์หลังจ่ายเพิ่ม: คืนครบทั้งที่ยืนยันแล้วและรอเช็ก · ที่ยังไม่จ่ายไม่นับ", async () => {
  const a = await makeApp();
  const o = a.order();
  const [e1, e2, e3] = [await charge(a, o, 3500), await charge(a, o, 1000), await charge(a, o, 9900)];
  await pay(a, o, e1, "RF1");
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e1}/confirm`, { ok: true });
  await pay(a, o, e2, "RF2");
  await a.expect(200, "owner", "POST", `/shop/orders/${o}/reject`, { reason: "ของหมด" });
  assert.equal(a.one("SELECT amount FROM refunds").amount, 5000 + 3500 + 1000);
  assert.deepEqual(
    [e1, e2, e3].map((e) => row(a, e).in_refund),
    [1, 1, 0]
  );
  // รอเช็กอยู่ตอนยกเลิก: รวมในยอดคืนแล้ว ยืนยันทีหลังไม่บวกซ้ำ
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e2}/confirm`, { ok: true });
  assert.equal(a.one("SELECT amount FROM refunds").amount, 9500);
  // โอนไปก่อนรู้ว่ายกเลิก: แนบได้ ร้านยืนยันแล้วบวกครั้งเดียว
  const c = await card(a, o, e3);
  assert.deepEqual([c.status, c.ended, c.can_slip], ["cancelled", true, true]);
  await a.expect(410, "customer", "GET", `/orders/${o}/extras/${e3}/qr`);
  await pay(a, o, e3, "RF3");
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e3}/confirm`, { ok: true });
  await a.expect(409, "owner", "POST", `/orders/${o}/extras/${e3}/confirm`, { ok: true });
  assert.deepEqual([a.one("SELECT amount FROM refunds").amount, row(a, e3).in_refund], [19400, 1]);
});

test("ใบเสร็จ: เงินที่ร้านเก็บเพิ่มขึ้นเป็นบรรทัด และยอดตรงทั้งตอนจบและตอนคืนเงิน", async () => {
  const a = await makeApp();
  const o = a.order();
  const paid = async (amount: number, qr: string, note?: string) => {
    const e = await charge(a, o, amount, note);
    await pay(a, o, e, qr);
    await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e}/confirm`, { ok: true });
  };
  await paid(3500, "RC1", "ค่าส่งเพิ่ม");
  await paid(1000, "RC2");
  const late = await charge(a, o, 700);
  const receipt = async () => (await a.expect(200, "customer", "GET", `/orders/${o}`)).receipt;
  a.run("UPDATE orders SET paid_at = created_at");
  const lines = [
    { name: "ค่าส่งเพิ่ม", qty: 1, price: 3500 },
    { name: "เก็บเงินเพิ่ม", qty: 1, price: 1000 },
  ];
  let r = await receipt();
  assert.deepEqual([r.paid, r.order_paid, r.extras], [9500, 5000, lines]);
  await a.expect(200, "owner", "POST", `/shop/orders/${o}/reject`, { reason: "ของหมด" });
  r = await receipt();
  assert.deepEqual([r.paid, r.order_paid, r.refund_amount, r.extras], [9500, 5000, 9500, lines]);
  // แนบสลิปหลังยกเลิก: ยังไม่อยู่ในยอดคืน จึงยังไม่ขึ้นในใบเสร็จ · ร้านยืนยันแล้วเพิ่มทั้งสองที่
  await pay(a, o, late, "RC3");
  assert.deepEqual([(await receipt()).paid, (await receipt()).refund_amount], [9500, 9500]);
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${late}/confirm`, { ok: true });
  r = await receipt();
  assert.deepEqual([r.paid, r.order_paid, r.refund_amount], [10200, 5000, 10200]);
});

test("ลูกค้ายกเลิกก่อนร้านรับ: ยอดคืนรวมเงินที่เก็บเพิ่ม", async () => {
  const a = await makeApp();
  const o = a.order({ status: "slip_review" });
  const e = await charge(a, o);
  await pay(a, o, e, "CC1");
  assert.equal((await a.expect(200, "customer", "POST", `/orders/${o}/cancel`, {})).refund, true);
  assert.equal(a.one("SELECT amount FROM refunds").amount, 8500);
});

test("เรื่องเกิดพร้อมกันตอนร้านยกเลิกออเดอร์: เงินไม่หายและไม่นับซ้ำ", async () => {
  const a = await makeApp();
  // สลิปเข้ามาก่อนบันทึกการยกเลิกเสี้ยววินาที = อยู่ในยอดคืน
  const o = a.order();
  const e = await charge(a, o);
  meanwhile(a, /INSERT OR IGNORE INTO refunds/, () => a.run("UPDATE order_extras SET status = 'paid_review', slip_uploaded_at = ? WHERE id = ?", a.t + 60, e));
  await a.expect(200, "owner", "POST", `/shop/orders/${o}/reject`, { reason: "ของหมด" });
  assert.equal(a.one("SELECT amount FROM refunds WHERE order_id = ?", o).amount, 8500);
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e}/confirm`, { ok: true });
  assert.equal(a.one("SELECT amount FROM refunds WHERE order_id = ?", o).amount, 8500);

  // ออเดอร์ถูกยกเลิกระหว่างที่อีกเครื่องกดยืนยันหรือกดไม่พบเงิน = กดใหม่ ยอดคืนถูก
  for (const ok of [true, false]) {
    const o2 = a.order();
    const e2 = await charge(a, o2);
    await pay(a, o2, e2, `MW${ok}`);
    meanwhile(a, /^\s*UPDATE order_extras SET status = \?1/, () => {
      a.run("INSERT INTO refunds (id, order_id, amount, reason, created_at, updated_at) VALUES (?, ?, 8500, 'x', ?, ?)", `r-${o2}`, o2, a.t, a.t);
      a.run("UPDATE order_extras SET in_refund = 1 WHERE id = ?", e2);
      a.run("UPDATE orders SET status = 'rejected' WHERE id = ?", o2);
    });
    await a.expect(409, "front", "POST", `/orders/${o2}/extras/${e2}/confirm`, { ok });
    assert.equal(row(a, e2).status, "paid_review");
    await a.expect(200, "front", "POST", `/orders/${o2}/extras/${e2}/confirm`, { ok: true });
    assert.equal(a.one("SELECT amount FROM refunds WHERE order_id = ?", o2).amount, 8500);
  }
});

test("เงินออเดอร์ไม่เข้า แต่ลูกค้าแนบสลิปส่วนเพิ่มไว้: ร้านยืนยันทีหลังต้องเข้ายอดคืน", async () => {
  const a = await makeApp();
  const o = a.order({ status: "slip_review" });
  const [e1, e2] = [await charge(a, o, 3500), await charge(a, o, 1000)];
  await pay(a, o, e1, "NP1");
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e1}/confirm`, { ok: true });
  await pay(a, o, e2, "NP2");
  await a.expect(200, "owner", "POST", `/shop/orders/${o}/reject`, { not_paid: true });
  assert.equal(a.one("SELECT amount FROM refunds").amount, 3500);
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e2}/confirm`, { ok: true });
  assert.equal(a.one("SELECT amount FROM refunds").amount, 4500);
});

test("ใบเสร็จ: เงินที่ร้านเก็บเพิ่มและลูกค้าจ่ายแล้วขึ้นเป็นบรรทัด ผลบวกตรงกับยอด · ยกเลิกแล้วตรงกับยอดคืน", async () => {
  const a = await makeApp();
  const o = a.order({ paid_at: Math.floor(Date.now() / 1000) });
  const e = await charge(a, o, 3550, "ค่าส่งเพิ่ม");
  const plain = await charge(a, o, 1000);
  const unpaid = await charge(a, o, 700, "ยังไม่จ่าย");
  await pay(a, o, e, "RC1");
  await pay(a, o, plain, "RC2");
  const receipt = async () => (await a.expect(200, "customer", "GET", `/orders/${o}`)).receipt;
  assert.deepEqual([(await receipt()).paid, (await receipt()).extras], [5000, []], "ร้านยังไม่ยืนยัน ยังไม่ขึ้นใบเสร็จ");
  for (const id of [e, plain]) await a.expect(200, "owner", "POST", `/orders/${o}/extras/${id}/confirm`, { ok: true });
  const r = await receipt();
  assert.deepEqual(r.extras, [
    { name: "ค่าส่งเพิ่ม", qty: 1, price: 3550 },
    { name: "เก็บเงินเพิ่ม", qty: 1, price: 1000 },
  ]);
  assert.deepEqual([r.paid, r.order_paid, r.extras_paid], [9550, 5000, 4550]);
  assert.equal(row(a, unpaid).status, "accepted");
  await a.expect(200, "owner", "POST", `/shop/orders/${o}/reject`, { reason: "ของหมด" });
  const back = await receipt();
  assert.deepEqual([back.state, back.paid, back.refund_amount, back.extras.length], ["refunding", 9550, 9550, 2]);
});
