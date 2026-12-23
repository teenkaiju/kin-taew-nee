import { test } from "node:test";
import assert from "node:assert/strict";
import { PAUSED_UNTIL, currentSlot, dayCloseAt, isShopOpen, nextOpenAt, openState, parseHours, slotCloseAt } from "../../shared/hours.ts";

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

const at = (h: number, m = 0, day = 9) => Date.UTC(2026, 11, day, h - 7, m) / 1000; // เวลาไทย
const every = (...slots: [number, number][]) => JSON.stringify({ auto: true, days: Array.from({ length: 7 }, () => slots) });

test("ปิดรับออเดอร์ชั่วคราว: ปิดจนกว่าจะกดเปิดเอง ทั้งร้านที่ตั้งเวลาและไม่ตั้ง", () => {
  const hours = every([600, 1200]);
  for (const s of [
    { is_open: 1, hours: null, closed_until: PAUSED_UNTIL },
    { is_open: 0, hours, closed_until: PAUSED_UNTIL },
  ]) {
    for (const d of [9, 10, 20]) assert.equal(openState(s, at(12, 0, d)), "paused");
    assert.equal(isShopOpen(s, at(12)), false);
    assert.equal(nextOpenAt(s, at(12)), null);
  }
});

test("ปิดร้าน: ร้านตั้งเวลาไว้ปิดถึงหมดวัน แล้วเปิดเองวันถัดไปที่ไม่ใช่วันหยุด", () => {
  const hours = every([600, 840], [1020, 1200]); // 10:00–14:00, 17:00–20:00
  const s = { is_open: 0, hours, closed_until: dayCloseAt(parseHours(hours), at(12)) };
  assert.equal(openState(s, at(12)), "closed");
  assert.equal(openState(s, at(18)), "closed"); // รอบเย็นวันเดียวกันก็ยังปิด
  assert.equal(openState(s, at(10, 0, 10)), "open");
  assert.equal(nextOpenAt(s, at(12)), at(10, 0, 10));
  const closures = JSON.stringify([{ from: "2026-12-10", to: "2026-12-11" }]);
  assert.equal(nextOpenAt({ ...s, closures }, at(12)), at(10, 0, 12));
  // นอกเวลาเฉย ๆ ก็บอกได้ว่าเปิดอีกทีเมื่อไร · ร้านที่กดเปิดเองไม่มีเวลาเปิด
  assert.equal(nextOpenAt({ is_open: 0, hours }, at(15)), at(17));
  assert.equal(nextOpenAt({ is_open: 0, hours: null }, at(15)), null);
});

test("ปิดร้าน: ร้านขายข้ามเที่ยงคืนนับเป็นวันขายเดียวกัน", () => {
  const h = parseHours(every([0, 120], [1080, 1440])); // 18:00–02:00
  assert.equal(dayCloseAt(h, at(23)), at(2, 0, 10));
  assert.equal(dayCloseAt(h, at(1)), at(2)); // ตี 1 ปิดถึงตี 2 แล้วเย็นนี้เปิดปกติ
  assert.equal(nextOpenAt({ is_open: 0, hours: JSON.stringify(h), closed_until: dayCloseAt(h, at(1)) }, at(1)), at(18));
});
