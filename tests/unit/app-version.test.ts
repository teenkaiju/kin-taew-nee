import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanAppVersions, compareVersions, needsUpdate, parseAppVersions, validStoreUrl } from "../../shared/app-version.ts";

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
  assert.deepEqual(parseAppVersions({}), { ios: { min_version: "", store_url: "" }, android: { min_version: "", store_url: "" } });
  const v = parseAppVersions({ app_min_ios: "1.2.0", app_store_ios: "https://evil.example/", app_min_android: "x" });
  assert.equal(v.ios.min_version, "1.2.0");
  assert.equal(v.ios.store_url, "");
  assert.equal(v.android.min_version, "");
});

test("ตรวจค่าที่แอดมินส่งมา", () => {
  assert.deepEqual(cleanAppVersions({ ios: { min_version: " 1.0 ", store_url: "" }, android: {} }), {
    ios: { min_version: "1.0", store_url: "" },
    android: { min_version: "", store_url: "" },
  });
  assert.ok("error" in cleanAppVersions({ ios: { min_version: "1.0-beta" } }));
  assert.ok("error" in cleanAppVersions({ android: { store_url: "https://apps.apple.com/app/id1" } }));
  assert.deepEqual(cleanAppVersions(null), { ios: { min_version: "", store_url: "" }, android: { min_version: "", store_url: "" } });
});
