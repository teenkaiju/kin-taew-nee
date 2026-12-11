import { test } from "node:test";
import assert from "node:assert/strict";
import { pickSlots, slotAt, spinMenus, spinShops, spinTarget, type SpinShop } from "../../shared/spin.ts";

const shops: SpinShop[] = [
  { id: "a", is_open: true, methods: { pickup: true, delivery: true, dinein: false } },
  { id: "b", is_open: true, methods: { pickup: true, delivery: false, dinein: true } },
  { id: "c", is_open: false, methods: { pickup: true, delivery: true, dinein: true } },
];
const menus = [
  { id: "a1", shop_id: "a", price: 4500 },
  { id: "a2", shop_id: "a", price: 6500 },
  { id: "b1", shop_id: "b", price: 3500 },
  { id: "c1", shop_id: "c", price: 3000 },
];

test("กรองร้าน: เปิดอยู่ วิธีรับ งบ และร้านที่ข้าม", () => {
  const all = { openOnly: false, budget: 0, method: "all" as const };
  assert.deepEqual(
    spinShops(shops, menus, all).map((s) => s.id),
    ["a", "b", "c"]
  );
  assert.deepEqual(
    spinShops(shops, menus, { ...all, openOnly: true }).map((s) => s.id),
    ["a", "b"]
  );
  assert.deepEqual(
    spinShops(shops, menus, { ...all, method: "delivery" }).map((s) => s.id),
    ["a", "c"]
  );
  // งบ 40฿: ร้าน a ไม่มีเมนูถึง 40฿
  assert.deepEqual(
    spinShops(shops, menus, { ...all, budget: 4000 }).map((s) => s.id),
    ["b", "c"]
  );
  assert.deepEqual(
    spinShops(shops, menus, all, new Set(["b"])).map((s) => s.id),
    ["a", "c"]
  );
});

test("กรองเมนู: ใช้ตัวกรองร้าน + ราคาไม่เกินงบ", () => {
  const f = { openOnly: true, budget: 5000, method: "all" as const };
  assert.deepEqual(
    spinMenus(menus, shops, f).map((m) => m.id),
    ["a1", "b1"]
  );
  assert.deepEqual(
    spinMenus(menus, shops, { ...f, method: "dinein" }).map((m) => m.id),
    ["b1"]
  );
  assert.deepEqual(
    spinMenus(menus, shops, f, new Set(["a1"])).map((m) => m.id),
    ["b1"]
  );
});

test("เลือกลงวงล้อไม่เกิน 8 ช่อง ไม่ซ้ำ", () => {
  const items = Array.from({ length: 20 }, (_, i) => i);
  const got = pickSlots(items);
  assert.equal(got.length, 8);
  assert.equal(new Set(got).size, 8);
  assert.equal(pickSlots([1, 2, 3]).length, 3);
});

test("มุมหมุนหยุดตรงช่องที่สุ่มได้ทุกช่อง ทุกจำนวนช่อง และหมุนไปข้างหน้าเสมอ", () => {
  for (const count of [2, 3, 5, 8]) {
    let rot = 0;
    for (let round = 0; round < 50; round++) {
      const index = round % count;
      const r = round / 50;
      const next = spinTarget(rot, index, count, () => r);
      assert.ok(next - rot >= 5 * 360, "หมุนอย่างน้อย 5 รอบ");
      assert.equal(slotAt(next, count), index);
      rot = next;
    }
  }
});

test("แจกการ์ด 3 ใบ ไม่ซ้ำ และเขย่าแรงพอถึงนับ", async () => {
  const { SPIN_CARDS, isShake } = await import("../../shared/spin.ts");
  const items = Array.from({ length: 10 }, (_, i) => i);
  const got = pickSlots(items, Math.random, SPIN_CARDS);
  assert.equal(got.length, 3);
  assert.equal(new Set(got).size, 3);
  assert.equal(pickSlots([1, 2], Math.random, SPIN_CARDS).length, 2);
  assert.equal(isShake({ x: 0, y: 9.8, z: 0 }, { x: 1, y: 9.5, z: 0.5 }), false);
  assert.equal(isShake({ x: -12, y: 9.8, z: 0 }, { x: 14, y: 5, z: 3 }), true);
});
