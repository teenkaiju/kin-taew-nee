import { test } from "node:test";
import assert from "node:assert/strict";
import { currentSlot, isShopOpen, parseHours, slotCloseAt } from "../../shared/hours.ts";

// 2026-12-09 (พุธ) 12:00 เวลาไทย = 05:00 UTC
const WED_NOON = Date.UTC(2026, 11, 9, 5, 0) / 1000;

test("parseHours ทำความสะอาดข้อมูลแปลก ๆ", () => {
  const h = parseHours({
    auto: true,
    days: [
      [[600, 500]],
      [[0, 2000]],
      [
        [600, 700],
        [800, 900],
        [1000, 1100],
        [1200, 1300],
      ],
      "x",
    ],
  });
  assert.equal(h.auto, true);
  assert.deepEqual(h.days[0], []); // open > close
  assert.deepEqual(h.days[1], []); // เกิน 1440
  assert.equal(h.days[2].length, 3); // ไม่เกิน 3 ช่วง
  assert.equal(h.days.length, 7);
  assert.deepEqual(parseHours("not json").days.flat(), []);
});

test("โหมดอัตโนมัติ: เปิดเฉพาะในช่วงเวลา และปิดชั่วคราวได้", () => {
  const days = [[], [], [], [[600, 840]], [], [], []] as [number, number][][];
  const hours = JSON.stringify({ auto: true, days });
  assert.equal(isShopOpen({ is_open: 0, hours }, WED_NOON), true);
  assert.equal(isShopOpen({ is_open: 1, hours }, WED_NOON + 3 * 3600), false); // 15:00 นอกเวลา
  const slot = currentSlot(parseHours(hours), WED_NOON)!;
  assert.equal(slotCloseAt(slot, WED_NOON) - WED_NOON, 2 * 3600); // ปิด 14:00
  assert.equal(isShopOpen({ is_open: 1, hours, closed_until: WED_NOON + 60 }, WED_NOON), false);
});

test("โหมดปกติ: ใช้สวิตช์เปิด/ปิด", () => {
  assert.equal(isShopOpen({ is_open: 1, hours: null }, WED_NOON), true);
  assert.equal(isShopOpen({ is_open: 0, hours: null }, WED_NOON), false);
});
