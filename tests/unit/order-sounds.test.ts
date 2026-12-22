import test from "node:test";
import assert from "node:assert/strict";
import { dueReminders, statusSound } from "../../shared/order-sounds.ts";

test("ลูกค้า: ส่งสลิปแล้วกับอาหารพร้อมมีเสียง ขั้นอื่นเงียบ", () => {
  assert.equal(statusSound("awaiting_slip", "slip_review"), "paid");
  assert.equal(statusSound("pending_payment", "slip_review"), "paid");
  assert.equal(statusSound("awaiting_slip", "preparing"), "paid"); // สลิปผ่านอัตโนมัติ
  assert.equal(statusSound("preparing", "ready"), "ready");
  assert.equal(statusSound("delivering", "delivered"), "ready");
  for (const [a, b] of [
    [undefined, "ready"], // เพิ่งเปิดหน้า
    ["ready", "ready"],
    ["slip_review", "preparing"],
    ["preparing", "delivering"],
    ["pending_payment", "awaiting_slip"],
    ["pending_payment", "cancelled"],
    ["ready", "completed"],
  ] as const)
    assert.equal(statusSound(a, b), null, `${a} → ${b}`);
});

test("ร้าน: ออเดอร์รอนานเตือนที่ 5 นาที แล้วทุก 10 นาที", () => {
  const t0 = 1_800_000_000;
  const o = [{ id: "a", since: t0 }];
  assert.deepEqual(dueReminders(o, new Map(), t0 + 299), []);
  assert.deepEqual(dueReminders(o, new Map(), t0 + 300), ["a"]);
  const seen = new Map([["a", t0 + 300]]);
  assert.deepEqual(dueReminders(o, seen, t0 + 899), []);
  assert.deepEqual(dueReminders(o, seen, t0 + 900), ["a"]);
});
