import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDeliveryFee, parseDeliveryConfig, roadDistanceKm } from "../../worker/lib/delivery-fee.ts";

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
