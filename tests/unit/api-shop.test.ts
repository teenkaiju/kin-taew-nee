/** หน้าร้าน: รูป เมนู วัตถุดิบ คิวหน้าร้าน โหมดยุ่ง รีวิว โค้ดส่วนลด และโปรโมชัน ผ่าน API จริง · ร้านแก้ของร้านอื่นไม่ได้ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, imageForm, png, type App } from "./helpers/app.ts";

const shopRow = (a: App, id = "s1") => a.one("SELECT * FROM shops WHERE id = ?", id);
const item = (a: App, id = "m1") => a.one("SELECT * FROM menu_items WHERE id = ?", id);
const fakeImage = () => imageForm(new File(["<html>"], "a.png", { type: "image/png" }));

test("ตั้งค่าแชทร้าน: ข้อความด่วนตัดซ้ำ ไม่เกิน 8 · เจ้าของเท่านั้น", async () => {
  const a = await makeApp();
  await a.refuse(403, ["front", "rider"], "PUT", "/shop/chat-settings", { quick: ["ครับ"] });
  await a.refuse(404, ["customer"], "PUT", "/shop/chat-settings", { quick: ["ครับ"] });
  await a.expect(400, "owner", "PUT", "/shop/chat-settings", { quick: [" ", 5] });
  const quick = [" รอสักครู่ครับ ", "รอสักครู่ครับ", ...Array.from({ length: 10 }, (_, i) => `ข้อ ${i}`)];
  const r = await a.expect(200, "owner", "PUT", "/shop/chat-settings", { quick, auto_reply: " ร้านปิดแล้ว " });
  assert.deepEqual([r.quick.length, r.quick[0], r.quick[1], r.auto_reply], [8, "รอสักครู่ครับ", "ข้อ 0", "ร้านปิดแล้ว"]);
  assert.equal(shopRow(a, "s2").chat_quick_replies, null);
});

test("โหมดยุ่ง: บวกเวลา พักส่ง และกลับปกติ · หน้าร้านกดได้ คนส่งกดไม่ได้", async () => {
  const a = await makeApp();
  await a.refuse(403, ["rider"], "POST", "/shop/busy", { action: "extra", minutes: 10 });
  await a.refuse(404, ["customer"], "POST", "/shop/busy", { action: "extra", minutes: 10 });
  for (const b of [{}, { action: "extra", minutes: 15 }, { action: "zzz" }]) await a.expect(400, "owner", "POST", "/shop/busy", b);
  await a.expect(200, "front", "POST", "/shop/busy", { action: "extra", minutes: 20 });
  assert.equal(shopRow(a).busy_extra_min, 20);
  assert.ok(shopRow(a).busy_until >= a.t + 3600);
  await a.expect(409, "owner", "POST", "/shop/busy", { action: "pause_delivery", minutes: 15 });
  a.run("UPDATE shops SET accept_delivery = 1 WHERE id = 's1'");
  await a.expect(200, "owner", "POST", "/shop/busy", { action: "pause_delivery", minutes: 15 });
  assert.ok(shopRow(a).delivery_pause_until >= a.t + 900);
  await a.expect(200, "owner", "POST", "/shop/busy", { action: "clear" });
  assert.deepEqual([shopRow(a).busy_extra_min, shopRow(a).busy_until, shopRow(a).delivery_pause_until], [0, 0, 0]);
  assert.equal(shopRow(a, "s2").busy_extra_min, 0);
});

test("รูปหน้าร้าน: ไฟล์ปลอมไม่รับ · เปลี่ยนรูปแล้วรูปเก่าถูกลบ · พนักงานเปลี่ยนไม่ได้", async () => {
  const a = await makeApp();
  await a.refuse(403, ["front", "rider"], "POST", "/shop/image", imageForm());
  await a.refuse(404, ["customer"], "POST", "/shop/image", imageForm());
  await a.expect(400, "owner", "POST", "/shop/image", new FormData());
  await a.expect(400, "owner", "POST", "/shop/image", fakeImage());
  await a.expect(400, "owner", "POST", "/shop/image", imageForm(new File([await png().arrayBuffer()], "a.gif", { type: "image/gif" })));
  assert.equal(shopRow(a).image_key, null);
  await a.expect(200, "owner", "POST", "/shop/image", imageForm());
  const first = shopRow(a).image_key;
  assert.ok(a.files.has(first));
  const r = await a.expect(200, "owner", "POST", "/shop/image", imageForm());
  assert.equal(r.image_url, `/api/img/${shopRow(a).image_key}`);
  assert.deepEqual([a.files.has(first), a.files.has(shopRow(a).image_key)], [false, true]);
});

test("รูปเมนู: เมนูร้านอื่นใส่ไม่ได้ · รูปเก่าที่เมนูอื่นยังใช้อยู่ไม่ถูกลบ", async () => {
  const a = await makeApp();
  await a.refuse(403, ["front", "rider"], "POST", "/shop/menu/items/m1/image", imageForm());
  await a.expect(404, "owner", "POST", "/shop/menu/items/x1/image", imageForm());
  await a.expect(404, "owner", "POST", "/shop/menu/items/none/image", imageForm());
  await a.expect(400, "owner", "POST", "/shop/menu/items/m1/image", fakeImage());
  assert.equal(item(a, "x1").image_key, null);
  const same = png();
  await a.expect(200, "owner", "POST", "/shop/menu/items/m1/image", imageForm(same));
  await a.expect(200, "owner", "POST", "/shop/menu/items/m2/image", imageForm(same));
  const key = item(a).image_key;
  assert.equal(item(a, "m2").image_key, key);
  await a.expect(200, "owner", "POST", "/shop/menu/items/m1/image", imageForm());
  assert.ok(a.files.has(key), "m2 ยังใช้รูปนี้");
  await a.expect(200, "owner", "POST", "/shop/menu/items/m2/image", imageForm());
  assert.equal(a.files.has(key), false);
});

test("หมวดและเมนู: เพิ่ม แก้ ลบ ผ่าน API · ราคาผิดไม่บันทึก · ของร้านอื่นไม่เปลี่ยน", async () => {
  const a = await makeApp();
  await a.refuse(403, ["front", "rider"], "POST", "/shop/menu/categories", { name: "ข้าว" });
  await a.refuse(404, ["customer"], "POST", "/shop/menu/categories", { name: "ข้าว" });
  await a.expect(400, "owner", "POST", "/shop/menu/categories", { name: "  " });
  const cat = (await a.expect(200, "owner", "POST", "/shop/menu/categories", { name: " ข้าว " })).id;
  assert.equal(a.one("SELECT name FROM menu_categories WHERE id = ?", cat).name, "ข้าว");
  await a.expect(404, "owner2", "PATCH", `/shop/menu/categories/${cat}`, { name: "ยึด" });
  await a.expect(404, "owner2", "PATCH", `/shop/menu/categories/${cat}`, { deleted: true });

  for (const price of [-1, "x", null]) await a.expect(400, "owner", "PATCH", "/shop/menu/items/m1", { price });
  await a.expect(404, "owner", "PATCH", "/shop/menu/items/x1", { price: 1 });
  assert.deepEqual([item(a).price, item(a, "x1").price], [5000, 5000]);
  await a.expect(200, "owner", "PATCH", "/shop/menu/items/m1", { price: 5500, name: "ข้าวมันไก่ต้ม", category_id: cat });
  assert.deepEqual([item(a).price, item(a).name, item(a).category_id], [5500, "ข้าวมันไก่ต้ม", cat]);
  await a.expect(200, "front", "PATCH", "/shop/menu/items/m1", { available: false });
  await a.expect(403, "front", "PATCH", "/shop/menu/items/m1", { available: true, price: 1 });
  assert.deepEqual([item(a).available, item(a).price], [0, 5500], "หน้าร้านกดของหมดได้ แต่แก้ราคาไม่ได้");
  await a.expect(200, "owner", "PATCH", `/shop/menu/categories/${cat}`, { deleted: true });
  assert.equal(item(a).category_id, null, "ลบหมวดแล้วเมนูยังอยู่");
  await a.expect(404, "owner", "PATCH", `/shop/menu/categories/${cat}`, { deleted: true });
});

test("วัตถุดิบ: หน้าร้านกดหมดได้อย่างเดียว · ร้านอื่นแก้ไม่ได้ · ลบแล้วลบซ้ำไม่ได้", async () => {
  const a = await makeApp();
  const id = (await a.expect(200, "owner", "POST", "/shop/ingredients", { name: "หมูกรอบ" })).id;
  const row = () => a.one("SELECT name, available FROM ingredients WHERE id = ?", id);
  await a.refuse(403, ["rider"], "PATCH", `/shop/ingredients/${id}`, { available: false });
  await a.expect(404, "owner2", "PATCH", `/shop/ingredients/${id}`, { available: false });
  await a.expect(404, "owner2", "PATCH", `/shop/ingredients/${id}`, { deleted: true });
  await a.expect(200, "front", "PATCH", `/shop/ingredients/${id}`, { available: false });
  await a.expect(403, "front", "PATCH", `/shop/ingredients/${id}`, { name: "อื่น" });
  assert.deepEqual({ ...row() }, { name: "หมูกรอบ", available: 0 });
  await a.expect(200, "owner", "PATCH", `/shop/ingredients/${id}`, { name: "หมูแดง", available: true });
  assert.deepEqual({ ...row() }, { name: "หมูแดง", available: 1 });
  await a.expect(200, "owner", "PATCH", `/shop/ingredients/${id}`, { deleted: true });
  await a.expect(404, "owner", "PATCH", `/shop/ingredients/${id}`, { deleted: true });
});

test("คิวหน้าร้าน: ออกคิวเรียงเลข ราคาจากเมนูร้าน · เรียกคิวแล้วจบ · ร้านอื่นกดไม่ได้ · จบแล้วกดซ้ำไม่ได้", async () => {
  const a = await makeApp();
  const items = [{ id: "m1", qty: 2, price: 1 }];
  await a.refuse(403, ["rider"], "POST", "/shop/walkins", { items });
  await a.refuse(404, ["customer"], "POST", "/shop/walkins", { items });
  for (const bad of [[], [{ id: "m1", qty: 0 }], [{ id: "m1", qty: 51 }], [{ id: "x1", qty: 1 }]])
    await a.expect(400, "owner", "POST", "/shop/walkins", { items: bad });
  const w = (await a.expect(200, "front", "POST", "/shop/walkins", { items, note: "ใส่ถุง" })).walkin;
  const w2 = (await a.expect(200, "owner", "POST", "/shop/walkins", { items })).walkin;
  assert.deepEqual([w.total, w.status, w.items, w2.queue_no - w.queue_no], [10000, "waiting", [{ name: "ข้าวมันไก่", qty: 2 }], 1]);
  assert.equal((await a.expect(200, "owner2", "POST", "/shop/walkins", { items: [{ id: "x1", qty: 1 }] })).walkin.queue_no, w.queue_no, "แต่ละร้านนับเลขเอง");

  const step = `/shop/walkins/${w.id}/advance`;
  await a.expect(404, "owner2", "POST", step);
  await a.expect(409, "owner2", "POST", `/shop/walkins/${w.id}/cancel`);
  assert.equal((await a.expect(200, "front", "POST", step)).status, "ready");
  assert.equal((await a.expect(200, "owner", "POST", step)).status, "done");
  await a.expect(409, "owner", "POST", step);
  await a.expect(409, "owner", "POST", `/shop/walkins/${w.id}/cancel`);
  await a.expect(200, "front", "POST", `/shop/walkins/${w2.id}/cancel`);
  await a.expect(409, "front", "POST", `/shop/walkins/${w2.id}/cancel`);
  await a.expect(409, "front", "POST", `/shop/walkins/${w2.id}/advance`);
  assert.deepEqual(
    a.all("SELECT status FROM walkin_tickets WHERE shop_id = 's1' ORDER BY queue_no").map((x) => x.status),
    ["done", "cancelled"]
  );
});

test("ร้านตอบรีวิว: ร้านตัวเองเท่านั้น · ตอบใหม่ทับของเดิม · แอดมินปิดการตอบได้", async () => {
  const a = await makeApp();
  const o = a.order({ status: "completed" });
  a.insert("reviews", { order_id: o, shop_id: "s1", customer_id: a.id.customer, rating: 4, created_at: a.t });
  const path = `/shop/reviews/${o}/reply`;
  const reply = () => a.one("SELECT reply FROM reviews WHERE order_id = ?", o).reply;
  await a.refuse(403, ["front", "rider"], "POST", path, { reply: "ขอบคุณ" });
  await a.refuse(404, ["customer", "owner2"], "POST", path, { reply: "ขอบคุณ" });
  await a.expect(400, "owner", "POST", path, { reply: " " });
  assert.equal(reply(), null);
  await a.expect(200, "owner", "POST", path, { reply: "ขอบคุณครับ" });
  await a.expect(200, "owner", "POST", path, { reply: "ขอบคุณมากครับ" });
  assert.equal(reply(), "ขอบคุณมากครับ");
  a.setting("review_shop_reply", 0);
  await a.expect(409, "owner", "POST", path, { reply: "อีกที" });
  assert.equal(reply(), "ขอบคุณมากครับ");
});

test("รูป QR ถุงเงิน: เปลี่ยนแล้วลบรูปเก่า เก็บประวัติ และแจ้งเจ้าของ · รูปเดิมซ้ำไม่แจ้งซ้ำ", async () => {
  const a = await makeApp();
  await a.refuse(403, ["front", "rider"], "POST", "/shop/payshop-qr", imageForm());
  await a.refuse(404, ["customer"], "POST", "/shop/payshop-qr", imageForm());
  await a.expect(400, "owner", "POST", "/shop/payshop-qr", fakeImage());
  const logs = () => a.all("SELECT kind FROM payout_changes WHERE shop_id = 's1'").length;
  await a.expect(200, "owner", "POST", "/shop/payshop-qr", imageForm());
  const first = shopRow(a).payshop_qr_key;
  const same = png();
  await a.expect(200, "owner", "POST", "/shop/payshop-qr", imageForm(same));
  await a.expect(200, "owner", "POST", "/shop/payshop-qr", imageForm(same));
  assert.deepEqual([a.files.has(first), a.files.has(shopRow(a).payshop_qr_key), logs()], [false, true, 2]);
  assert.equal(a.notes("owner", "payout_changed").length, 2);
});

test("โค้ดส่วนลด: ชื่อซ้ำในร้านไม่ได้ · แก้ชื่อไม่ได้ · ร้านอื่นแก้ไม่ได้ · แอดมินระงับแล้วเปิดเองไม่ได้", async () => {
  const a = await makeApp();
  const ok = { code: "SAVE10", kind: "baht", value: 1000 };
  await a.refuse(403, ["front", "rider"], "POST", "/shop/discount-codes", ok);
  await a.refuse(404, ["customer"], "POST", "/shop/discount-codes", ok);
  for (const bad of [{ code: "a" }, { value: 0 }, { kind: "percent", value: 101 }, { total_limit: 0 }, { starts_at: a.t, ends_at: a.t - 1 }])
    await a.expect(400, "owner", "POST", "/shop/discount-codes", { ...ok, ...bad });
  const id = (await a.expect(200, "owner", "POST", "/shop/discount-codes", ok)).id;
  await a.expect(409, "owner", "POST", "/shop/discount-codes", ok);
  await a.expect(200, "owner2", "POST", "/shop/discount-codes", ok);
  const row = () => a.one("SELECT code, value, active, min_order FROM discount_codes WHERE id = ?", id);
  const path = `/shop/discount-codes/${id}`;
  await a.expect(403, "front", "PATCH", path, { active: false });
  await a.expect(404, "owner2", "PATCH", path, { active: false });
  await a.expect(400, "owner", "PATCH", path, { value: -5 });
  await a.expect(200, "owner", "PATCH", path, { value: 2000, min_order: 5000, code: "FREE99" });
  assert.deepEqual({ ...row() }, { code: "SAVE10", value: 2000, active: 1, min_order: 5000 });
  await a.expect(200, "owner", "PATCH", path, { active: false });
  assert.deepEqual([row().active, row().value], [0, 2000]);
  a.run("UPDATE discount_codes SET admin_suspended_at = ? WHERE id = ?", a.t, id);
  await a.expect(409, "owner", "PATCH", path, { active: true });
  assert.equal(row().active, 0);
});

test("โปรโมชัน: ใช้ได้เฉพาะเมนูร้านตัวเอง · แก้ เปิดปิด ลบได้เฉพาะเจ้าของ · ลบแล้วแก้ไม่ได้", async () => {
  const a = await makeApp();
  const ok = { kind: "item", name: "ลดข้าว", config: { item_ids: ["m1"], mode: "baht", value: 500 } };
  await a.refuse(403, ["customer", "front", "rider"], "POST", "/shop/promotions", ok);
  for (const bad of [
    { kind: "x" },
    { name: "" },
    { config: { item_ids: ["x1"], mode: "baht", value: 500 } },
    { config: { item_ids: ["m1"], mode: "percent", value: 91 } },
  ])
    await a.expect(400, "owner", "POST", "/shop/promotions", { ...ok, ...bad });
  const id = (await a.expect(200, "owner", "POST", "/shop/promotions", ok)).id;
  const row = () => a.one("SELECT name, active, deleted_at, config FROM promotions WHERE id = ?", id);
  const path = `/shop/promotions/${id}`;
  await a.refuse(403, ["customer", "front", "rider"], "PATCH", path, { active: false });
  await a.expect(404, "owner2", "PATCH", path, { active: false });
  await a.expect(404, "owner2", "POST", `${path}/delete`);
  await a.expect(400, "owner", "PATCH", path, { ...ok, config: { item_ids: ["x1"], mode: "baht", value: 500 } });
  await a.expect(200, "owner", "PATCH", path, { ...ok, name: "ลดเพิ่ม", config: { item_ids: ["m1", "m2"], mode: "baht", value: 700 } });
  assert.deepEqual([row().name, JSON.parse(row().config).value], ["ลดเพิ่ม", 700]);
  await a.expect(200, "owner", "PATCH", path, { active: false });
  assert.equal(row().active, 0);
  await a.refuse(403, ["front", "rider"], "POST", `${path}/delete`);
  await a.expect(200, "owner", "POST", `${path}/delete`);
  assert.ok(row().deleted_at);
  await a.expect(404, "owner", "POST", `${path}/delete`);
  await a.expect(404, "owner", "PATCH", path, { active: true });
});
