import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ASSET_LINKS_PATH, SHOP_ANDROID_PACKAGE, assetLinks, parseFingerprints } from "../../shared/android.ts";
import { edgeRoute } from "../../worker/edge.ts";

const A = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, "0").toUpperCase()).join(":");
const B = A.replace(/^00/, "FF");

test("parseFingerprints: รับเฉพาะ SHA-256 รูปแบบ AA:BB:… ตัดซ้ำ ไม่สนตัวพิมพ์", () => {
  assert.deepEqual(parseFingerprints(undefined), []);
  assert.deepEqual(parseFingerprints(""), []);
  assert.deepEqual(parseFingerprints(`${A.toLowerCase()}, ${B} ,${A}`), [A, B]);
  assert.deepEqual(parseFingerprints("AA:BB, not-a-key"), []);
});

test("assetLinks: ว่างเมื่อยังไม่มีกุญแจ · มีกุญแจแล้วผูกแพ็กเกจแอปร้านค้า", () => {
  assert.deepEqual(assetLinks(SHOP_ANDROID_PACKAGE, ""), []);
  const out = assetLinks(SHOP_ANDROID_PACKAGE, `${A},${B}`);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].relation, ["delegate_permission/common.handle_all_urls"]);
  assert.equal(out[0].target.package_name, "com.kintaewnee.shop");
  assert.deepEqual(out[0].target.sha256_cert_fingerprints, [A, B]);
});

test("เว็บร้านค้าตอบ assetlinks.json เอง · เว็บแอดมินไม่ตอบ · อยู่ใน run_worker_first", () => {
  const url = new URL(`https://kin-taew-nee-shop.kintaewnee.workers.dev${ASSET_LINKS_PATH}`);
  assert.deepEqual(edgeRoute(url, "shop"), { assetLinks: true });
  assert.ok(!("assetLinks" in edgeRoute(new URL(`https://kin-taew-nee-admin.kintaewnee.workers.dev${ASSET_LINKS_PATH}`), "admin")));
  assert.ok(readFileSync("wrangler.shop.jsonc", "utf8").includes(`"${ASSET_LINKS_PATH}"`));
});

test("แอปร้านค้าเปิดเว็บร้านค้า และแพ็กเกจตรงกับที่เว็บยืนยัน", () => {
  const gradle = readFileSync("android-shop/app/build.gradle", "utf8");
  assert.ok(gradle.includes(`applicationId "${SHOP_ANDROID_PACKAGE}"`));
  assert.ok(gradle.includes('def webHost = "kin-taew-nee-shop.kintaewnee.workers.dev"'));
});

test("isShopAppReferrer: รู้ว่าเปิดในแอปร้านค้าจาก Play (ซ่อนการเติม Token)", async () => {
  const { isShopAppReferrer } = await import("../../shared/android.ts");
  assert.equal(isShopAppReferrer(`android-app://${SHOP_ANDROID_PACKAGE}`), true);
  assert.equal(isShopAppReferrer(`android-app://${SHOP_ANDROID_PACKAGE}/`), true);
  assert.equal(isShopAppReferrer(`ANDROID-APP://${SHOP_ANDROID_PACKAGE.toUpperCase()}`), true);
  assert.equal(isShopAppReferrer("android-app://com.kintaewnee.customer"), false);
  assert.equal(isShopAppReferrer(`android-app://${SHOP_ANDROID_PACKAGE}.evil`), false);
  assert.equal(isShopAppReferrer("https://kin-taew-nee-shop.kintaewnee.workers.dev/shop"), false);
  assert.equal(isShopAppReferrer(""), false);
  assert.equal(isShopAppReferrer(undefined), false);
});
