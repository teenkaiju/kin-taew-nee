import { test } from "node:test";
import assert from "node:assert/strict";
import { joinNote, splitNote, tidyNote, savedBody, savedFields, savedNote } from "../../shared/drop-note.ts";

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

test("ชื่อเรียกส่วนตัวไม่ไปถึงร้าน · แถวเดิมที่ไม่มีชื่อสถานที่ใช้ชื่อเดิม", () => {
  const home = { ...savedBody("บ้าน", " S9 Residence "), note: "ห้อง 305" };
  assert.equal(home.label, "บ้าน");
  assert.equal(savedNote(home), "S9 Residence · ห้อง 305");
  assert.deepEqual(savedFields(home), { nick: "บ้าน", place: "S9 Residence" });
  assert.deepEqual(savedBody("", "หอเอ"), { label: "หอเอ", place: "หอเอ" });
  assert.deepEqual(savedFields({ label: "หอเดิม", place: null }), { nick: "", place: "หอเดิม" });
  assert.equal(savedNote({ label: "หอเดิม", place: null, note: null }), "หอเดิม");
});
