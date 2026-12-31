/** แป้นใส่จำนวนเงิน: ตัวหนังสือบนจอ → สตางค์จำนวนเต็ม */
import { test } from "node:test";
import assert from "node:assert/strict";
import { press, satangOf, type PadKey } from "../../src/lib/money-pad.ts";

const type = (keys: string) => [...keys].reduce((s, k) => press(s, (k === "<" ? "back" : k) as PadKey), "");

test("กดแป้นแล้วได้ตัวเลขที่เห็น และสตางค์ไม่เพี้ยน", () => {
  const cases: [string, string, number][] = [
    ["35", "35", 3500],
    ["035", "35", 3500],
    [".5", "0.5", 50],
    ["19.99", "19.99", 1999],
    ["35.507", "35.50", 3550],
    ["1.1.1", "1.11", 111],
    ["123456", "1234", 123400],
    ["35<<<", "", 0],
    ["8.", "8.", 800],
    ["4.35", "4.35", 435],
  ];
  for (const [keys, shown, satang] of cases) assert.deepEqual([type(keys), satangOf(type(keys))], [shown, satang], keys);
});
