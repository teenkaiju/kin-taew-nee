import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDiscount, describeDiscount, discountAmount, normalizeCode } from "../../shared/discount.ts";

const BAHT10 = { kind: "baht" as const, value: 1000, min_order: 8000, max_discount: null };
const PCT15 = { kind: "percent" as const, value: 15, min_order: 0, max_discount: 2000 };
const WINDOW = { active: 1, starts_at: 100, ends_at: 1000, total_limit: 5, per_user_limit: 1, audience: "all" as const };

test("normalizeCode รับตัวเล็ก ตัดช่องว่าง และปฏิเสธอักษรแปลก", () => {
  assert.equal(normalizeCode(" kmutnb10 "), "KMUTNB10");
  assert.equal(normalizeCode("ab"), null);
  assert.equal(normalizeCode("ลด10"), null);
  assert.equal(normalizeCode("A-1"), null);
  assert.equal(normalizeCode(42), null);
});

test("discountAmount: บาท ต้องถึงขั้นต่ำ และไม่เกินค่าอาหาร", () => {
  assert.equal(discountAmount(BAHT10, 7900), 0);
  assert.equal(discountAmount(BAHT10, 8000), 1000);
  assert.equal(discountAmount({ ...BAHT10, min_order: 0, value: 5000 }, 3000), 3000);
});

test("discountAmount: เปอร์เซ็นต์ปัดลงเป็นสตางค์ และมีเพดาน", () => {
  assert.equal(discountAmount(PCT15, 9000), 1350);
  assert.equal(discountAmount(PCT15, 20000), 2000);
  assert.equal(discountAmount({ ...PCT15, max_discount: null }, 20000), 3000);
});

test("checkDiscount ไล่เหตุผลตามลำดับ", () => {
  const code = { ...BAHT10, ...WINDOW };
  assert.deepEqual(checkDiscount(code, 500, 9000, 0, 0, true), { ok: true, amount: 1000 });
  assert.equal((checkDiscount({ ...code, active: 0 }, 500, 9000, 0, 0, true) as any).reason, "inactive");
  assert.equal((checkDiscount(code, 50, 9000, 0, 0, true) as any).reason, "not_started");
  assert.equal((checkDiscount(code, 1001, 9000, 0, 0, true) as any).reason, "expired");
  assert.equal((checkDiscount(code, 500, 9000, 5, 0, true) as any).reason, "used_up");
  assert.equal((checkDiscount(code, 500, 9000, 1, 1, true) as any).reason, "user_limit");
  assert.equal((checkDiscount({ ...code, audience: "new" }, 500, 9000, 0, 0, false) as any).reason, "new_only");
  assert.deepEqual(checkDiscount(code, 500, 100, 0, 0, true), { ok: false, reason: "min_order", minOrder: 8000 });
  assert.equal(checkDiscount({ ...code, ends_at: null, total_limit: null, per_user_limit: null }, 99999, 9000, 99, 99, false).ok, true);
});

test("describeDiscount", () => {
  assert.equal(describeDiscount(BAHT10), "ลด 10฿ เมื่อซื้อครบ 80฿");
  assert.equal(describeDiscount(PCT15), "ลด 15% สูงสุด 20฿");
});
