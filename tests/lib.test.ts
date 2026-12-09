import { test } from "node:test";
import assert from "node:assert/strict";
import { crc16, tlv } from "../worker/lib/emv.ts";
import { promptPayPayload, normalizePromptPayId } from "../worker/lib/promptpay.ts";
import { parseSlipQr } from "../worker/lib/slip.ts";
import { computeDeliveryFee, parseDeliveryConfig, roadDistanceKm } from "../worker/lib/fee.ts";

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

test("slip QR parse + CRC check", () => {
  const body = tlv("00", tlv("00", "000001") + tlv("01", "004") + tlv("02", "015123ABC456DEF789")) + tlv("51", "TH") + "9104";
  const payload = body + crc16(body);
  assert.deepEqual(parseSlipQr(payload), { bankCode: "004", transRef: "015123ABC456DEF789" });
  assert.equal(parseSlipQr(body + "0000"), null);
  assert.equal(parseSlipQr("hello"), null);
});

const cfg = parseDeliveryConfig(
  JSON.stringify({
    min_order: 5000,
    fee_tiers: [
      { up_to_km: 3, fee: 1500 },
      { up_to_km: 1, fee: 1000 },
    ],
    rules: [
      { type: "free_over", min_subtotal: 10000 },
      { type: "discount_over", min_subtotal: 6000, discount: 500 },
    ],
  })
);

test("delivery fee tiers and rules (cheapest single rule)", () => {
  assert.deepEqual(computeDeliveryFee(cfg, 5500, 0.8), { ok: true, fee: 1000, baseFee: 1000, nextFreeAt: 10000 });
  assert.equal((computeDeliveryFee(cfg, 8000, 2.5) as any).fee, 1000); // 15 - 5
  assert.equal((computeDeliveryFee(cfg, 12000, 2.5) as any).fee, 0);
  assert.equal((computeDeliveryFee(cfg, 4000, 1) as any).reason, "below_min_order");
  assert.equal((computeDeliveryFee(cfg, 8000, 4) as any).reason, "too_far");
});

test("road distance uses factor", () => {
  const d = roadDistanceKm(13.8188, 100.5146, 13.8278, 100.5146, 1.3);
  assert.ok(d > 1.2 && d < 1.4, String(d));
});

import { cleanOptions, priceSelection } from "../worker/lib/options.ts";
test("ตัวเลือกเมนู: บังคับเลือกขนาด + ท็อปปิ้ง", () => {
  const g = cleanOptions([
    { id: "size", name: "ขนาด", min: 1, max: 1, choices: [{ id: "n", name: "ธรรมดา", price: 0 }, { id: "s", name: "พิเศษ", price: 500 }] },
    { id: "add", name: "เพิ่มเติม", min: 0, max: 3, choices: [{ id: "egg", name: "ไข่ต้ม", price: 1000 }, { id: "rice", name: "ข้าวเพิ่ม", price: 500 }] },
  ])!;
  assert.ok(g);
  assert.ok("error" in priceSelection(g, []));
  const r = priceSelection(g, ["size:s", "add:egg"]);
  assert.ok(!("error" in r) && r.extra === 1500 && r.text === "พิเศษ, ไข่ต้ม");
  assert.ok("error" in priceSelection(g, ["size:n", "size:s"]));
  assert.ok("error" in priceSelection(g, ["size:n", "x:y"]));
  assert.equal(cleanOptions([{ id: "a", name: "", choices: [] }]), null);
});
