import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanOptions, priceSelection } from "../../worker/lib/menu-options.ts";

test("ตัวเลือกเมนู: บังคับเลือกขนาด + ท็อปปิ้ง", () => {
  const g = cleanOptions([
    {
      id: "size",
      name: "ขนาด",
      min: 1,
      max: 1,
      choices: [
        { id: "n", name: "ธรรมดา", price: 0 },
        { id: "s", name: "พิเศษ", price: 500 },
      ],
    },
    {
      id: "add",
      name: "เพิ่มเติม",
      min: 0,
      max: 3,
      choices: [
        { id: "egg", name: "ไข่ต้ม", price: 1000 },
        { id: "rice", name: "ข้าวเพิ่ม", price: 500 },
      ],
    },
  ])!;
  assert.ok(g);
  assert.ok("error" in priceSelection(g, []));
  const r = priceSelection(g, ["size:s", "add:egg"]);
  assert.ok(!("error" in r) && r.extra === 1500 && r.text === "พิเศษ, ไข่ต้ม");
  assert.ok("error" in priceSelection(g, ["size:n", "size:s"]));
  assert.ok("error" in priceSelection(g, ["size:n", "x:y"]));
  assert.equal(cleanOptions([{ id: "a", name: "", choices: [] }]), null);
});
