import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_RULE, appVersionKeys, cleanAppVersions, compareVersions, needsUpdate, parseAppVersions, validStoreUrl } from "../../shared/app-version.ts";
import { bumpVersion, parseReleaseTag, releaseFileName, releaseTag, webVersionLabel } from "../../shared/release.ts";

test("เทียบเวอร์ชันทีละช่อง", () => {
  assert.ok(compareVersions("1.2.0", "1.10.0") < 0);
  assert.equal(compareVersions("1.2", "1.2.0"), 0);
  assert.ok(compareVersions("2", "1.9.9") > 0);
});

test("ต้องอัปเดตเมื่อเก่ากว่าขั้นต่ำเท่านั้น", () => {
  assert.equal(needsUpdate("0.1.0", "1.0.0"), true);
  assert.equal(needsUpdate("1.0.0", "1.0.0"), false);
  assert.equal(needsUpdate("1.0.1", "1.0.0"), false);
  // ขั้นต่ำว่าง หรือค่าผิดรูป = ไม่บังคับ (กันล็อกผู้ใช้ทั้งหมด)
  assert.equal(needsUpdate("0.1", ""), false);
  assert.equal(needsUpdate("0.1", "abc"), false);
  assert.equal(needsUpdate("dev", "1.0"), false);
});

test("ลิงก์สโตร์ต้องเป็น https บนโดเมนสโตร์ของแพลตฟอร์มนั้น", () => {
  assert.equal(validStoreUrl("ios", "https://apps.apple.com/th/app/id123456"), true);
  assert.equal(validStoreUrl("android", "https://play.google.com/store/apps/details?id=com.kintaewnee.customer"), true);
  assert.equal(validStoreUrl("ios", "https://play.google.com/store/apps/details?id=x"), false);
  assert.equal(validStoreUrl("ios", "http://apps.apple.com/app/id1"), false);
  assert.equal(validStoreUrl("ios", "https://apps.apple.com.evil.example/app"), false);
  assert.equal(validStoreUrl("ios", "javascript:alert(1)"), false);
});

test("ค่าเริ่มต้นว่าง และค่าที่ผิดรูปในตารางถือว่าว่าง", () => {
  assert.deepEqual(parseAppVersions({}), { ios: NO_RULE, android: NO_RULE });
  const v = parseAppVersions({ app_min_ios: "1.2.0", app_store_ios: "https://evil.example/", app_min_android: "x" });
  assert.equal(v.ios.min_version, "1.2.0");
  assert.equal(v.ios.store_url, "");
  assert.equal(v.android.min_version, "");
});

test("ตรวจค่าที่แอดมินส่งมา", () => {
  assert.deepEqual(cleanAppVersions({ ios: { min_version: " 1.0 ", store_url: "" }, android: {} }), {
    ios: { ...NO_RULE, min_version: "1.0" },
    android: NO_RULE,
  });
  assert.ok("error" in cleanAppVersions({ ios: { min_version: "1.0-beta" } }));
  assert.ok("error" in cleanAppVersions({ ios: { min_version: "2.0", latest_version: "1.9" } }), "ล่าสุดต่ำกว่าขั้นต่ำไม่ได้");
  assert.ok("error" in cleanAppVersions({ android: { store_url: "https://apps.apple.com/app/id1" } }));
  assert.deepEqual(cleanAppVersions(null), { ios: NO_RULE, android: NO_RULE });
});

test("แอปลูกค้ากับแอปร้านค้าตั้งขั้นต่ำแยกกัน", () => {
  assert.deepEqual(appVersionKeys("ios"), { min: "app_min_ios", store: "app_store_ios", latest: "app_latest_ios", notes: "app_notes_ios" });
  assert.deepEqual(appVersionKeys("android", "shop"), {
    min: "app_shop_min_android",
    store: "app_shop_store_android",
    latest: "app_shop_latest_android",
    notes: "app_shop_notes_android",
  });
  const m = { app_min_ios: "1.0.0", app_shop_min_ios: "2.0.0" };
  assert.equal(parseAppVersions(m).ios.min_version, "1.0.0");
  assert.equal(parseAppVersions(m, "shop").ios.min_version, "2.0.0");
});

test("ขยับเลขเวอร์ชันแบบ MAJOR.MINOR.PATCH", () => {
  assert.equal(bumpVersion("1.4.2", "patch"), "1.4.3");
  assert.equal(bumpVersion("1.4.2", "minor"), "1.5.0");
  assert.equal(bumpVersion("1.4.2", "major"), "2.0.0");
  assert.throws(() => bumpVersion("1.4", "patch"));
});

test("tag ปล่อยแอปและชื่อไฟล์", () => {
  assert.equal(releaseTag("shop", "1.0.0"), "shop-v1.0.0");
  assert.deepEqual(parseReleaseTag("customer-v1.2.3"), { app: "customer", version: "1.2.3" });
  assert.equal(parseReleaseTag("admin-v1.0.0"), null);
  assert.equal(parseReleaseTag("customer-v1.2"), null);
  assert.equal(releaseFileName("ios", "customer", "1.2.3", 431, "ipa"), "ios-customer-1.2.3-b431.ipa");
});

test("เลขเวอร์ชันบนเว็บ = เลขแอป + commit 7 ตัว", () => {
  assert.equal(webVersionLabel("1.2.3", "a1b2c3d4e5"), "1.2.3 (a1b2c3d)");
  assert.equal(webVersionLabel("1.2.3", ""), "1.2.3");
});
