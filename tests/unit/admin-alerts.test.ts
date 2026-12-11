import { test } from "node:test";
import assert from "node:assert/strict";
import { alertDelivery, cleanKinds, defaultPrefs, inQuietHours, maskEmail, normalizeOrderCode, parsePrefs } from "../../shared/admin-alerts.ts";

// 2026-12-11 เวลาไทย
const at = (h: number, m = 0) => Date.UTC(2026, 11, 11, h - 7, m) / 1000;

test("ค่าเริ่มต้น: เปิดทุกอย่างยกเว้นแบนเนอร์ และเปิดช่วงไม่รบกวน", () => {
  const p = defaultPrefs();
  assert.equal(p.kinds.banner, false);
  assert.equal(p.kinds.dispute, true);
  assert.equal(p.quiet, true);
});

test("parsePrefs: ค่าเสียหรือไม่รู้จักใช้ค่าเริ่มต้น", () => {
  assert.deepEqual(parsePrefs(null), defaultPrefs());
  assert.deepEqual(parsePrefs({ kinds: "not json", quiet: 1 }), defaultPrefs());
  const p = parsePrefs({ kinds: JSON.stringify({ support: false, banner: true, hack: true }), quiet: 0 });
  assert.equal(p.kinds.support, false);
  assert.equal(p.kinds.banner, true);
  assert.equal("hack" in p.kinds, false);
  assert.equal(p.quiet, false);
});

test("cleanKinds รับเฉพาะ boolean ของประเภทที่รู้จัก", () => {
  const k = cleanKinds({ topup: false, dispute: "no", x: true });
  assert.equal(k.topup, false);
  assert.equal(k.dispute, true);
  assert.equal("x" in k, false);
});

test("ช่วงไม่รบกวน 00:00–07:00 เวลาไทย", () => {
  assert.equal(inQuietHours(at(0, 0)), true);
  assert.equal(inQuietHours(at(6, 59)), true);
  assert.equal(inQuietHours(at(7, 0)), false);
  assert.equal(inQuietHours(at(23, 59)), false);
});

test("alertDelivery: ปิด = none · กลางคืน = inbox ยกเว้นเรื่องร้องเรียน", () => {
  const p = defaultPrefs();
  assert.equal(alertDelivery(p, "banner", at(12)), "none");
  assert.equal(alertDelivery(p, "support", at(12)), "push");
  assert.equal(alertDelivery(p, "support", at(3)), "inbox");
  assert.equal(alertDelivery(p, "dispute", at(3)), "push");
  assert.equal(alertDelivery({ ...p, quiet: false }, "support", at(3)), "push");
});

test("maskEmail และ normalizeOrderCode", () => {
  assert.equal(maskEmail("tonkla@gmail.com"), "ton••••@gmail.com");
  assert.equal(maskEmail("ab@x.co"), "ab••••@x.co");
  assert.equal(maskEmail(null), "");
  assert.equal(normalizeOrderCode(" #udk-cv "), "UDKCV");
});
