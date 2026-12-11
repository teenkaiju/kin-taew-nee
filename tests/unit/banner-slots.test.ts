import { test } from "node:test";
import assert from "node:assert/strict";
import { allocateSlots, bannerSchedule, bkkWeekStart, type ScheduleBanner } from "../../worker/lib/banner-slots.ts";

const DAY = 86400;
// พุธ 16 ธ.ค. 2026 10:00 เวลาไทย
const NOW = Date.UTC(2026, 11, 16, 3, 0) / 1000;

const live = (id: string, startDaysAgo: number, name = id): ScheduleBanner => ({
  id,
  shop_name: name,
  review: "approved",
  starts_at: NOW - startDaysAgo * DAY,
  ends_at: NOW - startDaysAgo * DAY + 7 * DAY,
  created_at: NOW - startDaysAgo * DAY - 3600,
});
const pending = (id: string, createdAgo: number): ScheduleBanner => ({
  id,
  shop_name: id,
  review: "pending",
  starts_at: 0,
  ends_at: 0,
  created_at: NOW - createdAgo,
});

test("สัปดาห์เริ่มวันจันทร์ 00:00 เวลาไทย", () => {
  assert.equal(bkkWeekStart(NOW), Date.UTC(2026, 11, 13, 17, 0) / 1000); // จันทร์ 14 ธ.ค. 00:00 ไทย = 13 ธ.ค. 17:00 UTC
  // อาทิตย์ 23:59 ไทยยังเป็นสัปดาห์เดิม · จันทร์ 00:00 ไทยขึ้นสัปดาห์ใหม่
  const mon = Date.UTC(2026, 11, 20, 17, 0) / 1000;
  assert.equal(bkkWeekStart(mon - 60), bkkWeekStart(NOW));
  assert.equal(bkkWeekStart(mon), mon);
});

test("แจกช่องคงที่: ผ่านแล้วเรียงตามเวลาเริ่ม แล้วรอตรวจตามเวลาจอง", () => {
  const { lanes, overflow } = allocateSlots([pending("p2", 60), live("b", 1), pending("p1", 600), live("a", 5)], 5, NOW);
  assert.deepEqual(
    lanes.map((l) => l.map((x) => x.b.id)),
    [["a"], ["b"], ["p1"], ["p2"], []]
  );
  assert.equal(overflow, 0);
  // ลำดับข้อมูลเข้าไม่มีผล
  const again = allocateSlots([live("a", 5), pending("p1", 600), live("b", 1), pending("p2", 60)], 5, NOW);
  assert.deepEqual(
    again.lanes.map((l) => l.map((x) => x.b.id)),
    lanes.map((l) => l.map((x) => x.b.id))
  );
});

test("แบนเนอร์ที่หมดแล้วไม่กินช่อง · เกินจำนวนช่องนับเป็นล้น", () => {
  const ended = live("old", 10);
  const { lanes, overflow } = allocateSlots([ended, live("a", 1), live("b", 2), pending("p", 10)], 2, NOW);
  assert.deepEqual(
    lanes.map((l) => l.map((x) => x.b.id)),
    [["b"], ["a"]]
  );
  assert.equal(overflow, 1);
});

test("ตารางสัปดาห์นี้ + สัปดาห์หน้า", () => {
  // a เริ่ม 5 วันก่อน → หมดศุกร์ 18 ธ.ค. · b เริ่มเมื่อวาน → หมด 22 ธ.ค. (สัปดาห์หน้า)
  const s = bannerSchedule([live("a", 5, "ร้าน A"), live("b", 1, "ร้าน B"), pending("p", 60)], 3, NOW);
  assert.equal(s.weeks.length, 2);
  assert.deepEqual(
    s.weeks.map((w) => [w.start_day, w.end_day]),
    [
      ["2026-12-14", "2026-12-20"],
      ["2026-12-21", "2026-12-27"],
    ]
  );
  assert.deepEqual(
    s.weeks[0].cells.map((c) => [c.slot, c.state, c.shop_name]),
    [
      [1, "live", "ร้าน A"],
      [2, "live", "ร้าน B"],
      [3, "pending", "p"],
    ]
  );
  assert.equal(s.weeks[0].cells[0].until, NOW + 2 * DAY);
  // สัปดาห์หน้า: a หมดแล้ว → ว่าง · b ยังอยู่ถึงอังคาร · รอตรวจยังกินช่อง (ถ้าผ่านตอนนี้จะแสดงถึงพุธหน้า)
  assert.deepEqual(
    s.weeks[1].cells.map((c) => c.state),
    ["free", "live", "pending"]
  );
  assert.equal(s.can_approve_now, true);
  assert.equal(s.next_free_at, null);
});

test("ช่องที่ขึ้นอยู่เต็ม: กดผ่านได้เมื่อแบนเนอร์ที่ขึ้นอยู่หมดพอ", () => {
  const s = bannerSchedule([live("a", 5), live("b", 1), live("c", 3), pending("p", 60)], 2, NOW);
  assert.equal(s.can_approve_now, false);
  // ขึ้นอยู่ 3 ช่อง 2 → ต้องรอให้หมด 2 อัน: a (หมด +2 วัน) แล้ว c (หมด +4 วัน)
  assert.equal(s.next_free_at, NOW + 4 * DAY);
  assert.equal(s.overflow, 2);
  const none = bannerSchedule([pending("p", 60)], 0, NOW);
  assert.equal(none.can_approve_now, false);
  assert.equal(none.next_free_at, null);
  assert.deepEqual(none.weeks[0].cells, []);
});
