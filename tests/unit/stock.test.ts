import { test } from "node:test";
import assert from "node:assert/strict";
import { applyStock, priceSelection, type OptGroup } from "../../shared/menu.ts";

const meat: OptGroup = {
  id: "g1",
  name: "เนื้อ",
  min: 1,
  max: 1,
  choices: [
    { id: "a", name: "ไก่ล้วน", price: 0 },
    { id: "b", name: "หมูแดง", price: 1000, ingredients: ["pork"] },
  ],
};

test("วัตถุดิบหลักหมด = เมนูหมด", () => {
  const r = applyStock({ available: 1, ingredients: ["chicken"], options: [] }, new Set(["chicken"]));
  assert.equal(r.available, 0);
  assert.deepEqual(r.stock_out, ["chicken"]);
});

test("วัตถุดิบของตัวเลือกหมด = ตัวเลือกนั้นหมด แต่เมนูยังขายได้", () => {
  const r = applyStock({ available: 1, ingredients: [], options: [meat] }, new Set(["pork"]));
  assert.equal(r.available, 1);
  assert.equal(r.options[0].choices[1].sold_out, true);
  assert.equal(r.options[0].choices[0].sold_out, false);
  const bad = priceSelection(r.options, ["g1:b"]);
  assert.ok("error" in bad && String(bad.error).includes("หมด"));
  const ok = priceSelection(r.options, ["g1:a"]);
  assert.ok(!("error" in ok));
});

test("กลุ่มบังคับเลือกที่ตัวเลือกหมดทุกตัว = เมนูหมด", () => {
  const only: OptGroup = { ...meat, choices: [meat.choices[1]] };
  const r = applyStock({ available: 1, options: [only] }, new Set(["pork"]));
  assert.equal(r.available, 0);
});

test("ร้านปิดเมนูเอง ยังหมดแม้วัตถุดิบครบ", () => {
  assert.equal(applyStock({ available: 0, options: [] }, new Set()).available, 0);
});
