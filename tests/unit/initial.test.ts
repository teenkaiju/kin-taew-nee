import { test } from "node:test";
import assert from "node:assert/strict";
import { initialOf } from "../../src/lib/initial.ts";

test("ตัวอักษรแรกของชื่อ: ข้ามสระหน้าและเครื่องหมาย", () => {
  assert.equal(initialOf("เจ"), "จ");
  assert.equal(initialOf("ไก่ย่าง"), "ก");
  assert.equal(initialOf(" “แม่ศรี”"), "ม");
  assert.equal(initialOf("may"), "M");
  assert.equal(initialOf("🍜"), "?");
  assert.equal(initialOf(null, "#"), "#");
});
