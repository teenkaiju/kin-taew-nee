import { test } from "node:test";
import assert from "node:assert/strict";
import { SITE_ORIGINS, crossSiteUrl, oldPathRedirect, siteOfOrigin, siteOfPath } from "../../shared/sites.ts";
import { edgeRoute } from "../../worker/edge.ts";

const C = SITE_ORIGINS.customer;
const S = SITE_ORIGINS.shop;
const A = SITE_ORIGINS.admin;

test("แยกเว็บ: หน้าไหนเป็นของเว็บไหน", () => {
  assert.equal(siteOfPath("/"), "customer");
  assert.equal(siteOfPath("/s/abc"), "customer");
  assert.equal(siteOfPath("/shopping"), "customer");
  assert.equal(siteOfPath("/shop"), "shop");
  assert.equal(siteOfPath("/shop/join"), "shop");
  assert.equal(siteOfPath("/admin/support"), "admin");
  assert.equal(siteOfPath("/login/continue"), "any");
  assert.equal(siteOfPath("/terms"), "any");
  assert.equal(siteOfPath("/icons/icon-192.png"), "any");
  assert.equal(siteOfOrigin("http://localhost:5173"), null);
});

test("แยกเว็บ: ลิงก์ข้ามเว็บไปที่อยู่เต็ม · ในเว็บเดียวกันหรือเครื่องตัวเองไม่เปลี่ยน", () => {
  assert.equal(crossSiteUrl(C, "/shop/orders?x=1"), `${S}/shop/orders?x=1`);
  assert.equal(crossSiteUrl(C, "/admin"), `${A}/admin`);
  assert.equal(crossSiteUrl(S, "/o/123?chat=1"), `${C}/o/123?chat=1`);
  assert.equal(crossSiteUrl(S, "/shop#demo=shop:shop2"), null);
  assert.equal(crossSiteUrl(S, "/login?next=/shop"), null);
  assert.equal(crossSiteUrl(C, "/"), null);
  assert.equal(crossSiteUrl("http://localhost:8787", "/shop"), null);
  assert.equal(crossSiteUrl(C, "//evil.example/shop"), null);
});

test("แยกเว็บ: เว็บลูกค้าส่ง /shop /admin เก่าไปที่อยู่ใหม่ · ที่อื่นไม่ส่ง", () => {
  assert.equal(oldPathRedirect(new URL(`${C}/shop/menu?a=1`)), `${S}/shop/menu?a=1`);
  assert.equal(oldPathRedirect(new URL(`${C}/admin`)), `${A}/admin`);
  assert.equal(oldPathRedirect(new URL(`${C}/s/1`)), null);
  assert.equal(oldPathRedirect(new URL(`${S}/shop`)), null);
  assert.equal(oldPathRedirect(new URL("http://localhost:8787/shop")), null);
});

test("แยกเว็บ: worker ร้าน/แอดมิน ส่ง API ต่อ · หน้าแรกไปหน้าร้าน · หน้าของเว็บอื่นส่งไปเว็บนั้น", () => {
  assert.deepEqual(edgeRoute(new URL(`${S}/api/me`), "shop"), { api: true });
  assert.deepEqual(edgeRoute(new URL(`${S}/`), "shop"), { redirect: "/shop" });
  assert.deepEqual(edgeRoute(new URL(`${A}/`), "admin"), { redirect: "/admin" });
  assert.deepEqual(edgeRoute(new URL(`${S}/shop/orders`), "shop"), { asset: true });
  assert.deepEqual(edgeRoute(new URL(`${S}/login`), "shop"), { asset: true });
  assert.deepEqual(edgeRoute(new URL(`${S}/admin/x?y=1`), "shop"), { redirect: `${A}/admin/x?y=1` });
  assert.deepEqual(edgeRoute(new URL(`${A}/s/abc`), "admin"), { redirect: `${C}/s/abc` });
});
