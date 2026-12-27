import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { siteFetch } from "../../worker/site/index.ts";
import { shopsOfDay } from "../../worker/site/pages.ts";
import { seoFetch } from "../../worker/site/seo.ts";
import { siteNameLd } from "../../shared/site-name.ts";
import type { Env } from "../../worker/types.ts";

const req = (path: string) => new Request("https://example.invalid" + path);

test("web, sitemap and menu pages agree on public shops and escape names", async () => {
  const { raw, d1 } = makeD1();
  const env = { DB: d1 } as unknown as Env;
  const html = async () => (await siteFetch(req("/web"), env)).text();
  const xml = async () => (await seoFetch(req("/sitemap.xml"), env))!.text();
  assert.doesNotMatch(await html(), /ItemList/);
  for (const id of ["ok", "hidden", "suspended", "demo", "due", "empty", "pending", "demo-shop-1", "sample"]) {
    raw.prepare("INSERT INTO users(id,email,name,created_at) VALUES(?,?,?,1)").run(id, id + "@example.invalid", id);
    const insertShop = raw.prepare(`INSERT INTO shops(id,owner_id,name,promptpay_id,promptpay_name,status,created_at)
      VALUES(?,?,?,'0800000000','test','approved',1)`);
    insertShop.run(id, id, id + "</script><i>");
    if (id !== "empty") {
      raw.prepare("INSERT INTO menu_items(id,shop_id,name,price) VALUES(?,?,?,5050)").run(id, id, "rice & <egg>");
    }
  }
  raw.exec(`UPDATE shops SET admin_hold=id WHERE id IN ('hidden','suspended');
    UPDATE shops SET demo_only=1 WHERE id='demo';
    UPDATE shops SET name='ร้านลองระบบ [ตัวอย่าง]' WHERE id='sample';
    UPDATE shops SET status='pending' WHERE id='pending';
    UPDATE shops SET fee_overdue=1 WHERE id='due';`);
  const page = await html();
  const map = await xml();
  assert.match(page, /href="\/web\/restaurants\/ok"/);
  // มีร้านเดียวก็ต้องมีทางไปหน้ารวม
  assert.match(page, /<a class="btn orange" href="\/web\/restaurants">/);
  assert.match(page, /พระจอมเกล้าพระนครเหนือ/);
  assert.match(map, /\/web\/restaurants\/ok<\/loc>/);
  assert.doesNotMatch(page, /<\/script><i>/);
  const data = JSON.parse(page.match(/application\/ld\+json">(.+?)<\/script>/)![1]);
  assert.equal(data.mainEntity.itemListElement.length, 1);
  assert.ok(siteNameLd().includes(data.isPartOf["@id"]));
  const detail = (id: string) => siteFetch(req("/web/restaurants/" + id), env);
  for (const id of ["hidden", "suspended", "demo", "due", "pending", "empty", "unknown", "demo-shop-1", "sample"]) {
    assert.ok(!page.includes("/restaurants/" + id) && !map.includes("/restaurants/" + id));
    assert.equal((await detail(id)).status, 404);
  }
  const menu = await (await detail("ok")).text();
  assert.match(menu, /rice &amp; &lt;egg&gt;<\/strong><\/span><span class="p">50.5 บาท/);
  assert.doesNotMatch(menu, /<\/script><i>/);
  const ld = JSON.parse(menu.match(/application\/ld\+json">(.+?)<\/script>/)![1]);
  assert.deepEqual([ld["@type"], ld.hasMenu.hasMenuItem[0].offers.price], ["Restaurant", "50.50"]);
  // เลขพร้อมเพย์ของร้านห้ามหลุดมาหน้าสาธารณะ
  assert.doesNotMatch(menu + page, /0800000000/);
  const list = await (await siteFetch(req("/web/restaurants"), env)).text();
  assert.match(list, /href="\/web\/restaurants\/ok"/);
  assert.doesNotMatch(list, /noindex|ตัวอย่าง\]/);
  assert.match(map, /\/web\/restaurants<\/loc>/);
  assert.match(menu, /href="\/s\/ok"/);
  assert.match(menu, /rel="canonical" href="[^"]+\/web\/restaurants\/ok"/);
  raw.exec("UPDATE menu_items SET deleted_at=2");
  assert.equal((await detail("ok")).status, 404);
  assert.doesNotMatch(await xml(), /restaurants\/ok/);
  assert.match(await (await siteFetch(req("/web/restaurants"), env)).text(), /noindex/);
  assert.doesNotMatch(await xml(), /web\/restaurants/);
});

test("หน้าแรกโชว์ 3 ร้าน สลับทุกวัน ทุกร้านได้ขึ้นเท่ากัน", () => {
  const day = 86400;
  const midnight = 20_000 * day - 7 * 3600; // เที่ยงคืนเวลาไทย
  assert.deepEqual(shopsOfDay(["a", "b", "c"], midnight), ["a", "b", "c"]);
  for (const n of [4, 5, 6, 7]) {
    const all = Array.from({ length: n }, (_, i) => i);
    const seen = new Map<number, number>();
    for (let d = 0; d < n; d++) {
      const pick = shopsOfDay(all, midnight + d * day);
      assert.equal(new Set(pick).size, 3);
      assert.deepEqual(pick, shopsOfDay(all, midnight + d * day + day - 1), "ทั้งวันเป็นชุดเดิม");
      for (const x of pick) seen.set(x, (seen.get(x) ?? 0) + 1);
    }
    assert.deepEqual(new Set(seen.values()), new Set([3]));
    assert.equal(seen.size, n);
  }
});
