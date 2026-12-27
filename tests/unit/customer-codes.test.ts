import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { applyPlatformCode, onPlatformOrderCompleted } from "../../worker/services/invite.ts";
import { cleanCustomerCode, createCustomerCode, customerCodeOver, listCustomerCodes } from "../../worker/services/customer-codes.ts";
import type { Env } from "../../worker/types.ts";

const T = 1_800_000_000;

function setup() {
  const { d1, raw } = makeD1();
  for (const u of ["owner", "a", "b", "c", "demo"])
    raw.prepare("INSERT INTO users (id, email, created_at, role, is_demo) VALUES (?, ?, 0, 'customer', ?)").run(u, `${u}@example.com`, u === "demo" ? 1 : 0);
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', 'owner', 'ร้าน', 'x', 'x', 'approved', 0)")
    .run();
  let n = 0;
  const order = (customer: string, codeId: string, status = "preparing", at = T - 3600) => {
    const id = `o${++n}`;
    raw
      .prepare(
        "INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at, platform_discount, platform_code_id) VALUES (?, ?, 's1', ?, 'pickup', ?, 9000, 7000, 'x', 0, ?, ?, 2000, ?)"
      )
      .run(id, `A${n}`, customer, status, at, at, codeId);
    return id;
  };
  return { env: { DB: d1 } as unknown as Env, raw, order };
}
const good = { code: "hello20", baht: "20", min_baht: "80", max_uses: "2", days: "30" };
const make = async (env: Env, patch = {}) => {
  const v = cleanCustomerCode({ ...good, ...patch });
  assert.ok(!("error" in v));
  return createCustomerCode(env, v, T);
};

test("โค้ดแจกลูกค้า: ตรวจค่าที่กรอก", () => {
  assert.deepEqual(cleanCustomerCode(good), { code: "HELLO20", amount: 2000, min_order: 8000, max_uses: 2, days: 30, shop_ids: null });
  for (const bad of [{ code: "A1" }, { baht: "0" }, { baht: "501" }, { max_uses: "" }, { days: "0" }, { min_baht: "-1" }])
    assert.ok("error" in cleanCustomerCode({ ...good, ...bad }), JSON.stringify(bad));
});

test("โค้ดแจกลูกค้า: คนละครั้ง ครบจำนวนแล้วใช้ไม่ได้ ออเดอร์ยกเลิกคืนสิทธิ์", async () => {
  const { env, raw, order } = setup();
  assert.equal(await make(env), null);
  const [k] = await listCustomerCodes(env, T);
  const use = (u: string | null, food = 9000, t = T) => applyPlatformCode(env, "hello20", u, food, t);
  assert.deepEqual(await use("a"), { amount: 2000, code: "HELLO20", codeId: k.id, invitedBy: null });
  assert.deepEqual(await use(null), { error: "เข้าสู่ระบบก่อนใช้โค้ดนี้" });
  assert.deepEqual(await use("a", 7000), { error: "ใช้ได้เมื่อค่าอาหารครบ 80฿" });
  assert.deepEqual(await use("demo"), { error: "บัญชีทดลองใช้โค้ดนี้ไม่ได้" });
  const o1 = order("a", k.id);
  await onPlatformOrderCompleted(env, { id: o1, code: "A1", customer_id: "a", platform_code_id: k.id }, T);
  assert.deepEqual(await use("a"), { error: "ใช้โค้ดนี้ไปแล้ว" });
  assert.ok("amount" in (await use("b"))!, "คนอื่นยังใช้ได้หลังออเดอร์แรกสำเร็จ");
  const o2 = order("b", k.id);
  assert.deepEqual(await use("c"), { error: "โค้ดนี้มีคนใช้ครบแล้ว" });
  const [full] = await listCustomerCodes(env, T);
  assert.deepEqual([full.used, full.spent], [2, 4000]);
  raw.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(o2);
  assert.ok("amount" in (await use("c"))!);
  raw.prepare("UPDATE platform_codes SET active = 0").run();
  assert.deepEqual(await use("c"), { error: "โค้ดนี้ปิดแล้ว" });
  assert.deepEqual(await use("c", 9000, T + 31 * 86400), { error: "โค้ดนี้หมดอายุแล้ว" });
});

test("โค้ดแจกลูกค้า: สั่งพร้อมกันเกินสิทธิ์ ออเดอร์ที่มาทีหลังถูกตัด", async () => {
  const { env, order } = setup();
  await make(env);
  const [k] = await listCustomerCodes(env, T);
  const ids = [order("a", k.id), order("b", k.id), order("c", k.id)];
  assert.deepEqual(await Promise.all(ids.map((id) => customerCodeOver(env, k.id, id, T))), [false, false, true]);
});

test("โค้ดแจกลูกค้า: บัญชีเดียวสั่งพร้อมกันสองออเดอร์ ได้ออเดอร์เดียว", async () => {
  const { env, order } = setup();
  await make(env, { max_uses: "10" });
  const [k] = await listCustomerCodes(env, T);
  const [x, y] = [order("a", k.id), order("a", k.id)];
  assert.equal(await customerCodeOver(env, k.id, x, T), false);
  assert.equal(await customerCodeOver(env, k.id, y, T), true);
});

test("โค้ดแจกลูกค้า: ชื่อห้ามซ้ำกับโค้ดร้าน รหัสชวน และโค้ดเดิม", async () => {
  const { env, raw } = setup();
  assert.equal(await make(env), null);
  assert.deepEqual(await make(env), { error: "มีโค้ดนี้แล้ว" });
  raw.prepare("UPDATE users SET invite_code = 'FRIEND' WHERE id = 'a'").run();
  assert.deepEqual(await make(env, { code: "FRIEND" }), { error: "มีโค้ดนี้แล้ว" });
  raw
    .prepare(
      "INSERT INTO discount_codes (id, shop_id, code, kind, value, min_order, audience, starts_at, show_public, active, created_at, updated_at) VALUES ('d', 's1', 'SHOP10', 'baht', 1000, 0, 'all', 0, 0, 1, 0, 0)"
    )
    .run();
  assert.deepEqual(await make(env, { code: "SHOP10" }), { error: "มีร้านใช้ชื่อโค้ดนี้อยู่ ใช้ชื่ออื่น" });
});

test("โค้ดแจกลูกค้า: จำกัดร้านได้ ใช้ร้านอื่นไม่ได้และบอกชื่อร้านที่ใช้ได้", async () => {
  const { env, raw } = setup();
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s2', 'owner', 'ร้านสอง', 'x', 'x', 'approved', 0)"
    )
    .run();
  assert.ok("error" in cleanCustomerCode({ ...good, shop_ids: [] }), "เลือกเฉพาะร้านแต่ไม่เลือกร้าน ห้ามกลายเป็นทุกร้าน");
  assert.ok((await make(env, { shop_ids: ["ไม่มี"] }))?.error);
  assert.equal(await make(env, { shop_ids: ["s2"] }), null);
  assert.deepEqual((await listCustomerCodes(env, T))[0].shops, [{ id: "s2", name: "ร้านสอง" }]);
  assert.ok("amount" in (await applyPlatformCode(env, "hello20", "a", 9000, T, "s2"))!);
  assert.deepEqual(await applyPlatformCode(env, "hello20", "a", 9000, T, "s1"), { error: "โค้ดนี้ใช้ได้เฉพาะร้าน ร้านสอง" });
});
