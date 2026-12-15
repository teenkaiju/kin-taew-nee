import { test } from "node:test";
import assert from "node:assert/strict";
import { ANDROID_PACKAGE, assetLinks, parseFingerprints } from "../../shared/android.ts";

const A = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, "0").toUpperCase()).join(":");
const B = A.replace(/^00/, "FF");

test("parseFingerprints: รับเฉพาะ SHA-256 รูปแบบ AA:BB:… ตัดซ้ำ ไม่สนตัวพิมพ์", () => {
  assert.deepEqual(parseFingerprints(undefined), []);
  assert.deepEqual(parseFingerprints(""), []);
  assert.deepEqual(parseFingerprints(`${A.toLowerCase()}, ${B} ,${A}`), [A, B]);
  assert.deepEqual(parseFingerprints("AA:BB, not-a-key"), []);
});

test("assetLinks: ว่างเมื่อยังไม่มีกุญแจ · มีกุญแจแล้วผูกแพ็กเกจแอปลูกค้า", () => {
  assert.deepEqual(assetLinks(""), []);
  const out = assetLinks(`${A},${B}`);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].relation, ["delegate_permission/common.handle_all_urls"]);
  assert.equal(out[0].target.package_name, ANDROID_PACKAGE);
  assert.deepEqual(out[0].target.sha256_cert_fingerprints, [A, B]);
});
