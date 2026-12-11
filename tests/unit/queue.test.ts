import { test } from "node:test";
import assert from "node:assert/strict";
import { effectiveQueueMinutes, medianGapMinutes, pickupSlots, queueLabel, slotText, waitMinutes } from "../../shared/queue.ts";

// 2026-12-09 (พุธ) 12:02 เวลาไทย = 05:02 UTC
const WED_1202 = Date.UTC(2026, 11, 9, 5, 2) / 1000;
// เปิดทุกวัน 10:00–14:00
const HOURS = JSON.stringify({ auto: true, days: Array.from({ length: 7 }, () => [[600, 840]]) });

test("queueLabel เติมศูนย์ข้างหน้า", () => {
  assert.equal(queueLabel(7), "07");
  assert.equal(queueLabel(123), "123");
});

test("waitMinutes = เวลาทำ + คิวก่อนหน้า × นาทีต่อออเดอร์", () => {
  assert.equal(waitMinutes(0, 10, 3), 10);
  assert.equal(waitMinutes(4, 10, 3), 22);
  assert.equal(waitMinutes(-2, 0, 3), 1);
});

test("pickupSlots: ปิดนัด (capacity 0) = ไม่มีช่วง", () => {
  assert.deepEqual(pickupSlots({ is_open: 1, hours: HOURS, prep_minutes: 10 }, WED_1202, 0, {}), []);
});

test("pickupSlots: เริ่มหลังเวลาทำ ปัดขึ้น 15 นาที จบที่เวลาปิด และหักที่ถูกจอง", () => {
  const slots = pickupSlots({ is_open: 1, hours: HOURS, prep_minutes: 10 }, WED_1202, 3, {});
  // 12:02 + 10 นาที = 12:12 → ช่วงแรก 12:15 · ช่วงสุดท้าย 13:45 (ปิด 14:00)
  assert.equal(slotText(slots[0].at), "12:15–12:30");
  assert.equal(slotText(slots[slots.length - 1].at), "13:45–14:00");
  assert.equal(slots.length, 7);
  const taken = { [slots[0].at]: 3, [slots[1].at]: 1 };
  const again = pickupSlots({ is_open: 1, hours: HOURS, prep_minutes: 10 }, WED_1202, 3, taken);
  assert.equal(again[0].left, 0);
  assert.equal(again[1].left, 2);
});

test("pickupSlots: ปิดชั่วคราวถึง 13:00 = ไม่มีช่วงก่อน 13:00", () => {
  const until = WED_1202 + 58 * 60; // 13:00
  const slots = pickupSlots({ is_open: 1, hours: HOURS, closed_until: until, prep_minutes: 10 }, WED_1202, 3, {});
  assert.equal(slotText(slots[0].at), "13:00–13:15");
});

test("pickupSlots: โหมดเปิด-ปิดเอง ให้นัดได้ภายใน 3 ชม. และต้องเปิดอยู่", () => {
  const manual = JSON.stringify({ auto: false, days: [] });
  assert.equal(pickupSlots({ is_open: 1, hours: manual, prep_minutes: 10 }, WED_1202, 2, {}).length, 12);
  assert.equal(pickupSlots({ is_open: 0, hours: manual, prep_minutes: 10 }, WED_1202, 2, {}).length, 0);
});

test("effectiveQueueMinutes: ใช้ค่าอัตโนมัติเมื่อเปิดและมีค่า", () => {
  assert.equal(effectiveQueueMinutes({ queue_minutes: 3, queue_auto: 1, queue_minutes_auto: 5 }), 5);
  assert.equal(effectiveQueueMinutes({ queue_minutes: 3, queue_auto: 0, queue_minutes_auto: 5 }), 3);
  assert.equal(effectiveQueueMinutes({ queue_minutes: 4, queue_auto: 1, queue_minutes_auto: null }), 4);
});

test("medianGapMinutes: ค่ากลางของช่วงห่าง ≤ 20 นาที และต้องมีข้อมูลพอ", () => {
  const base = 1_800_000_000;
  const every4min = Array.from({ length: 22 }, (_, i) => base + i * 240);
  assert.equal(medianGapMinutes(every4min), 4);
  // ช่วงห่างเกิน 20 นาที (ร้านว่าง) ไม่นับ
  assert.equal(medianGapMinutes([...every4min, base + 22 * 240 + 3600]), 4);
  assert.equal(medianGapMinutes(every4min.slice(0, 10)), null);
});
