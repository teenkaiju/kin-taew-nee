import { test } from "node:test";
import assert from "node:assert/strict";
import { SITE_ORIGINS, crossSiteUrl, oldPathRedirect, siteOfOrigin, siteOfPath, zoomLocked } from "../../shared/sites.ts";
import { SITE_ICON_PATHS, edgeRoute } from "../../worker/edge.ts";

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

test("แยกเว็บ: เว็บร้าน/แอดมินใช้ไอคอนและ manifest ของตัวเอง และทุกที่อยู่อยู่ใน run_worker_first", async () => {
  assert.deepEqual(edgeRoute(new URL(`${S}/manifest.webmanifest`), "shop"), { asset: true, path: "/icons/shop/manifest.webmanifest" });
  assert.deepEqual(edgeRoute(new URL(`${A}/icons/icon-192.png`), "admin"), { asset: true, path: "/icons/admin/icon-192.png" });
  assert.deepEqual(edgeRoute(new URL(`${S}/icons/other.png`), "shop"), { asset: true });
  const { readFileSync, existsSync } = await import("node:fs");
  for (const site of ["shop", "admin"] as const) {
    const cfg = readFileSync(`wrangler.${site}.jsonc`, "utf8");
    for (const [p, f] of Object.entries(SITE_ICON_PATHS)) {
      assert.ok(cfg.includes(`"${p}"`), `${site}: ${p} ต้องอยู่ใน run_worker_first`);
      assert.ok(existsSync(`public/icons/${site}/${f}`), `${site}: ไม่มีไฟล์ ${f}`);
    }
  }
});

// ---------- เผื่อย้ายไปโดเมนของตัวเอง (shared/site-config.ts) ----------
import { makeSites } from "../../shared/sites.ts";
import { SITE_CONFIG } from "../../shared/site-config.ts";

test("ค่าตั้งตอนนี้: ยังไม่มีโดเมนของตัวเอง ทุกอย่างเหมือนเดิม (คุกกี้ ktn_sid ของแต่ละเว็บ)", () => {
  assert.equal(SITE_CONFIG.customDomain, "");
  const s = makeSites(SITE_CONFIG);
  assert.deepEqual(s.primary, SITE_CONFIG.workersDev);
  assert.equal(s.apiOrigin, C);
  for (const o of [C, S, A, "http://localhost:8787"]) assert.deepEqual(s.cookieScope(o), { name: "ktn_sid" });
  assert.equal(s.hostMove(new URL(`${S}/shop`)), null);
});

const D = "https://kintaewnee.com";
const DS = "https://shop.kintaewnee.com";
const DA = "https://admin.kintaewnee.com";
const API = "https://api.kintaewnee.com";

test("โดเมนของตัวเอง: 2 ชุดใช้ได้พร้อมกัน ลิงก์อยู่ในชุดเดิม · api./www. ไปเว็บลูกค้า", () => {
  const s = makeSites({ ...SITE_CONFIG, customDomain: "kintaewnee.com" });
  assert.equal(s.apiOrigin, API);
  assert.deepEqual(s.primary, { customer: D, shop: DS, admin: DA });
  assert.equal(s.siteOfOrigin(DS), "shop");
  assert.equal(s.siteOfOrigin(S), "shop");
  assert.equal(s.crossSiteUrl(D, "/shop/orders"), `${DS}/shop/orders`);
  assert.equal(s.crossSiteUrl(C, "/shop/orders"), `${S}/shop/orders`);
  assert.equal(s.crossSiteUrl(DS, "/shop"), null);
  assert.equal(s.oldPathRedirect(new URL(`${D}/admin`)), `${DA}/admin`);
  assert.equal(s.oldPathRedirect(new URL(`${C}/admin`)), `${A}/admin`);
  assert.equal(s.oldPathRedirect(new URL(`${API}/s/1`)), `${D}/s/1`);
  assert.equal(s.oldPathRedirect(new URL("https://www.kintaewnee.com/x?y=1")), `${D}/x?y=1`);
  assert.equal(s.hostMove(new URL(`${API}/api/me`)), null);
  assert.equal(s.hostMove(new URL(`${C}/s/1`)), null);
});

test("โดเมนของตัวเอง: ลูกค้า ร้าน api. ใช้คุกกี้ร่วม · แอดมินคุกกี้แยก · workers.dev แบบเดิม", () => {
  const s = makeSites({ ...SITE_CONFIG, customDomain: "kintaewnee.com" });
  assert.deepEqual(s.cookieScope(D), { name: "ktn_sid", domain: "kintaewnee.com" });
  assert.deepEqual(s.cookieScope(DS), { name: "ktn_sid", domain: "kintaewnee.com" });
  assert.deepEqual(s.cookieScope(API), { name: "ktn_sid", domain: "kintaewnee.com" });
  assert.deepEqual(s.cookieScope(DA), { name: "ktn_asid" });
  assert.deepEqual(s.cookieScope(S), { name: "ktn_sid" });
  const noShare = makeSites({ ...SITE_CONFIG, customDomain: "kintaewnee.com", shareLogin: false });
  assert.deepEqual(noShare.cookieScope(DS), { name: "ktn_sid" });
});

test("โดเมนของตัวเอง + redirectWorkersDev: หน้าเว็บ workers.dev ย้ายไปโดเมนใหม่ · API ไม่ย้าย", () => {
  const s = makeSites({ ...SITE_CONFIG, customDomain: "kintaewnee.com", redirectWorkersDev: true });
  assert.equal(s.hostMove(new URL(`${S}/shop/orders?x=1`)), `${DS}/shop/orders?x=1`);
  assert.equal(s.oldPathRedirect(new URL(`${C}/s/1`)), `${D}/s/1`);
  assert.equal(s.hostMove(new URL(`${C}/api/me`)), null);
  assert.equal(s.crossSiteUrl(C, "/admin"), `${DA}/admin`);
  assert.equal(s.originFor(S, "customer"), D);
});

test("ล็อกซูม: เว็บลูกค้าล็อก · ร้านค้า/แอดมินซูมได้ · เครื่องตัวเองดูจากหน้า", () => {
  assert.equal(zoomLocked(C, "/"), true);
  assert.equal(zoomLocked(C, "/login"), true);
  assert.equal(zoomLocked(S, "/shop"), false);
  assert.equal(zoomLocked(S, "/login"), false);
  assert.equal(zoomLocked(A, "/admin"), false);
  assert.equal(zoomLocked("http://localhost:5173", "/s/abc"), true);
  assert.equal(zoomLocked("http://localhost:5173", "/shop/orders"), false);
  assert.equal(zoomLocked("http://localhost:5173", "/admin"), false);
});
