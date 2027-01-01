/** รีวิวหน้าร้าน: สรุปดาว ป้าย ชื่อที่ปิดไว้ เมนูที่สั่ง เมนูแนะนำ และวันที่ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { agoOf } from "../../shared/ago.ts";
import { maskName } from "../../worker/routes/engage.ts";
import engage from "../../worker/routes/engage.ts";
import { makeD1 } from "./helpers/d1.ts";

const at = (s: string) => Math.floor(Date.parse(`${s}T12:00:00+07:00`) / 1000);

test("วันที่รีวิว: เดือนนี้เป็นวันที่ นอกนั้นเป็นกี่วัน กี่เดือน กี่ปีที่แล้ว", () => {
  const now = at("2027-01-15");
  assert.deepEqual(agoOf(at("2027-01-01"), now), { unit: "date" });
  assert.deepEqual(agoOf(at("2026-12-31"), now), { unit: "day", n: 15 });
  assert.deepEqual(agoOf(at("2026-12-15"), now), { unit: "month", n: 1 });
  assert.deepEqual(agoOf(at("2026-02-16"), now), { unit: "month", n: 10 });
  assert.deepEqual(agoOf(at("2025-01-15"), now), { unit: "year", n: 2 });
  assert.deepEqual(agoOf(at("2026-12-31"), at("2027-01-01")), { unit: "day", n: 1 });
});

test("ชื่อคนรีวิว: เห็นแค่ตัวแรก สระหน้าไม่นับ", () => {
  assert.deepEqual(["เมย์ ใจดี", "ก้อง", "may", "", "ไอซ์"].map(maskName), ["ม***", "ก***", "M***", "ล***", "อ***"]);
});

test("GET /shops/:id/reviews: สรุปจากทุกรีวิวที่แสดง · กรองตามป้าย · เมนูแนะนำนับเฉพาะ 4–5 ดาวที่ยังขาย", async () => {
  const db = makeD1();
  const run = (sql: string, ...v: (string | number | null)[]) => db.raw.prepare(sql).run(...v);
  run("INSERT INTO users (id, email, name, created_at) VALUES ('c', 'c@example.com', 'เมย์ ใจดี', 1)");
  run("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s', 'c', 'ร้าน', 'x', 'x', 'approved', 1)");
  for (const [id, available] of [
    ["a", 1],
    ["b", 1],
    ["gone", 0],
  ] as const)
    run("INSERT INTO menu_items (id, shop_id, name, price, sort, available) VALUES (?, 's', ?, 4000, 1, ?)", id, `เมนู ${id}`, available);
  const review = (n: number, rating: number, tags: string[], items: string[], hidden = false) => {
    run(
      "INSERT INTO orders (id, code, customer_id, shop_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES (?, ?, 'c', 's', 'pickup', 'completed', 1, 1, '', 0, 1, 1)",
      `o${n}`,
      `o${n}`
    );
    items.forEach((i, k) =>
      run("INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty) VALUES (?, ?, ?, ?, 1, 1)", `o${n}-${k}`, `o${n}`, i, `เมนู ${i}`)
    );
    run(
      "INSERT INTO reviews (order_id, shop_id, customer_id, rating, body, tags, created_at, hidden_at) VALUES (?, 's', 'c', ?, '', ?, ?, ?)",
      `o${n}`,
      rating,
      tags.length ? JSON.stringify(tags) : null,
      n,
      hidden ? 1 : null
    );
  };
  review(1, 5, ["tasty", "fast"], ["a", "b", "gone"]);
  review(2, 4, ["tasty"], ["a"]);
  review(3, 1, [], ["b"]);
  review(4, 5, ["kind"], ["b"], true);
  const get = async (q = "") => (await engage.request(`/shops/s/reviews${q}`, {}, { DB: db.d1 } as never)).json() as Promise<any>;
  const all = await get();
  assert.deepEqual(all.summary, { stars: [1, 0, 0, 1, 1], tags: { tasty: 2, fast: 1 } });
  assert.deepEqual(all.recommended, [
    { id: "a", reviews: 2 },
    { id: "b", reviews: 1 },
  ]);
  assert.deepEqual([all.reviews[2].menu, all.reviews[2].menu_more, all.reviews[2].name], ["เมนู a", 2, "ม***"]);
  const fast = await get("?tag=fast");
  assert.deepEqual([fast.reviews.length, fast.summary.stars], [1, all.summary.stars]);
  assert.equal((await get("?tag=x%25")).reviews.length, 3, "ป้ายที่ไม่รู้จัก = ไม่กรอง");
});
