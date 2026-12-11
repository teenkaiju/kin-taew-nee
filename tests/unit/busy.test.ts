import { test } from "node:test";
import assert from "node:assert/strict";
import { busyState, busyUpdate, isBusy, withBusy } from "../../shared/busy.ts";

const shop = { prep_minutes: 15, accept_delivery: 1, busy_extra_min: 0, busy_until: 0, delivery_pause_until: 0 };

test("ไม่ได้ตั้ง = ปกติ", () => {
  assert.equal(isBusy(busyState(shop, 100)), false);
  assert.equal(withBusy(shop, 100), shop);
});

test("บวกเวลาทำ: ลูกค้าเห็นเวลาทำรวม แล้วหมดเวลากลับเอง", () => {
  const s = { ...shop, ...busyUpdate({ action: "extra", minutes: 20 }, 1000) };
  assert.equal(withBusy(s, 1000).prep_minutes, 35);
  assert.equal(withBusy(s, 1000).accept_delivery, 1);
  assert.equal(withBusy(s, 1000 + 3600).prep_minutes, 15);
});

test("พักร้านส่ง: ปิดเฉพาะวิธีร้านส่งชั่วคราว", () => {
  const s = { ...shop, ...busyUpdate({ action: "pause_delivery", minutes: 15 }, 1000) };
  assert.equal(withBusy(s, 1000).accept_delivery, 0);
  assert.equal(withBusy(s, 1000).prep_minutes, 15);
  assert.equal(busyState(s, 1000).delivery_paused_until, 1000 + 900);
  assert.equal(withBusy(s, 1000 + 900).accept_delivery, 1);
});

test("กลับปกติล้างทั้งสองอย่าง", () => {
  assert.deepEqual(busyUpdate({ action: "clear" }, 1), { busy_extra_min: 0, busy_until: 0, delivery_pause_until: 0 });
});

test("ค่าที่ไม่อยู่ในตัวเลือก = ผิด", () => {
  assert.ok("error" in busyUpdate({ action: "extra", minutes: 15 }, 1));
  assert.ok("error" in busyUpdate({ action: "pause_delivery", minutes: 60 }, 1));
  assert.ok("error" in busyUpdate({ action: "nope" }, 1));
  assert.ok("error" in busyUpdate(null, 1));
});
