import { test } from "node:test";
import assert from "node:assert/strict";
import { APP_FEATURE_KEYS, cleanAppFeatures, parseAppFeatures } from "../../shared/app-features.ts";

test("ฟีเจอร์ในแอป: ค่าเริ่มต้นปิด", () => {
  assert.deepEqual(parseAppFeatures({}), { table_scan: false });
  assert.deepEqual(parseAppFeatures({ app_table_scan: "0" }), { table_scan: false });
  assert.deepEqual(parseAppFeatures({ app_table_scan: "yes" }), { table_scan: false });
  assert.deepEqual(parseAppFeatures({ app_table_scan: "1" }), { table_scan: true });
  assert.deepEqual(APP_FEATURE_KEYS, ["app_table_scan"]);
});

test("ฟีเจอร์ในแอป: ตรวจค่าที่แอดมินส่งมา", () => {
  assert.deepEqual(cleanAppFeatures({ table_scan: true }), { table_scan: true });
  assert.deepEqual(cleanAppFeatures({ table_scan: false }), { table_scan: false });
  assert.ok("error" in cleanAppFeatures({ table_scan: "1" }));
  assert.ok("error" in cleanAppFeatures({ other: true }));
  assert.ok("error" in cleanAppFeatures({}));
  assert.ok("error" in cleanAppFeatures(null));
});
