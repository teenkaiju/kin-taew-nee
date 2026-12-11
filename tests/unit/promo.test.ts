import { test } from "node:test";
import assert from "node:assert/strict";
import { applyPromos, parseConfig, parseSchedule, promoLive, scheduleText, type Promo } from "../../shared/promo.ts";

const base = { active: 1, starts_at: 0, ends_at: null, schedule: null } as const;
const item = (id: string, cfg: any): Promo => ({ ...base, id, name: id, kind: "item", config: cfg });
const spend = (id: string, cfg: any): Promo => ({ ...base, id, name: id, kind: "spend", config: cfg });
const bogo = (id: string, item_id: string): Promo => ({ ...base, id, name: id, kind: "bogo", config: { item_id } });

test("schedule: Mon–Fri 14:00–16:00 Bangkok time", () => {
  const s = parseSchedule({ days: [5, 1, 2, 3, 4], from: 840, to: 960 });
  assert.deepEqual(s, { days: [1, 2, 3, 4, 5], from: 840, to: 960 });
  assert.equal(scheduleText(s as any), "จ–ศ 14:00–16:00");
  const p = { ...base, schedule: s as any };
  // 2026-12-11 is a Friday. 15:00 BKK = 08:00 UTC
  assert.equal(promoLive(p, Date.UTC(2026, 11, 11, 8, 0) / 1000), true);
  assert.equal(promoLive(p, Date.UTC(2026, 11, 11, 9, 0) / 1000), false); // 16:00 ends
  assert.equal(promoLive(p, Date.UTC(2026, 11, 12, 8, 0) / 1000), false); // Saturday
  assert.equal(parseSchedule({ days: [], from: 1, to: 2 }), "invalid");
  assert.equal(parseSchedule({ days: [1], from: 900, to: 800 }), "invalid");
});

test("config validation", () => {
  assert.ok("error" in parseConfig("combo", { items: [{ id: "a", qty: 1 }], price: 5000 }));
  assert.ok(
    "config" in
      parseConfig("combo", {
        items: [
          { id: "a", qty: 1 },
          { id: "b", qty: 1 },
        ],
        price: 5000,
      })
  );
  assert.ok("error" in parseConfig("spend", { min: 10000, mode: "baht", value: 10000 }));
  assert.ok("error" in parseConfig("item", { item_ids: ["a"], mode: "percent", value: 95 }));
});

test("item discount applies per unit on base price, best promo per item", () => {
  const r = applyPromos(
    [item("p10", { item_ids: ["a"], mode: "baht", value: 1000, max: null }), item("p20pct", { item_ids: ["a", "b"], mode: "percent", value: 20, max: 500 })],
    [
      { id: "a", base: 4000, qty: 2 },
      { id: "b", base: 2000, qty: 1 },
    ],
    10000,
    0
  );
  // a: 10฿ vs 20% of 40 = 8฿ (cap 5฿) → 10฿ × 2 · b: 20% of 20 = 4฿
  assert.equal(r.itemSaving, 2000 + 400);
  assert.deepEqual(
    r.applied.map((a) => [a.id, a.amount]),
    [
      ["p10", 2000],
      ["p20pct", 400],
    ]
  );
});

test("buy 1 get 1 counts pairs across lines", () => {
  const r = applyPromos(
    [bogo("b1", "tea")],
    [
      { id: "tea", base: 2500, qty: 1 },
      { id: "tea", base: 2500, qty: 2 },
    ],
    7500,
    0
  );
  assert.equal(r.itemSaving, 2500);
});

test("spend promo uses food after item promos, picks the best, free delivery only for delivery", () => {
  const promos = [
    item("p", { item_ids: ["a"], mode: "baht", value: 1000, max: null }),
    spend("s15", { min: 15000, mode: "baht", value: 1500, max: null }),
    spend("free", { min: 15000, mode: "free_delivery", value: 0, max: null }),
  ];
  const lines = [{ id: "a", base: 16000, qty: 1 }];
  // 160 − 10 = 150 → reaches 150
  const pickup = applyPromos(promos, lines, 16000, 0);
  assert.equal(pickup.spendSaving, 1500);
  assert.equal(pickup.freeDelivery, false);
  const delivery = applyPromos(promos, lines, 16000, 2000);
  assert.equal(delivery.freeDelivery, true);
  assert.equal(delivery.spendSaving, 0);
  const below = applyPromos(promos, [{ id: "a", base: 15500, qty: 1 }], 15500, 0);
  assert.equal(below.spendSaving, 0);
});
