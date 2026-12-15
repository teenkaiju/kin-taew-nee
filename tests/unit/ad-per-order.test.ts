import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { adMinDailyBudget, chargeAdOrder, markAdOrder, recordAdClick, sponsoredShopIds } from "../../worker/services/ads.ts";
import type { Env } from "../../worker/types.ts";

function setup(balance: number, budget = 20) {
  const { d1, raw } = makeD1();
  for (const u of ["owner", "staff", "c1"]) raw.prepare("INSERT INTO users (id, email, created_at) VALUES (?, ?, 0)").run(u, `${u}@example.com`);
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, token_balance, created_at) VALUES ('s1', 'owner', 'ร้าน', 'x', 'x', 'approved', ?, 0)"
    )
    .run(balance);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st1', 's1', 'staff', 'front', 0)").run();
  raw.prepare("INSERT INTO ad_search (shop_id, active, daily_budget, updated_at) VALUES ('s1', 1, ?, 0)").run(budget);
  const env = { DB: d1 } as unknown as Env;
  let n = 0;
  const order = (customer = "c1") => {
    const id = `o${++n}`;
    raw
      .prepare(
        "INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at) VALUES (?, ?, 's1', ?, 'pickup', 'pending', 50, 50, 'x', 0, 0, 0)"
      )
      .run(id, `A${n}`, customer);
    return id;
  };
  const complete = (id: string) => raw.prepare("UPDATE orders SET status = 'completed' WHERE id = ?").run(id);
  const balanceOf = () => (raw.prepare("SELECT token_balance AS b FROM shops WHERE id = 's1'").get() as { b: number }).b;
  const ledger = () =>
    (raw.prepare("SELECT delta, kind FROM token_ledger WHERE shop_id = 's1'").all() as { delta: number; kind: string }[]).map((r) => ({ ...r }));
  return { env, raw, order, complete, balanceOf, ledger };
}

test("สั่งจากการ์ดโฆษณาแล้วสำเร็จ: หัก 2 Token ครั้งเดียว · กดซ้ำไม่หักซ้ำ", async () => {
  const { env, order, complete, balanceOf, ledger } = setup(10);
  const id = order();
  assert.equal(await markAdOrder(env, id, "s1", "c1"), true);
  assert.deepEqual((await chargeAdOrder(env, id)).charged, false, "ยังไม่สำเร็จ ไม่หัก");
  complete(id);
  assert.equal((await chargeAdOrder(env, id)).charged, true);
  assert.equal((await chargeAdOrder(env, id)).charged, false);
  assert.equal(balanceOf(), 8);
  assert.deepEqual(ledger(), [{ delta: -2, kind: "ad_order" }]);
});

test("กดการ์ดโฆษณาไม่คิดเงิน (นับเป็นสถิติเท่านั้น)", async () => {
  const { env, balanceOf, ledger } = setup(10);
  assert.deepEqual(await recordAdClick(env, "s1", "ip:a", null), { counted: true });
  assert.equal(balanceOf(), 10);
  assert.deepEqual(ledger(), []);
});

test("ไม่หัก: ออเดอร์ปกติ (ไม่ได้มาจากการ์ด) · เจ้าของ/พนักงานสั่งเอง", async () => {
  const { env, order, complete, balanceOf } = setup(10);
  const plain = order();
  complete(plain);
  assert.equal((await chargeAdOrder(env, plain)).charged, false);
  for (const who of ["owner", "staff"]) {
    const id = order(who);
    assert.equal(await markAdOrder(env, id, "s1", who), false);
    complete(id);
    assert.equal((await chargeAdOrder(env, id)).charged, false);
  }
  assert.equal(balanceOf(), 10);
});

test("งบต่อวันเต็ม: ไม่หักเกินงบ และร้านหลุดจากการ์ดโฆษณา", async () => {
  const { env, order, complete, balanceOf } = setup(100, 4);
  const ids = [order(), order(), order()];
  for (const id of ids) assert.equal(await markAdOrder(env, id, "s1", "c1"), true);
  for (const id of ids) (complete(id), await chargeAdOrder(env, id));
  assert.equal(balanceOf(), 96);
  assert.equal((await sponsoredShopIds(env)).has("s1"), false);
});

test("Token ไม่พอ: ไม่หักและไม่ขึ้นการ์ดโฆษณา", async () => {
  const { env, raw, order, complete, balanceOf } = setup(3);
  const id = order();
  await markAdOrder(env, id, "s1", "c1");
  raw.prepare("UPDATE shops SET token_balance = 1 WHERE id = 's1'").run();
  complete(id);
  assert.equal((await chargeAdOrder(env, id)).charged, false);
  assert.equal(balanceOf(), 1);
  assert.equal((await sponsoredShopIds(env)).has("s1"), false);
});

test("งบต่อวันขั้นต่ำ = อย่างน้อยค่า 2 ออเดอร์", () => {
  assert.equal(adMinDailyBudget({ search_min_daily_budget: 1, ad_order_price: 2 }), 4);
  assert.equal(adMinDailyBudget({ search_min_daily_budget: 10, ad_order_price: 2 }), 10);
});
