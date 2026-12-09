import { test } from "node:test";
import assert from "node:assert/strict";
import { bkkDay, bkkMonth, monthStart, nextMonth, prevMonth } from "../../worker/lib/bkk-time.ts";
import { feeForMonth, platformTier } from "../../worker/lib/platform-fee.ts";

test("เวลาไทย: วัน/เดือนตัดที่เที่ยงคืนเวลาไทย", () => {
  // 2026-11-30 17:30 UTC = 2026-12-01 00:30 เวลาไทย
  const t = Date.UTC(2026, 10, 30, 17, 30) / 1000;
  assert.equal(bkkDay(t), "2026-12-01");
  assert.equal(bkkMonth(t), "2026-12");
  assert.equal(monthStart("2026-12"), Date.UTC(2026, 10, 30, 17, 0) / 1000);
  assert.equal(prevMonth("2026-01"), "2025-12");
  assert.equal(nextMonth("2026-12"), "2027-01");
});

test("ค่าแพลตฟอร์มขั้นบันได + ร้านใหม่เดือนแรก 100", () => {
  assert.equal(platformTier(0).fee, 100);
  assert.equal(platformTier(400).fee, 100);
  assert.equal(platformTier(401).fee, 200);
  assert.equal(platformTier(1201).tier, 3);
  assert.equal(platformTier(8001).fee, 450);
  assert.deepEqual(feeForMonth(5000, true), { tier: 0, fee: 100 });
  assert.deepEqual(feeForMonth(5000, false), { tier: 4, fee: 400 });
});
