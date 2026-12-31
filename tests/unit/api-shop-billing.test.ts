/** ร้านค้า: ยกเลิกรายการเติม Token และโฆษณา ผ่าน API จริง · เจ้าของร้านเท่านั้น ร้านอื่นไม่กระทบ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, imageForm, type App } from "./helpers/app.ts";

const topup = (a: App, row: Record<string, unknown> = {}) =>
  a.insert("token_topups", { id: "t1", shop_id: "s1", amount: 300, pay: 300, qr_payload: "x", created_at: a.t, ...row });
const bannerOf = (a: App, shop = "s1") => a.one("SELECT * FROM ad_banners WHERE shop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1", shop);

test("สร้างรายการเติม Token: ต้องมีบัญชีรับเงินก่อน · จำนวนอยู่ในช่วง · ยังไม่ได้ Token จนกว่าจะตรวจ", async () => {
  const a = await makeApp();
  await a.expect(409, "owner", "POST", "/shop/tokens/topups", { amount: 100 });
  a.setting("topup_promptpay_id", "0899999999");
  await a.refuse(401, ["guest"], "POST", "/shop/tokens/topups", { amount: 100 });
  await a.refuse(403, ["customer", "front", "rider", "front2"], "POST", "/shop/tokens/topups", { amount: 100 });
  for (const amount of [0, 49, 20001, "x", null]) await a.expect(400, "owner", "POST", "/shop/tokens/topups", { amount });
  const r = await a.expect(200, "owner", "POST", "/shop/tokens/topups", { amount: 100 });
  assert.deepEqual([r.amount, r.pay, r.bonus], [100, 100, 0]);
  assert.equal(a.one("SELECT status FROM token_topups WHERE id = ?", r.id).status, "awaiting_slip");
  assert.equal(a.balance(), 500);
  a.run("UPDATE shops SET status = 'pending' WHERE id = 's2'");
  await a.expect(403, "owner2", "POST", "/shop/tokens/topups", { amount: 100 });
});

test("ยกเลิกรายการเติม: เฉพาะที่ยังไม่แนบสลิป · แนบแล้วหรือผ่านแล้วสถานะไม่เปลี่ยน", async () => {
  const a = await makeApp();
  topup(a);
  const status = () => a.one("SELECT status FROM token_topups WHERE id = 't1'").status;
  const path = "/shop/tokens/topups/t1/cancel";
  await a.refuse(401, ["guest"], "POST", path);
  await a.refuse(403, ["front", "rider", "front2"], "POST", path);
  await a.refuse(404, ["customer", "owner2"], "POST", path);
  await a.expect(404, "owner", "POST", "/shop/tokens/topups/none/cancel");
  assert.equal(status(), "awaiting_slip");
  await a.expect(200, "owner", "POST", path);
  assert.equal(status(), "cancelled");
  for (const s of ["pending", "approved", "rejected"]) {
    a.run("UPDATE token_topups SET status = ? WHERE id = 't1'", s);
    await a.call("owner", "POST", path);
    assert.equal(status(), s);
  }
  assert.equal(a.balance(), 500);
});

test("โฆษณาค้นหา: งบต้องพออย่างน้อย 2 ออเดอร์ · ตั้งซ้ำได้แถวเดียว · ปิดได้", async () => {
  const a = await makeApp();
  const ad = (s = "s1") => a.one("SELECT active, daily_budget FROM ad_search WHERE shop_id = ?", s);
  await a.refuse(401, ["guest"], "PUT", "/shop/ads/search", { active: true, daily_budget: 50 });
  await a.refuse(403, ["customer", "front", "rider"], "PUT", "/shop/ads/search", { active: true, daily_budget: 50 });
  for (const daily_budget of [0, 3, 10001, "x"]) await a.expect(400, "owner", "PUT", "/shop/ads/search", { active: true, daily_budget });
  assert.equal(ad(), undefined);
  await a.expect(200, "owner", "PUT", "/shop/ads/search", { active: true, daily_budget: 50 });
  await a.expect(200, "owner", "PUT", "/shop/ads/search", { active: true, daily_budget: 60 });
  assert.deepEqual({ ...ad() }, { active: 1, daily_budget: 60 });
  assert.equal(ad("s2"), undefined, "ร้านอื่นไม่เปลี่ยน");
  await a.expect(200, "owner", "PUT", "/shop/ads/search", { active: false, daily_budget: 60 });
  assert.equal(ad().active, 0);
  assert.equal(a.balance(), 500, "ตั้งโฆษณายังไม่หัก Token");
});

test("ลงแบนเนอร์: รอตรวจก่อน ยังไม่หัก Token · ร้านละ 1 แบนเนอร์ · Token ไม่พอหรือค้างบิลลงไม่ได้", async () => {
  const a = await makeApp();
  await a.refuse(401, ["guest"], "POST", "/shop/ads/banner", imageForm());
  await a.refuse(403, ["customer", "front", "rider"], "POST", "/shop/ads/banner", imageForm());
  await a.expect(400, "owner", "POST", "/shop/ads/banner?daily_budget=39", imageForm());
  await a.expect(400, "owner", "POST", "/shop/ads/banner?daily_budget=10001", imageForm());
  await a.expect(400, "owner", "POST", "/shop/ads/banner", new FormData());
  await a.expect(400, "owner", "POST", "/shop/ads/banner", imageForm(new File(["<svg/>"], "a.png", { type: "image/png" })));
  a.run("UPDATE shops SET token_balance = 39 WHERE id = 's1'");
  await a.expect(409, "owner", "POST", "/shop/ads/banner", imageForm());
  a.run("UPDATE shops SET token_balance = 500, fee_overdue = 1 WHERE id = 's1'");
  await a.expect(409, "owner", "POST", "/shop/ads/banner", imageForm());
  a.run("UPDATE shops SET fee_overdue = 0 WHERE id = 's1'");
  assert.equal(bannerOf(a), undefined);
  assert.equal((await a.expect(200, "owner", "POST", "/shop/ads/banner?daily_budget=100", imageForm())).review, "pending");
  assert.deepEqual([bannerOf(a).review, bannerOf(a).billing, bannerOf(a).daily_budget, a.balance()], ["pending", "per_view", 100, 500]);
  assert.ok(a.files.has(bannerOf(a).image_key));
  await a.expect(409, "owner", "POST", "/shop/ads/banner", imageForm());
  await a.expect(200, "owner2", "POST", "/shop/ads/banner", imageForm());
});

test("เปลี่ยนงบและหยุดแบนเนอร์: มีผลกับแบนเนอร์ร้านตัวเองเท่านั้น · หยุดแล้วหยุดซ้ำหรือแก้งบไม่ได้", async () => {
  const a = await makeApp();
  await a.expect(404, "owner", "PUT", "/shop/ads/banner/budget", { daily_budget: 100 });
  await a.expect(404, "owner", "POST", "/shop/ads/banner/stop");
  await a.expect(200, "owner", "POST", "/shop/ads/banner", imageForm());
  await a.expect(200, "owner2", "POST", "/shop/ads/banner", imageForm());
  for (const p of [["PUT", "/shop/ads/banner/budget"] as const, ["POST", "/shop/ads/banner/stop"] as const]) {
    await a.refuse(401, ["guest"], p[0], p[1], { daily_budget: 100 });
    await a.refuse(403, ["customer", "front", "rider"], p[0], p[1], { daily_budget: 100 });
  }
  for (const daily_budget of [39, 10001, undefined]) await a.expect(400, "owner", "PUT", "/shop/ads/banner/budget", { daily_budget });
  await a.expect(200, "owner", "PUT", "/shop/ads/banner/budget", { daily_budget: 200 });
  assert.deepEqual([bannerOf(a).daily_budget, bannerOf(a, "s2").daily_budget], [200, 40]);
  // รอตรวจ = ยกเลิก · แสดงอยู่ = จบตอนนี้
  await a.expect(200, "owner", "POST", "/shop/ads/banner/stop");
  assert.equal(bannerOf(a).status, "cancelled");
  a.run("UPDATE ad_banners SET review = 'approved' WHERE shop_id = 's2'");
  await a.expect(200, "owner2", "POST", "/shop/ads/banner/stop");
  assert.ok(bannerOf(a, "s2").ends_at <= Math.floor(Date.now() / 1000));
  for (const w of ["owner", "owner2"] as const) {
    await a.expect(404, w, "POST", "/shop/ads/banner/stop");
    await a.expect(404, w, "PUT", "/shop/ads/banner/budget", { daily_budget: 100 });
  }
  assert.deepEqual([a.balance("s1"), a.balance("s2")], [500, 500]);
});
