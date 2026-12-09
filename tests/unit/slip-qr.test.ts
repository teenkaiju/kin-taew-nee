import { test } from "node:test";
import assert from "node:assert/strict";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { parseSlipQr } from "../../worker/lib/slip-qr.ts";

test("slip QR parse + CRC check", () => {
  const body = tlv("00", tlv("00", "000001") + tlv("01", "004") + tlv("02", "015123ABC456DEF789")) + tlv("51", "TH") + "9104";
  const payload = body + crc16(body);
  assert.deepEqual(parseSlipQr(payload), { bankCode: "004", transRef: "015123ABC456DEF789" });
  assert.equal(parseSlipQr(body + "0000"), null);
  assert.equal(parseSlipQr("hello"), null);
});
