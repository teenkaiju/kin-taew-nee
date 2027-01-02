/** หน้าร้านที่ลูกค้าเห็น (GET /shop/front) และสรุปรีวิวของร้าน · ต้องตรงกับที่ลูกค้าเห็น */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, type App } from "./helpers/app.ts";

let n = 0;
function sell(a: App, items: [id: string, qty: number][], rating?: number, tags: string[] = []) {
  const id = `f${++n}`;
  a.run(
    "INSERT INTO orders (id, code, customer_id, shop_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES (?, ?, ?, 's1', 'pickup', 'completed', 1, 1, '', 0, ?, ?)",
    id,
    id,
    a.id.customer,
    a.t - 86400,
    a.t - 86400
  );
  items.forEach(([item, qty], k) =>
    a.run("INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty) VALUES (?, ?, ?, ?, 4000, ?)", `${id}-${k}`, id, item, `เมนู ${item}`, qty)
  );
  if (rating)
    a.run(
      "INSERT INTO reviews (order_id, shop_id, customer_id, rating, body, tags, created_at) VALUES (?, 's1', ?, ?, '', ?, ?)",
      id,
      a.id.customer,
      rating,
      tags.length ? JSON.stringify(tags) : null,
      a.t + n
    );
}
function menu(a: App) {
  a.run("DELETE FROM menu_items WHERE shop_id = 's1'");
  for (const [id, sort, image, available] of [
    ["p", 1, null, 1],
    ["q", 2, "images/menu/q.webp", 1],
    ["r", 3, null, 1],
    ["z", 4, null, 0],
    ["y", 5, null, 1],
  ] as const)
    a.run(
      "INSERT INTO menu_items (id, shop_id, name, price, sort, image_key, available) VALUES (?, 's1', ?, 4000, ?, ?, ?)",
      id,
      `ข้าว ${id}`,
      sort,
      image,
      available
    );
}
const ids = (l: { id: string }[]) => l.map((x) => x.id);

test("เมนูที่ขึ้นก่อนตรงกับการ์ดในหน้าแรกของลูกค้า · ยังไม่มีรีวิว = เมนูแนะนำใช้เมนูขายดี · เมนูที่เห็นก่อนและไม่มีรูปอยู่บนสุด", async () => {
  const a = await makeApp();
  menu(a);
  sell(a, [
    ["y", 5],
    ["r", 2],
    ["z", 9],
  ]);
  const f = await a.expect(200, "owner", "GET", "/shop/front");
  assert.deepEqual(
    f.top.map((m: any) => [m.id, m.sold]),
    [
      ["y", 5],
      ["r", 2],
      ["p", 0],
    ]
  );
  const shown = (await a.expect(200, "customer", "GET", "/shops")).shops.find((s: any) => s.id === "s1").top_items;
  assert.deepEqual(ids(f.top), ids(shown));
  assert.deepEqual(
    f.recommended.map((m: any) => [m.id, m.reviews]),
    [
      ["y", 0],
      ["r", 0],
      ["p", 0],
    ]
  );
  assert.deepEqual(
    f.no_photo.map((m: any) => [m.id, m.first]),
    [
      ["p", true],
      ["r", true],
      ["y", true],
      ["z", false],
    ]
  );
  assert.deepEqual([f.menus, f.listed], [5, true]);
});

test("เมนูแนะนำนับเฉพาะ 4–5 ดาวที่ยังขาย และตรงกับหน้ารายละเอียดร้าน · รีวิวของร้านบอกเมนู ดาว และป้าย", async () => {
  const a = await makeApp();
  menu(a);
  sell(a, [["q", 1]], 5, ["tasty"]);
  sell(
    a,
    [
      ["q", 1],
      ["p", 1],
      ["z", 1],
    ],
    4,
    ["tasty", "fast"]
  );
  sell(a, [["r", 9]], 1);
  const f = await a.expect(200, "owner", "GET", "/shop/front");
  assert.deepEqual(
    f.recommended.map((m: any) => [m.id, m.reviews]),
    [
      ["q", 2],
      ["p", 1],
    ]
  );
  const seen = await a.expect(200, "customer", "GET", "/shops/s1/reviews");
  assert.deepEqual(ids(seen.recommended), ids(f.recommended));
  const r = await a.expect(200, "owner", "GET", "/shop/reviews");
  assert.deepEqual(r.summary, { stars: [1, 0, 0, 1, 1], tags: { tasty: 2, fast: 1 } });
  assert.deepEqual(r.summary, seen.summary);
  assert.deepEqual(
    r.reviews.map((x: any) => [x.menu, x.menu_more]),
    [
      ["เมนู r", 0],
      ["เมนู q", 2],
      ["เมนู q", 0],
    ]
  );
});

test("ดูได้เฉพาะเจ้าของร้าน · ร้านที่ถูกซ่อนบอกว่าลูกค้ายังไม่เห็น", async () => {
  const a = await makeApp();
  await a.refuse(403, ["front", "rider"], "GET", "/shop/front");
  await a.refuse(404, ["customer"], "GET", "/shop/front");
  a.run("UPDATE shops SET fee_overdue = 1 WHERE id = 's1'");
  assert.equal((await a.expect(200, "owner", "GET", "/shop/front")).listed, false);
});
