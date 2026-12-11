import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanMaintenance, liveMaintenance, MAINT_OFF, parseMaintenance } from "../../shared/maintenance.ts";

test("ค่าเริ่มต้น = ปิด", () => {
  assert.deepEqual(parseMaintenance({}), MAINT_OFF);
});

test("อ่านค่าจาก platform_settings", () => {
  assert.deepEqual(parseMaintenance({ maintenance_on: "1", maintenance_note: "ปรับระบบ", maintenance_until: "2000" }), {
    on: true,
    note: "ปรับระบบ",
    until: 2000,
  });
  assert.equal(parseMaintenance({ maintenance_on: "1", maintenance_until: "0" }).until, null);
});

test("เลยเวลาสิ้นสุดแล้ว = ปิดเอง", () => {
  const m = { on: true, note: "", until: 1000 };
  assert.equal(liveMaintenance(m, 999).on, true);
  assert.equal(liveMaintenance(m, 1000).on, false);
  assert.equal(liveMaintenance({ ...m, until: null }, 99999).on, true);
});

test("ตรวจค่าที่แอดมินส่งมา", () => {
  assert.deepEqual(cleanMaintenance({ on: true, minutes: 30, note: "  ด่วน " }, 100), { on: true, note: "ด่วน", until: 100 + 30 * 60 });
  assert.deepEqual(cleanMaintenance({ on: true, minutes: 0 }, 100), { on: true, note: "", until: null });
  assert.deepEqual(cleanMaintenance({ on: false, minutes: 999 }, 100), MAINT_OFF);
  assert.ok("error" in cleanMaintenance({ on: true, minutes: 45 }, 100));
  assert.ok("error" in cleanMaintenance({ on: "yes" }, 100));
  assert.ok("error" in cleanMaintenance(null, 100));
});
