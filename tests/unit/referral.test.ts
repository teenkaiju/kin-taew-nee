import { test } from "node:test";
import assert from "node:assert/strict";
import { REF_ALPHABET, REF_LEN, makeRefCode, normalizeRefCode } from "../../shared/referral.ts";

test("รหัสชวน: สุ่มได้ 6 ตัวจากตัวอักษรที่ไม่สับสน", () => {
  const code = makeRefCode(crypto.getRandomValues(new Uint8Array(6)));
  assert.equal(code.length, REF_LEN);
  for (const ch of code) assert.ok(REF_ALPHABET.includes(ch));
  assert.ok(!/[01OIL]/.test(REF_ALPHABET));
});

test("รหัสชวน: รับตัวพิมพ์เล็ก ช่องว่าง และขีด", () => {
  assert.equal(normalizeRefCode(" k7m-2qx "), "K7M2QX");
  assert.equal(normalizeRefCode("K7M2QX"), "K7M2QX");
});

test("รหัสชวน: ผิดรูปแบบ = null", () => {
  assert.equal(normalizeRefCode("K7M2Q"), null);
  assert.equal(normalizeRefCode("K7M2Q0"), null);
  assert.equal(normalizeRefCode(123456), null);
  assert.equal(normalizeRefCode(""), null);
});
