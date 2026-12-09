import { test } from "node:test";
import assert from "node:assert/strict";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { promptPayPayload, normalizePromptPayId } from "../../worker/lib/promptpay.ts";

test("crc16 matches the CCITT-FALSE check value", () => {
  assert.equal(crc16("123456789"), "29B1");
});

test("promptpay payload for a phone number", () => {
  const p = promptPayPayload("081-234-5678", 10000);
  assert.match(p, /^000201010212/);
  assert.ok(p.includes("0016A000000677010111011300668123456785"));
  assert.ok(p.includes("5406100.00"));
  assert.equal(p.slice(-4), crc16(p.slice(0, -4)));
});

test("promptpay id normalisation", () => {
  assert.deepEqual(normalizePromptPayId("1234567890123"), { tag: "02", value: "1234567890123" });
  assert.equal(normalizePromptPayId("12345"), null);
});
