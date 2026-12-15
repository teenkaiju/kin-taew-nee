import { test } from "node:test";
import assert from "node:assert/strict";
import { CUSTOMER_ORIGINS, SITE_ORIGINS } from "../../shared/sites.ts";
import { TABLE_PRINT_MAX, customerOriginFrom, normalizeTableLabel, parseTableList, parseTableQr, tableFromSearch, tableQrUrl } from "../../shared/table.ts";

test("ชื่อโต๊ะ: ตัดช่องว่าง ยุบช่องว่างซ้อน จำกัด 20 ตัว", () => {
  assert.equal(normalizeTableLabel("  A1  "), "A1");
  assert.equal(normalizeTableLabel("โต๊ะ   4"), "โต๊ะ 4");
  assert.equal(normalizeTableLabel("a\u0000b\nc"), "a b c");
  assert.equal(normalizeTableLabel("x".repeat(50)), "x".repeat(20));
  assert.equal(normalizeTableLabel("   "), null);
  assert.equal(normalizeTableLabel(""), null);
  assert.equal(normalizeTableLabel(undefined), null);
  assert.equal(normalizeTableLabel(42), null);
});

test("รายชื่อโต๊ะ: ตัวเลขตัวเดียว = 1 ถึง N", () => {
  assert.deepEqual(parseTableList("5"), ["1", "2", "3", "4", "5"]);
  assert.deepEqual(parseTableList("0"), []);
  assert.equal(parseTableList("99999").length, TABLE_PRINT_MAX);
});

test("รายชื่อโต๊ะ: รายการ ช่วง และไม่ซ้ำ", () => {
  assert.deepEqual(parseTableList("A1, A2 ,VIP"), ["A1", "A2", "VIP"]);
  assert.deepEqual(parseTableList("A1-A3\nB1-2"), ["A1", "A2", "A3", "B1", "B2"]);
  assert.deepEqual(parseTableList("1-3, 2, 3, 7"), ["1", "2", "3", "7"]);
  assert.deepEqual(parseTableList("5-1"), ["5-1"]);
  assert.deepEqual(parseTableList(" , ,"), []);
  assert.equal(parseTableList("1-1000").length, TABLE_PRINT_MAX);
});

test("อ่าน ?table= จากลิงก์", () => {
  assert.equal(tableFromSearch("?table=A1"), "A1");
  assert.equal(tableFromSearch("?table=%E0%B9%82%E0%B8%95%E0%B9%8A%E0%B8%B0%204"), "โต๊ะ 4");
  assert.equal(tableFromSearch("?table=%20%20"), null);
  assert.equal(tableFromSearch("?x=1"), null);
  assert.equal(tableFromSearch(""), null);
});

test("ลิงก์ QR โต๊ะไปหน้าร้านบนเว็บลูกค้า", () => {
  assert.equal(customerOriginFrom(SITE_ORIGINS.shop), SITE_ORIGINS.customer);
  assert.equal(customerOriginFrom("http://localhost:5173"), "http://localhost:5173");
  const url = tableQrUrl(SITE_ORIGINS.customer, "shop-1", "โต๊ะ 4");
  assert.equal(url, `${SITE_ORIGINS.customer}/s/shop-1?table=%E0%B9%82%E0%B8%95%E0%B9%8A%E0%B8%B0%204`);
  assert.equal(tableFromSearch(new URL(url).search), "โต๊ะ 4");
});

test("สแกนคิวอาร์โต๊ะในแอป: รับเฉพาะลิงก์หน้าร้านของเว็บลูกค้าที่มีโต๊ะ", () => {
  const o = [SITE_ORIGINS.customer];
  assert.deepEqual(parseTableQr(tableQrUrl(SITE_ORIGINS.customer, "shop-1", "โต๊ะ 4"), o), { shopId: "shop-1", label: "โต๊ะ 4" });
  assert.deepEqual(parseTableQr(`  ${SITE_ORIGINS.customer}/s/abc/?table=A1  `, o), { shopId: "abc", label: "A1" });
  assert.equal(parseTableQr(`${SITE_ORIGINS.customer}/s/abc`, o), null);
  assert.equal(parseTableQr(`${SITE_ORIGINS.customer}/s/abc?table=%20`, o), null);
  assert.equal(parseTableQr(`${SITE_ORIGINS.customer}/orders/abc?table=1`, o), null);
  assert.equal(parseTableQr(`${SITE_ORIGINS.customer}/s/a/b?table=1`, o), null);
  assert.equal(parseTableQr(`https://evil.example/s/abc?table=1`, o), null);
  assert.equal(parseTableQr(SITE_ORIGINS.customer.replace("https:", "http:") + "/s/abc?table=1", o), null);
  assert.equal(parseTableQr("00020101021129370016A000000677010111", o), null);
  assert.ok(CUSTOMER_ORIGINS.includes(SITE_ORIGINS.customer));
});
