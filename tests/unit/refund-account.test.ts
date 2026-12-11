import { test } from "node:test";
import assert from "node:assert/strict";
import { maskAccountNo, parseRefundAccount } from "../../worker/lib/refund-account.ts";

test("mask keeps only the last 4 digits", () => {
  assert.equal(maskAccountNo("0812345678"), "xxxxxx5678");
  assert.equal(maskAccountNo("1234567890123"), "xxxxxxxxx0123");
  assert.equal(maskAccountNo("1234"), "1234");
  assert.equal(maskAccountNo(null), null);
  assert.equal(maskAccountNo(""), null);
});

test("promptpay: phone or 13-digit id, dashes stripped", () => {
  const r = parseRefundAccount({ channel: "promptpay", account_no: "081-234-5678", account_name: "  สมชาย ใจดี ", bank: "กสิกรไทย" });
  assert.deepEqual(r, { ok: true, account: { channel: "promptpay", account_no: "0812345678", account_name: "สมชาย ใจดี", bank: null } });
  assert.equal(parseRefundAccount({ channel: "promptpay", account_no: "1234567890123", account_name: "a" }).ok, true);
  assert.equal(parseRefundAccount({ channel: "promptpay", account_no: "812345678", account_name: "a" }).ok, false);
  assert.equal(parseRefundAccount({ channel: "promptpay", account_no: "12345678901", account_name: "a" }).ok, false);
});

test("unknown channel falls back to promptpay", () => {
  const r = parseRefundAccount({ channel: "crypto", account_no: "0812345678", account_name: "a" });
  assert.ok(r.ok && r.account.channel === "promptpay");
});

test("bank needs a bank name and 10-15 digits", () => {
  const ok = parseRefundAccount({ channel: "bank", account_no: "123-4-56789-0", account_name: "a", bank: "กรุงไทย" });
  assert.deepEqual(ok, { ok: true, account: { channel: "bank", account_no: "1234567890", account_name: "a", bank: "กรุงไทย" } });
  assert.equal(parseRefundAccount({ channel: "bank", account_no: "1234567890", account_name: "a", bank: " " }).ok, false);
  assert.equal(parseRefundAccount({ channel: "bank", account_no: "123456789", account_name: "a", bank: "กรุงไทย" }).ok, false);
  assert.equal(parseRefundAccount({ channel: "bank", account_no: "1234567890123456", account_name: "a", bank: "กรุงไทย" }).ok, false);
});

test("account name is required and trimmed to 80 chars", () => {
  const empty = parseRefundAccount({ channel: "promptpay", account_no: "0812345678", account_name: "   " });
  assert.deepEqual(empty, { ok: false, error: "กรุณาใส่ชื่อบัญชี" });
  const long = parseRefundAccount({ channel: "promptpay", account_no: "0812345678", account_name: "ก".repeat(100) });
  assert.ok(long.ok && long.account.account_name.length === 80);
});

test("non-string input is rejected, not thrown", () => {
  assert.equal(parseRefundAccount({ channel: "promptpay", account_no: 812345678, account_name: ["x"] }).ok, false);
});
