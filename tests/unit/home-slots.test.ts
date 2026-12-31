/** หน้าแรกไม่กระโดด: เมื่อไรแสดง จองที่ หรือไม่แสดง (src/lib/home-slots.ts) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { slotFor, type SlotState } from "../../src/lib/home-slots.ts";

const base: SlotState = { present: false, pending: false, remembered: false, drawn: false, held: false, shown: false, touched: false };
const slot = (s: Partial<SlotState>) => slotFor({ ...base, ...s });

test("มาทันพร้อมส่วนอื่น: แสดง แม้แตะจอไปแล้ว", () => {
  assert.equal(slot({ present: true }), "show");
  assert.equal(slot({ present: true, touched: true }), "show");
});
test("กำลังโหลด: จองที่เฉพาะเมื่อครั้งก่อนมี", () => {
  assert.equal(slot({ pending: true, remembered: true, drawn: true }), "hold");
  assert.equal(slot({ pending: true, drawn: true }), "none");
});
test("มาช้า: จองที่ไว้แล้วแสดงได้เสมอ · ไม่ได้จองแสดงเฉพาะยังไม่แตะจอ", () => {
  assert.equal(slot({ present: true, drawn: true, held: true, touched: true }), "show");
  assert.equal(slot({ present: true, drawn: true }), "show");
  assert.equal(slot({ present: true, drawn: true, touched: true }), "none");
});
test("แสดงอยู่แล้วแตะจอ: ไม่หายไป", () => assert.equal(slot({ present: true, drawn: true, shown: true, touched: true }), "show"));
test("จองไว้แต่ไม่มีของ: ยุบ · แตะจอไปแล้วคงที่ว่างไว้ ไม่ยุบใต้นิ้ว", () => {
  assert.equal(slot({ drawn: true, held: true }), "none");
  assert.equal(slot({ drawn: true, held: true, touched: true }), "blank");
});
