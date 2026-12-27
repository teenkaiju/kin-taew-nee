import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fromWindow, toWindow, windowBase, windowShop } from "../../shared/help-window.ts";
import { siteOfPath } from "../../shared/sites.ts";
import { SECTIONS } from "../../src/features/admin/lib/sections.ts";

test("หน้าต่างช่วยตั้งค่า: ที่อยู่ไปกลับตรงกัน", () => {
  assert.equal(windowShop("/admin/window/s1/menu"), "s1");
  assert.equal(windowShop("/admin/window/s1"), "s1");
  assert.equal(windowShop("/shop/menu"), null);
  assert.equal(windowShop("/admin/help/s1"), null);
  assert.equal(fromWindow("/admin/window/s1/settings"), "/shop/settings");
  assert.equal(fromWindow("/admin/window/s1/"), "/shop");
  assert.equal(fromWindow("/admin/users"), "/admin/users");
  assert.equal(toWindow("s1", "/shop/settings?s=hours"), "/admin/window/s1/settings?s=hours");
  assert.equal(toWindow("s1", "/shop"), "/admin/window/s1");
  assert.equal(toWindow("s1", "/shopping"), null);
  assert.equal(toWindow("s1", "/admin"), null);
  assert.equal(siteOfPath(windowBase("s1")), "admin");
});

test("หน้าต่างช่วยตั้งค่า: เว็บอื่นครอบไม่ได้ และหน้าอื่นยังห้ามครอบทั้งหมด", () => {
  const blocks = readFileSync("public/_headers", "utf8").split(/\n(?=\S)/);
  const of = (path: string) => blocks.find((b) => b.startsWith(`${path}\n`)) ?? "";
  assert.match(of("/*"), /X-Frame-Options: DENY/);
  assert.match(of("/*"), /frame-ancestors 'none'/);
  assert.match(of("/admin/window/*"), /! X-Frame-Options/);
  assert.match(of("/admin/window/*"), /X-Frame-Options: SAMEORIGIN/);
  assert.match(of("/admin/window/*"), /frame-ancestors 'self'/);
  // นอกจากเรื่องครอบหน้า ต้องเข้มเท่าหน้าอื่น
  const csp = (b: string) => /Content-Security-Policy: (.*)/.exec(b)?.[1].replace(/frame-ancestors '\w+'/, "");
  assert.equal(csp(of("/admin/window/*").replace("! Content-Security-Policy", "")), csp(of("/*")));
});

test("เมนูแอดมิน: ไม่มีหน้าซ้ำ และหน้าเดิมทุกหน้ายังอยู่ในแท็บ", () => {
  const all = SECTIONS.flatMap((s) => s.tabs.map(([h]) => h));
  assert.equal(new Set(all).size, all.length);
  for (const p of "shops banners topups disputes problems support orders all-shops users posts broadcast billing codes invite payback system places audit admins settings alerts".split(
    " "
  ))
    assert.ok(all.includes(`/admin/${p}`), p);
});
