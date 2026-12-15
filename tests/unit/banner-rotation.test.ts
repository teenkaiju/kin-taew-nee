import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bannerWeights,
  bkkHour,
  paceTarget,
  paceWeight,
  viewCost,
  canServe,
  capShare,
  nearFactor,
  noteFirstSeen,
  orderBanners,
  viewsToCount,
  REPEAT_LIMIT,
  VIEW_GAP_S,
} from "../../shared/banner-rotation.ts";

const NOW = 1_800_000_000;

/** สุ่มแบบกำหนดผลได้ (LCG) */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

function firstShare(banners: Parameters<typeof orderBanners>[0], runs = 20000) {
  const rand = seeded(42);
  const count: Record<string, number> = {};
  for (let i = 0; i < runs; i++) {
    const id = orderBanners(banners, {}, NOW, rand)[0].id;
    count[id] = (count[id] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(count).map(([k, v]) => [k, v / runs]));
}

test("ร้านที่จ่ายเท่ากันได้ขึ้นรูปแรกพอ ๆ กัน (ไม่ใช่ร้านที่จองก่อนตลอด)", () => {
  const share = firstShare(["a", "b", "c", "d", "e"].map((id) => ({ id, weight: 300 })));
  for (const id of ["a", "b", "c", "d", "e"]) assert.ok(Math.abs(share[id] - 0.2) < 0.02, `${id}=${share[id]}`);
});

test("ร้านใหม่ได้โอกาสรูปแรกมากขึ้นเล็กน้อย", () => {
  const share = firstShare([
    { id: "new", weight: 300, new_shop: true },
    { id: "old", weight: 300 },
  ]);
  assert.ok(share.new > 0.53 && share.new < 0.58, String(share.new));
});

test("ระยะทาง: ร้านใกล้ได้เพิ่มเล็กน้อย ไม่รู้ตำแหน่ง = ไม่มีผล", () => {
  assert.equal(nearFactor(null), 1);
  assert.equal(nearFactor(0), 1.2);
  assert.equal(nearFactor(1), 1.1);
  assert.equal(nearFactor(5), 1);
  const w = bannerWeights(
    [
      { id: "near", weight: 300, distance_km: 0.2 },
      { id: "far", weight: 300, distance_km: 2.5 },
    ],
    {},
    NOW
  );
  assert.ok(w[0] / w[1] > 1.15 && w[0] / w[1] < 1.2);
});

test("canServe: ส่งถึงหรือเดินไปได้", () => {
  const deliveryOnly = { methods: { pickup: false, delivery: true, dinein: false }, max_delivery_km: 3 };
  const pickupOnly = { methods: { pickup: true, delivery: false, dinein: false }, max_delivery_km: null };
  assert.equal(canServe(deliveryOnly, null), true);
  assert.equal(canServe(deliveryOnly, 2.9), true);
  assert.equal(canServe(deliveryOnly, 3.5), false);
  assert.equal(canServe(pickupOnly, 2), true);
  assert.equal(canServe(pickupOnly, 8), false);
  assert.equal(canServe({ ...deliveryOnly, max_delivery_km: null }, 1), false);
});

test("เห็นรูปแรกซ้ำครบ 3 ครั้งใน 1 ชม. → ถูกลดน้ำหนัก", () => {
  let seen = {};
  for (let i = 0; i < REPEAT_LIMIT; i++) seen = noteFirstSeen(seen, "a", NOW - 600 + i);
  const [wa, wb] = bannerWeights(
    [
      { id: "a", weight: 300 },
      { id: "b", weight: 300 },
    ],
    seen,
    NOW
  );
  assert.ok(wa < wb / 3);
  // พ้น 1 ชม. แล้วกลับมาปกติ
  const [wa2] = bannerWeights([{ id: "a", weight: 300 }], seen, NOW + 3600);
  assert.equal(wa2, 300);
});

test("capShare: ร้านเดียวไม่เกิน 40% เมื่อมี 3 ร้านขึ้นไป", () => {
  const w = capShare([1000, 100, 100, 100], 0.4);
  const total = w.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(w[0] / total - 0.4) < 1e-6);
  assert.ok(Math.abs(w[1] - w[2]) < 1e-9);
  // 2 ร้าน: เพดาน 40% เป็นไปไม่ได้ → คงเดิม
  assert.deepEqual(capShare([3, 1], 0.4), [3, 1]);
  assert.deepEqual(capShare([1, 1, 1], 0.4), [1, 1, 1]);
});

test("orderBanners ไม่ทำรายการหาย/ซ้ำ", () => {
  const list = ["a", "b", "c"].map((id) => ({ id, weight: 1 }));
  const out = orderBanners(list, {}, NOW, seeded(1));
  assert.deepEqual(out.map((b) => b.id).sort(), ["a", "b", "c"]);
});

test("viewsToCount: เครื่องเดิมนับแบนเนอร์เดิมไม่เกิน 1 ครั้งต่อ 30 นาที", () => {
  assert.deepEqual(viewsToCount(["a", "b", "a"], { a: NOW - 60 }, NOW), ["b"]);
  assert.deepEqual(viewsToCount(["a"], { a: NOW - VIEW_GAP_S - 1 }, NOW), ["a"]);
});

test("กระจายงบแบนเนอร์ทั้งวัน: ใช้เร็วกว่าแผนได้น้ำหนักลดลง งบหมดไม่ขึ้น", () => {
  assert.equal(paceTarget(0), 0);
  assert.ok(Math.abs(paceTarget(24) - 1) < 1e-9);
  assert.ok(paceTarget(13) > paceTarget(11), "ช่วงเที่ยงใช้งบมาก");
  assert.equal(paceWeight(40, 40, 12), 0);
  assert.equal(paceWeight(40, 0, 0), 40);
  assert.ok(paceWeight(40, 30, 9) < paceWeight(40, 5, 9), "ใช้ไปมากแล้วตอนเช้า = ขึ้นน้อยลง");
  assert.equal(paceWeight(40, 39, 1), 40 * 0.2);
  assert.equal(paceWeight(40, 0, 23), 40 * 1.5);
  assert.equal(bkkHour(17 * 3600), 0, "17:00 UTC = เที่ยงคืนไทย");
});

test("ค่าแบนเนอร์ต่อการแสดง: 10 Token ต่อ 150 ครั้ง ปัดลง", () => {
  assert.equal(viewCost(149, 10, 150), 9);
  assert.equal(viewCost(150, 10, 150), 10);
  assert.equal(viewCost(600, 10, 150), 40);
  assert.equal(viewCost(5, 10, 0), 0);
});
