/** การ์ดร้านหน้าแรก: เมนูขายดีไม่เกิน 3 อย่างจาก GET /shops */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { topItemsByShop } from "../../worker/services/food-index.ts";

const DAY = 86400;
const now = () => Math.floor(Date.now() / 1000);

function setup() {
  const db = makeD1();
  const run = (sql: string, ...v: (string | number | null)[]) => db.raw.prepare(sql).run(...v);
  run("INSERT INTO users (id, email, name, created_at) VALUES ('c', 'c@example.com', 'ลูกค้า', 1)");
  for (const id of ["rice", "tea", "new"])
    run("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES (?, 'c', ?, 'x', 'x', 'approved', 1)", id, id);
  const menu = (shop: string, id: string, name: string, sort: number, available = 1) =>
    run("INSERT INTO menu_items (id, shop_id, name, price, sort, available) VALUES (?, ?, ?, 4000, ?, ?)", id, shop, name, sort, available);
  menu("rice", "a", "ข้าวมันไก่ต้ม", 1);
  menu("rice", "b", "ข้าวมันไก่ทอด", 2);
  menu("rice", "c", "ข้าวมันไก่ย่าง", 3, 0);
  menu("rice", "d", "ข้าวมันไก่ผสม", 4);
  menu("rice", "w", "น้ำเปล่า", 5);
  menu("tea", "t1", "ชาไทย", 1);
  menu("tea", "t2", "ชานมไข่มุก", 2);
  menu("new", "n1", "ข้าวผัดหมู", 2);
  menu("new", "n2", "กะเพราไก่", 1);
  let n = 0;
  const sell = (shop: string, item: string, qty: number, status = "completed", ago = DAY) => {
    const id = `o${++n}`;
    run(
      "INSERT INTO orders (id, code, customer_id, shop_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES (?, ?, 'c', ?, 'pickup', ?, 1, 1, '', 0, ?, ?)",
      id,
      id,
      shop,
      status,
      now() - ago,
      now() - ago
    );
    run("INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty) VALUES (?, ?, ?, ?, 4000, ?)", id, id, item, item, qty);
  };
  const top = async (shop: string) => (await topItemsByShop({ DB: db.d1 } as never))({ id: shop } as never).map((x) => x.id);
  return { sell, top };
}

test("เรียงตามจำนวนที่ขายได้ 30 วัน · ของหมดไม่ขึ้น · น้ำของร้านข้าวอยู่ท้าย · ออเดอร์ที่ยกเลิกหรือเก่าไม่นับ", async () => {
  const { sell, top } = setup();
  sell("rice", "w", 50);
  sell("rice", "d", 5);
  sell("rice", "c", 9);
  sell("rice", "b", 2);
  sell("rice", "a", 40, "cancelled");
  sell("rice", "a", 40, "completed", 31 * DAY);
  sell("tea", "t2", 1);
  assert.deepEqual(await top("rice"), ["d", "b", "a"]);
  assert.deepEqual(await top("tea"), ["t2", "t1"], "ร้านน้ำเรียงตามยอดขายปกติ");
  assert.deepEqual(await top("new"), ["n2", "n1"], "ยังไม่เคยขาย = ตามลำดับที่ร้านจัด");
  assert.deepEqual(await top("ไม่มีร้านนี้"), []);
});
