import { test } from "node:test";
import assert from "node:assert/strict";
import { maskBadWords } from "../../shared/clean-words.ts";

test("กรองคำหยาบ: แทนเฉพาะคำ ข้อความที่เหลืออยู่ครบ", () => {
  assert.equal(maskBadWords("ข้าวเย็นมาก ไอ้สัตว์"), "ข้าวเย็นมาก ***");
  assert.equal(maskBadWords("what the FUCK is this"), "what the *** is this");
  assert.equal(maskBadWords("เหี้ยมาก"), "***มาก");
});

test("ไม่แตะคำอาหารและคำทั่วไป", () => {
  for (const s of [
    "แกงกะหรี่ไก่ 2 ที่ ไม่เผ็ด",
    "กะหรี่ปั๊บ",
    "วางบนหีบน้ำแข็ง",
    "ขอดอกไม้จีน",
    "ใกล้ต้นดอกทองกวาว",
    "ตึกกระดองเต่า",
    "สัตว์น้ำ",
    "ข้าวเย็นหมดแล้ว",
    "Shiitake mushroom",
    "เห็ดชิทาเกะ",
    "Scunthorpe",
    "สัสดีอำเภอ",
    "อีดอกไม้ร้านนี้",
  ])
    assert.equal(maskBadWords(s), s);
});
