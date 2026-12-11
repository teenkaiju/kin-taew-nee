import { test } from "node:test";
import assert from "node:assert/strict";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { parseSlipQr } from "../../worker/lib/slip-qr.ts";
import { slipCheck } from "../../shared/slip.ts";

const slipPayload = (bank: string, ref: string, country = "TH") => {
  const body = tlv("00", tlv("00", "000001") + tlv("01", bank) + tlv("02", ref)) + tlv("51", country) + "9104";
  return body + crc16(body);
};

test("slip QR parse + CRC check", () => {
  const body = tlv("00", tlv("00", "000001") + tlv("01", "004") + tlv("02", "015123ABC456DEF789")) + tlv("51", "TH") + "9104";
  const payload = body + crc16(body);
  assert.deepEqual(parseSlipQr(payload), { bankCode: "004", transRef: "015123ABC456DEF789" });
  assert.equal(parseSlipQr(body + "0000"), null);
  assert.equal(parseSlipQr("hello"), null);
});

test("slip QR: ไม่ใช่ TH / รหัสธนาคารไม่ใช่ 3 หลัก / เลขอ้างอิงสั้น = ไม่รับ", () => {
  assert.equal(parseSlipQr(slipPayload("004", "015123ABC456DEF789", "US")), null);
  assert.equal(parseSlipQr(slipPayload("04", "015123ABC456DEF789")), null);
  assert.equal(parseSlipQr(slipPayload("KBK", "015123ABC456DEF789")), null);
  assert.equal(parseSlipQr(slipPayload("014", "12345")), null);
  assert.deepEqual(parseSlipQr(slipPayload("014", "2026121112345678")), { bankCode: "014", transRef: "2026121112345678" });
});

test("PromptPay QR สำหรับจ่าย (ไม่ใช่สลิป) ไม่ผ่าน", () => {
  const body =
    tlv("00", "01") +
    tlv("01", "12") +
    tlv("29", tlv("00", "A000000677010111") + tlv("01", "0066812345678")) +
    tlv("53", "764") +
    tlv("54", "120.00") +
    tlv("58", "TH") +
    "6304";
  assert.equal(parseSlipQr(body + crc16(body)), null);
});

test("ผลตรวจ: ธนาคารที่รู้จัก + ทันเวลา = ผ่าน", () => {
  const c = slipCheck({ bankCode: "004", transRef: "015123ABC456DEF789" }, { late: false });
  assert.equal(c.verdict, "pass");
  assert.equal(c.bank_name, "กสิกรไทย");
  assert.equal(c.ref_tail, "F789");
  assert.deepEqual(c.reasons, []);
});

test("ผลตรวจ: ธนาคารไม่รู้จัก หรือ แนบช้า = เตือน", () => {
  assert.deepEqual(slipCheck({ bankCode: "999", transRef: "ABCDEF123456" }, { late: false }).reasons, ["bank_unknown"]);
  const late = slipCheck({ bankCode: "014", transRef: "ABCDEF123456" }, { late: true });
  assert.equal(late.verdict, "warn");
  assert.deepEqual(late.reasons, ["late"]);
});
