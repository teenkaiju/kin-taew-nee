import { test } from "node:test";
import assert from "node:assert/strict";
import { bkkDate, pass } from "../../shared/funnel.ts";

test("วันที่ตามเวลาไทย: 17:00 UTC = วันถัดไป", () => {
  assert.equal(bkkDate(Date.parse("2026-12-11T16:59:00Z")), "2026-12-11");
  assert.equal(bkkDate(Date.parse("2026-12-11T17:00:00Z")), "2026-12-12");
});

test("เปอร์เซ็นต์ที่ไปต่อ", () => {
  assert.equal(pass(0, 0), null);
  assert.equal(pass(200, 50), 25);
  assert.equal(pass(3, 2), 67);
});
