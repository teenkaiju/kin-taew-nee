import { test } from "node:test";
import assert from "node:assert/strict";
import { joinNote, splitNote, tidyNote } from "../../shared/drop-note.ts";

test("ชื่อหอกับชั้น ห้อง: แยกและรวมกลับได้เท่าเดิม พิมพ์ช่องเดียวก็ได้", () => {
  assert.deepEqual(splitNote("หอสวนพุด · ห้อง 305 · ฝากยาม"), { place: "หอสวนพุด", more: "ห้อง 305 · ฝากยาม" });
  assert.deepEqual(splitNote("หอสวนพุด "), { place: "หอสวนพุด ", more: "" });
  for (const n of ["หอ · ห้อง 1", " · ห้อง 1", "หอ", ""]) {
    const { place, more } = splitNote(n);
    assert.equal(joinNote(place, more), n);
  }
  assert.equal(tidyNote(" · ห้อง 1 "), "ห้อง 1");
  assert.equal(tidyNote("หอ  · "), "หอ");
});
