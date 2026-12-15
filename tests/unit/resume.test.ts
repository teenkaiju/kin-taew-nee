import { test } from "node:test";
import assert from "node:assert/strict";
import { PAGE_MS, PAY_MS, orderIdOf, pickResume, rememberable } from "../../shared/resume.ts";

const now = 1_800_000_000_000;

test("rememberable ไม่จำหน้าแรก ล็อกอิน ร้าน แอดมิน ลบบัญชี", () => {
  assert.equal(rememberable("/"), false);
  assert.equal(rememberable("/login"), false);
  assert.equal(rememberable("/login/continue"), false);
  assert.equal(rememberable("/shop/orders"), false);
  assert.equal(rememberable("/admin"), false);
  assert.equal(rememberable("/account/delete"), false);
  assert.equal(rememberable("/o/abc"), true);
  assert.equal(rememberable("/s/x/checkout"), true);
  assert.equal(rememberable("/shopx"), true);
});

test("orderIdOf อ่านเฉพาะหน้าออเดอร์", () => {
  assert.equal(orderIdOf("/o/abc"), "abc");
  assert.equal(orderIdOf("/o/abc/cancel"), null);
  assert.equal(orderIdOf("/orders"), null);
});

test("หน้าจ่ายเงิน: กลับได้ทั้งเบราว์เซอร์และแอปติดตั้ง ภายใน 6 ชม.", () => {
  const saved = { path: "/o/abc", at: now - 2 * 3600_000, paying: true };
  assert.deepEqual(pickResume(saved, now, { standalone: false }), { kind: "pay", path: "/o/abc", orderId: "abc" });
  assert.deepEqual(pickResume(saved, now, { standalone: true }), { kind: "pay", path: "/o/abc", orderId: "abc" });
  assert.equal(pickResume({ ...saved, at: now - PAY_MS - 1 }, now, { standalone: false }), null);
});

test("หน้าอื่น: กลับเฉพาะแอปติดตั้ง ภายใน 30 นาที", () => {
  const saved = { path: "/s/x/checkout", at: now - 10 * 60_000 };
  assert.deepEqual(pickResume(saved, now, { standalone: true }), { kind: "page", path: "/s/x/checkout" });
  assert.equal(pickResume(saved, now, { standalone: false }), null);
  assert.equal(pickResume({ ...saved, at: now - PAGE_MS - 1 }, now, { standalone: true }), null);
  // ออเดอร์ที่จ่ายแล้ว (paying ไม่ติด) = หน้าธรรมดา
  assert.deepEqual(pickResume({ path: "/o/abc", at: now - 60_000 }, now, { standalone: true }), { kind: "page", path: "/o/abc" });
});

test("ข้อมูลเสีย/หน้าแรก/เวลาในอนาคต = อยู่หน้าแรก", () => {
  assert.equal(pickResume(null, now, { standalone: true }), null);
  assert.equal(pickResume({ path: "/", at: now }, now, { standalone: true }), null);
  assert.equal(pickResume({ path: "/o/a", at: now + 5000, paying: true }, now, { standalone: true }), null);
  assert.equal(pickResume({ path: 5 as any, at: now }, now, { standalone: true }), null);
});
