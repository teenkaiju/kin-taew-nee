/** การ์ดในแชทออเดอร์ผ่าน API จริง: ขอเพิ่มเมนู จ่ายส่วนเพิ่ม และเสนอเมนูแทน · ใครทำได้ ทำตอนไหนได้ กดซ้ำได้ผลครั้งเดียว */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, imageForm, slipForm, slipQr, type App } from "./helpers/app.ts";

const extra = (a: App, id: string) => a.one("SELECT status, amount, slip_key FROM order_extras WHERE id = ?", id);
const ask = async (a: App, order: string, qty = 1) =>
  (await a.expect(200, "customer", "POST", `/orders/${order}/extras`, { items: [{ item_id: "m1", qty }], note: "ไม่เผ็ด" })).id as string;

test("ขอเพิ่มเมนู: ราคาคิดจากเมนูของร้าน · คนอื่นและร้านขอแทนไม่ได้ · ค้างได้ไม่เกิน 3 คำขอ", async () => {
  const a = await makeApp();
  const o = a.order();
  const body = { items: [{ item_id: "m1", qty: 2, price: 1 }] };
  await a.refuse(401, ["guest"], "POST", `/orders/${o}/extras`, body);
  await a.refuse(404, ["other", "owner", "front", "rider", "owner2", "admin"], "POST", `/orders/${o}/extras`, body);
  await a.expect(400, "customer", "POST", `/orders/${o}/extras`, { items: [] });
  await a.expect(409, "customer", "POST", `/orders/${o}/extras`, { items: [{ item_id: "x1", qty: 1 }] });
  const r = await a.expect(200, "customer", "POST", `/orders/${o}/extras`, body);
  assert.deepEqual([r.amount, extra(a, r.id).status, extra(a, r.id).amount], [10000, "pending", 10000], "ไม่เชื่อราคาที่แอปส่งมา");
  assert.equal(a.one("SELECT total FROM orders WHERE id = ?", o).total, 5000, "ยอดออเดอร์เดิมไม่เปลี่ยน");
  assert.equal(a.notes("owner", "chat").length, 1);
  await ask(a, o);
  await ask(a, o);
  await a.expect(409, "customer", "POST", `/orders/${o}/extras`, body);
  for (const status of ["pending_payment", "completed", "cancelled"]) await a.expect(409, "customer", "POST", `/orders/${a.order({ status })}/extras`, body);
  await a.expect(409, "customer", "POST", `/orders/${a.order({ pay_method: "payshop" })}/extras`, body);
});

test("ยกเลิกคำขอเพิ่ม: เจ้าของออเดอร์เท่านั้น · จ่ายแล้วยกเลิกไม่ได้ · กดซ้ำไม่ได้ผลซ้ำ", async () => {
  const a = await makeApp();
  const o = a.order();
  const e = await ask(a, o);
  const path = `/orders/${o}/extras/${e}/cancel`;
  await a.refuse(401, ["guest"], "POST", path);
  await a.refuse(404, ["other", "owner", "front", "owner2", "admin"], "POST", path);
  await a.expect(409, "customer", "POST", `/orders/${a.order()}/extras/${e}/cancel`);
  assert.equal(extra(a, e).status, "pending");
  await a.expect(200, "customer", "POST", path);
  assert.equal(extra(a, e).status, "cancelled");
  await a.expect(409, "customer", "POST", path);
  assert.equal(a.all("SELECT 1 FROM order_messages WHERE order_id = ? AND kind = 'extra_update'", o).length, 1, "ข้อความยกเลิกขึ้นครั้งเดียว");

  const paid = await ask(a, o);
  a.run("UPDATE order_extras SET status = 'paid_review' WHERE id = ?", paid);
  await a.expect(409, "customer", "POST", `/orders/${o}/extras/${paid}/cancel`);
});

