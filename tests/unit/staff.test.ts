import { test } from "node:test";
import assert from "node:assert/strict";
import { inviteCode, normalizeInvite, staffDenied } from "../../worker/services/staff.ts";

test("inviteCode: 6 ตัว อ่านง่าย และผ่าน normalizeInvite", () => {
  for (let i = 0; i < 50; i++) {
    const c = inviteCode();
    assert.equal(c.length, 6);
    assert.doesNotMatch(c, /[01OIL]/);
    assert.equal(normalizeInvite(c.toLowerCase()), c);
  }
  assert.equal(normalizeInvite("kt7-q2m"), "KT7Q2M");
  assert.equal(normalizeInvite("KT7Q2"), null);
  assert.equal(normalizeInvite("KT7Q2O"), null);
  assert.equal(normalizeInvite(123), null);
});

test("staffDenied: เจ้าของทำได้ทุกอย่าง", () => {
  assert.equal(staffDenied("owner", "PATCH", "/", ["promptpay_id"]), null);
  assert.equal(staffDenied("owner", "GET", "/report"), null);
});

test("staffDenied: หน้าร้าน/ครัว ทำออเดอร์ กดของหมด แต่ไม่เห็นเงินหรือแก้เมนู", () => {
  assert.equal(staffDenied("front", "GET", "/orders"), null);
  assert.equal(staffDenied("front", "POST", "/orders/abc/advance"), null);
  assert.equal(staffDenied("front", "POST", "/orders/abc/confirm-payment"), null);
  assert.equal(staffDenied("front", "POST", "/orders/abc/assign"), null);
  assert.equal(staffDenied("front", "PATCH", "/menu/items/x", ["available"]), null);
  assert.equal(staffDenied("front", "PATCH", "/ingredients/x", ["available"]), null);
  assert.ok(staffDenied("front", "PATCH", "/menu/items/x", ["price"]));
  assert.ok(staffDenied("front", "PATCH", "/menu/items/x", ["available", "name"]));
  assert.ok(staffDenied("front", "PATCH", "/", ["is_open"]));
  assert.ok(staffDenied("front", "GET", "/report"));
  assert.ok(staffDenied("front", "GET", "/refunds"));
  assert.ok(staffDenied("front", "GET", "/tokens"));
  assert.ok(staffDenied("front", "GET", "/discount-codes"));
  assert.ok(staffDenied("front", "GET", "/staff"));
  assert.ok(staffDenied("front", "POST", "/orders/abc/not-paid"));
  assert.ok(staffDenied("front", "GET", "/support"));
  assert.ok(staffDenied("front", "POST", "/menu/items"));
  assert.ok(staffDenied("front", "GET", "/deliveries"));
});

test("staffDenied: พนักงานส่งเห็นแค่งานที่มอบให้", () => {
  assert.equal(staffDenied("delivery", "GET", "/deliveries"), null);
  assert.equal(staffDenied("delivery", "POST", "/deliveries/abc/out"), null);
  assert.equal(staffDenied("delivery", "POST", "/deliveries/abc/done"), null);
  assert.ok(staffDenied("delivery", "GET", "/orders"));
  assert.ok(staffDenied("delivery", "GET", "/menu"));
  assert.ok(staffDenied("delivery", "POST", "/orders/abc/advance"));
  assert.ok(staffDenied("delivery", "GET", "/staff/couriers"));
});