test("ร้านตอบคำขอเพิ่ม: เจ้าของ หน้าร้าน และคนส่งของออเดอร์นี้ตอบได้ · ร้านอื่นและลูกค้าตอบไม่ได้ · ตอบได้ครั้งเดียว", async () => {
  const a = await makeApp();
  const o = a.order();
  const e = await ask(a, o);
  const path = `/orders/${o}/extras/${e}/answer`;
  await a.refuse(401, ["guest"], "POST", path, { accept: true });
  await a.refuse(404, ["customer", "other", "rider", "owner2", "front2", "admin"], "POST", path, { accept: true });
  assert.equal(extra(a, e).status, "pending");
  assert.equal((await a.expect(200, "front", "POST", path, { accept: true })).status, "accepted");
  assert.equal(extra(a, e).status, "accepted");
  await a.expect(409, "owner", "POST", path, { accept: false });
  assert.equal(extra(a, e).status, "accepted", "ตอบซ้ำไม่เปลี่ยนคำตอบแรก");
  assert.equal(a.notes("customer", "chat").length, 1);

  const no = await ask(a, o);
  assert.equal((await a.expect(200, "owner", "POST", `/orders/${o}/extras/${no}/answer`, {})).status, "rejected", "ไม่บอกว่ารับ = ไม่รับ");
  const mine = a.order({ method: "delivery", status: "delivering", courier_id: a.id.rider });
  await a.expect(200, "rider", "POST", `/orders/${mine}/extras/${await ask(a, mine)}/answer`, { accept: true });
  const late = await ask(a, o);
  a.run("UPDATE orders SET status = 'completed' WHERE id = ?", o);
  await a.expect(409, "owner", "POST", `/orders/${o}/extras/${late}/answer`, { accept: true });
});

test("ร้านที่ยังไม่ตั้งพร้อมเพย์: รับคำขอที่ต้องจ่ายเพิ่มไม่ได้ แต่ไม่รับได้", async () => {
  const a = await makeApp();
  const o = a.order();
  const e = await ask(a, o);
  a.run("UPDATE shops SET promptpay_id = '' WHERE id = 's1'");
  await a.expect(409, "owner", "POST", `/orders/${o}/extras/${e}/answer`, { accept: true });
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e}/answer`, { accept: false });
});

test("แนบสลิปส่วนเพิ่ม: ต้องรับคำขอก่อน · รูปและสลิปต้องใช้ได้ · สลิปเดียวใช้ได้ที่เดียว · ร้านยืนยันแล้วจบ", async () => {
  const a = await makeApp();
  const o = a.order();
  const e = await ask(a, o);
  const path = `/orders/${o}/extras/${e}/slip`;
  await a.expect(409, "customer", "POST", path, slipForm(slipQr("EX1")));
  await a.expect(200, "owner", "POST", `/orders/${o}/extras/${e}/answer`, { accept: true });
  await a.refuse(401, ["guest"], "POST", path, imageForm());
  await a.refuse(404, ["other", "owner", "front", "owner2", "admin"], "POST", path, imageForm());
  await a.expect(400, "customer", "POST", path, new FormData());
  await a.expect(422, "customer", "POST", path, imageForm());
  assert.equal((await a.expect(422, "customer", "POST", path, slipForm(slipQr("OLD", a.t - 5 * 86400)))).code, "slip_date_mismatch");
  assert.equal(extra(a, e).status, "accepted");
  await a.expect(200, "customer", "POST", path, slipForm(slipQr("EX1")));
  assert.equal(extra(a, e).status, "paid_review");
  assert.ok(a.files.has(extra(a, e).slip_key), "เก็บรูปสลิปไว้ให้ร้านดู");
  await a.expect(409, "customer", "POST", path, slipForm(slipQr("EX2")));

  const o2 = a.order();
  const e2 = await ask(a, o2);
  await a.expect(200, "owner", "POST", `/orders/${o2}/extras/${e2}/answer`, { accept: true });
  await a.expect(409, "customer", "POST", `/orders/${o2}/extras/${e2}/slip`, slipForm(slipQr("EX1")));
  assert.equal(extra(a, e2).status, "accepted");

  const confirm = `/orders/${o}/extras/${e}/confirm`;
  await a.refuse(401, ["guest"], "POST", confirm);
  await a.refuse(404, ["customer", "other", "rider", "owner2", "front2", "admin"], "POST", confirm);
  await a.expect(409, "owner", "POST", `/orders/${o2}/extras/${e2}/confirm`);
  assert.equal((await a.expect(200, "front", "POST", confirm)).status, "paid");
  await a.expect(409, "owner", "POST", confirm, { ok: false });
  assert.equal(extra(a, e).status, "paid");
});

test("เสนอเมนูแทน: หน้าร้านและเจ้าของเท่านั้น · ราคาเท่ากัน เมนูร้านตัวเอง · รายการละครั้ง", async () => {
  const a = await makeApp();
  const o = a.order();
  const path = `/orders/${o}/swaps`;
  const body = { line_id: `${o}-i`, menu_item_id: "m2" };
  await a.refuse(401, ["guest"], "POST", path, body);
  await a.refuse(404, ["customer", "other", "rider", "owner2", "front2", "admin"], "POST", path, body);
  await a.expect(404, "owner", "POST", path, { ...body, line_id: `${a.order()}-i` });
  await a.expect(409, "owner", "POST", path, { ...body, menu_item_id: "m3" });
  await a.expect(409, "owner", "POST", path, { ...body, menu_item_id: "x1" });
  await a.expect(409, "owner", "POST", path, { ...body, menu_item_id: "m1" });
  a.run("UPDATE menu_items SET available = 0 WHERE id = 'm2'");
  await a.expect(409, "owner", "POST", path, body);
  a.run("UPDATE menu_items SET available = 1 WHERE id = 'm2'");
  assert.ok((await a.expect(200, "front", "POST", path, body)).id);
  await a.expect(409, "owner", "POST", path, body);
  const ready = a.order({ status: "ready" });
  await a.expect(409, "owner", "POST", `/orders/${ready}/swaps`, { ...body, line_id: `${ready}-i` });
  a.insert("shop_blocks", { user_id: a.id.customer, shop_id: "s1", created_at: a.t });
  const o2 = a.order();
  await a.expect(403, "owner", "POST", `/orders/${o2}/swaps`, { ...body, line_id: `${o2}-i` });
});

test("ลูกค้าตอบเมนูแทน: ตกลงแล้วเมนูเปลี่ยน ยอดเท่าเดิม · ตอบได้ครั้งเดียว · อาหารพร้อมแล้วตอบไม่ได้", async () => {
  const a = await makeApp();
  const o = a.order();
  const line = () => a.one("SELECT menu_item_id, name, price FROM order_items WHERE order_id = ?", o);
  const offer = async () => (await a.expect(200, "owner", "POST", `/orders/${o}/swaps`, { line_id: `${o}-i`, menu_item_id: "m2" })).id as string;
  const no = await offer();
  await a.refuse(401, ["guest"], "POST", `/orders/${o}/swaps/${no}/answer`, { accept: true });
  await a.refuse(404, ["other", "owner", "front", "admin"], "POST", `/orders/${o}/swaps/${no}/answer`, { accept: true });
  await a.expect(404, "customer", "POST", `/orders/${o}/swaps/none/answer`, { accept: true });
  await a.expect(200, "customer", "POST", `/orders/${o}/swaps/${no}/answer`, { accept: false });
  assert.equal(line().menu_item_id, "m1");
  await a.expect(409, "customer", "POST", `/orders/${o}/swaps/${no}/answer`, { accept: true });
  assert.equal(line().menu_item_id, "m1", "เปลี่ยนใจทีหลังไม่ได้");
  const yes = await offer();
  await a.expect(200, "customer", "POST", `/orders/${o}/swaps/${yes}/answer`, { accept: true });
  assert.deepEqual({ ...line() }, { menu_item_id: "m2", name: "ข้าวหมูแดง", price: 5000 });
  assert.equal(a.one("SELECT total FROM orders WHERE id = ?", o).total, 5000);
  assert.equal(a.notes("owner", "chat").length, 2);

  const o2 = a.order();
  const late = (await a.expect(200, "owner", "POST", `/orders/${o2}/swaps`, { line_id: `${o2}-i`, menu_item_id: "m2" })).id;
  a.run("UPDATE orders SET status = 'ready' WHERE id = ?", o2);
  await a.expect(409, "customer", "POST", `/orders/${o2}/swaps/${late}/answer`, { accept: true });
});
