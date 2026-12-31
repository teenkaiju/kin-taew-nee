/** บัญชีลูกค้า ของโปรด ที่อยู่ โค้ด รีวิว ตะกร้า และการแจ้งเตือน ผ่าน API จริง · ของใครของคนนั้น กดซ้ำได้ผลครั้งเดียว */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, type App } from "./helpers/app.ts";
import { CUSTOMER_TERMS_VERSION, SHOP_TERMS_VERSION } from "../../shared/terms.ts";

const count = (a: App, table: string, where = "1", ...args: unknown[]) => a.one(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...args).n as number;
const code = (a: App, row: Record<string, unknown>) =>
  a.insert("discount_codes", { shop_id: "s1", kind: "baht", value: 1000, starts_at: a.t - 60, created_at: a.t, updated_at: a.t, ...row });

test("ยอมรับข้อกำหนด: ติ๊กไม่ครบไม่บันทึก · ลูกค้ากับร้านแยกกัน · ข่าวโปรเปลี่ยนเฉพาะตอนส่งมา", async () => {
  const a = await makeApp();
  const u = () => ({ ...a.one("SELECT terms_version AS c, shop_terms_version AS s, promo_opt_in AS promo FROM users WHERE id = ?", a.id.other) });
  const before = u();
  for (const b of [{}, { accept: true }, { privacy: true, promo: true }, { kind: "shop", accept: true }, { kind: "shop", customer_data: true }])
    await a.expect(400, "other", "POST", "/account/terms", b);
  assert.deepEqual(u(), before);
  await a.expect(200, "other", "POST", "/account/terms", { accept: true, privacy: true, promo: true });
  assert.deepEqual(u(), { ...before, c: CUSTOMER_TERMS_VERSION, promo: 1 });
  await a.expect(200, "other", "POST", "/account/terms", { kind: "shop", accept: true, customer_data: true });
  await a.expect(200, "other", "POST", "/account/terms", { accept: true, privacy: true });
  assert.deepEqual(u(), { c: CUSTOMER_TERMS_VERSION, s: SHOP_TERMS_VERSION, promo: 1 });
});

test("บัญชีรับเงินคืนที่บันทึกไว้: ลบได้เฉพาะของตัวเอง ลบซ้ำไม่ฟ้องข้อผิดพลาด", async () => {
  const a = await makeApp();
  for (const w of ["customer", "other"] as const)
    a.insert("saved_refund_accounts", { user_id: a.id[w], channel: "promptpay", account_no: "0800000000", account_name: "ทดสอบ", updated_at: a.t });
  const seen = await a.expect(200, "customer", "GET", "/account/refund-account");
  assert.ok(!JSON.stringify(seen).includes("0800000000"));
  for (let i = 0; i < 2; i++) await a.expect(200, "customer", "DELETE", "/account/refund-account");
  assert.deepEqual(
    a.all("SELECT user_id FROM saved_refund_accounts").map((r) => r.user_id),
    [a.id.other]
  );
});

test("ที่อยู่: ลบของคนอื่นไม่หาย", async () => {
  const a = await makeApp();
  const { id } = await a.expect(200, "customer", "POST", "/account/addresses", { label: "หอ", lat: 13.82, lng: 100.51 });
  await a.expect(200, "other", "DELETE", `/account/addresses/${id}`);
  assert.equal(count(a, "saved_addresses"), 1);
  await a.expect(200, "customer", "DELETE", `/account/addresses/${id}`);
  assert.equal(count(a, "saved_addresses"), 0);
});

test("ร้านและเมนูโปรด: กดซ้ำไม่เพิ่มแถว · ของที่ไม่มีแล้วกดไม่ได้ · เอาออกเฉพาะของตัวเอง", async () => {
  const a = await makeApp();
  a.run("UPDATE shops SET status = 'pending' WHERE id = 's2'");
  a.run("UPDATE menu_items SET deleted_at = 1 WHERE id = 'm2'");
  for (const [path, table, bad] of [
    ["/favorites/s1", "favorites", ["/favorites/s2", "/favorites/none"]],
    ["/account/favorite-menus/m1", "favorite_menus", ["/account/favorite-menus/m2", "/account/favorite-menus/none"]],
  ] as const) {
    for (const p of bad) await a.expect(404, "customer", "PUT", p);
    for (const w of ["customer", "customer", "other"] as const) await a.expect(200, w, "PUT", path);
    assert.equal(count(a, table), 2);
    for (let i = 0; i < 2; i++) await a.expect(200, "customer", "DELETE", path);
    assert.deepEqual(
      a.all(`SELECT user_id FROM ${table}`).map((r) => r.user_id),
      [a.id.other]
    );
  }
});

test("เก็บโค้ดร้าน: เก็บซ้ำได้แถวเดียว · โค้ดที่ไม่เปิดให้เห็นหรือถูกระงับเก็บไม่ได้ · ชื่อซ้ำหลายร้านต้องบอกร้าน", async () => {
  const a = await makeApp();
  code(a, { id: "d1", code: "LUNCH10" });
  code(a, { id: "d2", code: "LUNCH10", shop_id: "s2" });
  code(a, { id: "d3", code: "HIDDEN", show_public: 0 });
  code(a, { id: "d4", code: "BANNED", admin_suspended_at: a.t });
  a.insert("platform_codes", { id: "p1", code: "APPCODE", kind: "admin", amount: 1000, created_at: a.t });
  const save = (status: number, b: unknown) => a.expect(status, "customer", "POST", "/account/codes", b);
  await save(400, { code: "ก" });
  for (const c of ["NOPE99", "HIDDEN", "BANNED", "LUNCH10"]) await save(404, { code: c });
  await save(409, { code: "APPCODE" });
  assert.equal(count(a, "saved_codes"), 0);
  for (let i = 0; i < 2; i++) await save(200, { code: "lunch10", shop_id: "s1" });
  assert.deepEqual(a.all("SELECT user_id, code_id FROM saved_codes"), [{ user_id: a.id.customer, code_id: "d1" }]);
  await a.expect(200, "other", "DELETE", "/account/codes/d1");
  assert.equal(count(a, "saved_codes"), 1);
  await a.expect(200, "customer", "DELETE", "/account/codes/d1");
  assert.equal(count(a, "saved_codes"), 0);
});

test("ลบรีวิวของตัวเอง: ดาวร้านลดครั้งเดียว · รีวิวที่ถูกซ่อนไว้ไม่หักดาวซ้ำ · เกิน 7 วันลบไม่ได้", async () => {
  const a = await makeApp();
  const stars = () => ({ ...a.one("SELECT rating_sum AS s, rating_count AS n FROM shops WHERE id = 's1'") });
  const review = (row: Record<string, unknown> = {}) => {
    const oid = a.order({ status: "completed" });
    a.insert("reviews", { order_id: oid, shop_id: "s1", customer_id: a.id.customer, rating: 4, created_at: a.t - 60, ...row });
    return `/orders/${oid}/review`;
  };
  a.run("UPDATE shops SET rating_sum = 9, rating_count = 2 WHERE id = 's1'");
  const old = review({ created_at: a.t - 8 * 86400 });
  await a.expect(409, "customer", "DELETE", old);
  const mine = review();
  await a.refuse(404, ["other", "owner", "admin"], "DELETE", mine);
  assert.equal(count(a, "reviews"), 2);
  for (let i = 0; i < 2; i++) await a.expect(200, "customer", "DELETE", mine);
  assert.deepEqual([count(a, "reviews"), stars()], [1, { s: 5, n: 1 }]);
  await a.expect(200, "customer", "DELETE", review({ hidden_at: a.t }));
  assert.deepEqual([count(a, "reviews"), stars()], [1, { s: 5, n: 1 }]);
});

test("คิดราคาตะกร้า: ใช้ราคาจากร้าน ไม่ใช่ที่ส่งมา · โค้ดผิดบอกเหตุผลและไม่ลด · ของที่สั่งไม่ได้ไม่คิดให้", async () => {
  const a = await makeApp();
  code(a, { id: "d1", code: "LESS10", min_order: 9000 });
  const quote = (status: number, b: Record<string, unknown>, who: "guest" | "customer" = "guest") =>
    a.expect(status, who, "POST", "/quote", { shopId: "s1", method: "pickup", items: [{ id: "m1", qty: 2, price: 1 }], ...b });
  const q = await quote(200, {});
  assert.deepEqual([q.subtotal, q.discount, q.total], [10000, 0, 10000]);
  const d = await quote(200, { discountCode: "less10" }, "customer");
  assert.deepEqual([d.discount, d.total, d.discount_code, d.discount_error], [1000, 9000, "LESS10", null]);
  const low = await quote(200, { discountCode: "LESS10", items: [{ id: "m1", qty: 1 }] }, "customer");
  assert.deepEqual([low.discount, low.total], [0, 5000]);
  assert.ok(low.discount_error);
  for (const items of [[], [{ id: "m1", qty: 0 }], [{ id: "m1", qty: 51 }], [{ id: "x1", qty: 1 }]]) await quote(400, { items });
  await quote(400, { shopId: "none" });
  a.run("UPDATE menu_items SET available = 0 WHERE id = 'm1'");
  await quote(400, {});
  a.run("UPDATE menu_items SET available = 1 WHERE id = 'm1'");
  a.run("UPDATE shops SET is_open = 0 WHERE id = 's1'");
  await quote(400, {});
  assert.equal(count(a, "orders"), 0);
});

test("เครื่องที่รับแจ้งเตือน: ลงทะเบียนซ้ำแถวเดียว · เปลี่ยนคนใช้เครื่องแล้วย้ายเจ้าของ · คนอื่นลบไม่ได้", async () => {
  const a = await makeApp();
  const ios = "ab".repeat(32);
  const android = "fcm:token_1234567890-abc";
  for (const [path, table, token] of [
    ["/push/apns", "apns_tokens", ios],
    ["/push/fcm", "fcm_tokens", android],
  ] as const) {
    await a.expect(400, "customer", "POST", path, { token: "สั้น" });
    for (const w of ["customer", "customer", "other"] as const) await a.expect(200, w, "POST", path, { token });
    assert.deepEqual(a.all(`SELECT token, user_id FROM ${table}`), [{ token, user_id: a.id.other }]);
    await a.expect(200, "customer", "DELETE", `${path}/${token}`);
    assert.equal(count(a, table), 1);
    await a.expect(200, "other", "DELETE", `${path}/${token}`);
    assert.equal(count(a, table), 0);
  }
});

test("แจ้งเตือนบนเว็บ: รับเฉพาะปลายทางของเบราว์เซอร์ · เปิดซ้ำแถวเดียว · คนอื่นปิดแทนไม่ได้", async () => {
  const a = await makeApp();
  const endpoint = "https://fcm.googleapis.com/fcm/send/abc";
  for (const bad of ["", "http://fcm.googleapis.com/x", "https://example.com/x"]) await a.expect(400, "customer", "POST", "/push/subscribe", { endpoint: bad });
  for (let i = 0; i < 2; i++) await a.expect(200, "customer", "POST", "/push/subscribe", { endpoint });
  assert.equal(count(a, "push_subscriptions"), 1);
  await a.expect(200, "other", "POST", "/push/unsubscribe", { endpoint });
  assert.equal(count(a, "push_subscriptions"), 1);
  await a.expect(200, "customer", "POST", "/push/unsubscribe", { endpoint });
  assert.equal(count(a, "push_subscriptions"), 0);
});

test("การ์ดสดบนไอโฟน: ลบได้เฉพาะของตัวเอง", async () => {
  const a = await makeApp();
  const token = "cd".repeat(20);
  a.insert("live_activities", { token, order_id: a.order(), shop_id: "s1", user_id: a.id.customer, created_at: a.t });
  await a.expect(200, "other", "DELETE", `/live/${token}`);
  assert.equal(count(a, "live_activities"), 1);
  await a.expect(200, "customer", "DELETE", `/live/${token.toUpperCase()}`);
  assert.equal(count(a, "live_activities"), 0);
});

test("ออกจากระบบในแอป: ใช้ได้เฉพาะเครื่องที่ส่งกุญแจมา คนอื่นไม่หลุด", async () => {
  const a = await makeApp();
  await a.expect(200, "customer", "POST", "/auth/app/logout");
  await a.expect(401, "customer", "GET", "/account/refund-account");
  await a.expect(200, "other", "GET", "/account/refund-account");
  // ไม่มีกุญแจ หรือกุญแจมั่ว = ไม่มีอะไรให้ออก
  for (const b of [{}, { refresh_token: "none" }]) await a.expect(200, "guest", "POST", "/auth/app/logout", b);
  await a.expect(200, "other", "GET", "/account/refund-account");
});

test("ลืมรหัสผ่าน: อีเมลหรือรหัสผ่านใหม่ไม่ถูกต้องไม่ส่งรหัส ไม่เปลี่ยนอะไร", async () => {
  const a = await makeApp({ EMAIL_PROVIDER: "brevo", EMAIL_API_KEY: "test", EMAIL_FROM: "กินแถวนี้ <noreply@example.com>" });
  const hash = () => a.one("SELECT password_hash AS h FROM users WHERE id = ?", a.id.customer).h;
  await a.expect(400, "guest", "POST", "/auth/email/reset", { email: "ไม่ใช่อีเมล" });
  const email = "customer@example.com";
  await a.expect(400, "guest", "POST", "/auth/email/reset/confirm", { email, code: "123456", password: "สั้น" });
  await a.expect(400, "guest", "POST", "/auth/email/reset/confirm", { email, code: "123456", password: "ยาวพอแน่นอน-9921" });
  assert.deepEqual([hash(), count(a, "email_codes")], [null, 0]);
  await a.expect(200, "customer", "GET", "/account/refund-account");
});

test("เข้าใช้แบบทดลอง: ปิดไว้เข้าไม่ได้ · เปิดแล้วต้องเลือกบทบาทและรหัสถูก · บัญชีทดลองไม่ใช่แอดมินจริง", async () => {
  const off = await makeApp();
  await off.expect(403, "guest", "POST", "/auth/demo", { as: "customer" });
  assert.equal(count(off, "users", "is_demo = 1"), 0);
  const a = await makeApp({ DEMO_LOGIN: "true" });
  await a.expect(400, "guest", "POST", "/auth/demo", { as: "boss" });
  await a.expect(401, "guest", "POST", "/auth/demo", { as: "customer", email: "1234", password: "9999" });
  assert.equal(count(a, "users", "is_demo = 1"), 0);
  const r = await a.expect(200, "guest", "POST", "/auth/demo", { as: "admin" });
  a.token.guest = r.access_token;
  await a.expect(403, "guest", "PUT", "/admin/maintenance", { on: true });
});

test("เข้าด้วย LINE ในแอป: LINE ไม่รับรอง = เข้าไม่ได้และไม่สร้างบัญชี · รับรองแล้วได้บัญชีเดียว", async (tc) => {
  const a = await makeApp({ LINE_CHANNEL_ID: "123" });
  let ok = false;
  tc.mock.method(globalThis, "fetch", async (url: unknown) => {
    assert.equal(String(url), "https://api.line.me/oauth2/v2.1/verify");
    return new Response(JSON.stringify(ok ? { sub: "U1", name: "เอ" } : {}), { status: ok ? 200 : 400 });
  });
  const before = count(a, "users");
  await a.expect(400, "guest", "POST", "/auth/app/line", {});
  await a.expect(401, "guest", "POST", "/auth/app/line", { id_token: "x" });
  assert.equal(count(a, "users"), before);
  ok = true;
  for (let i = 0; i < 2; i++) a.token.guest = (await a.expect(200, "guest", "POST", "/auth/app/line", { id_token: "x" })).access_token;
  assert.equal(count(a, "users"), before + 1);
  await a.expect(200, "guest", "GET", "/account/refund-account");
});

test("สถิติขั้นตอนสั่งซื้อ: นับเฉพาะขั้นที่รู้จัก", async () => {
  const a = await makeApp();
  await a.expect(400, "guest", "POST", "/funnel", { step: "orders" });
  for (let i = 0; i < 2; i++) await a.expect(204, "guest", "POST", "/funnel", { step: "add_cart" });
  assert.deepEqual(a.all("SELECT step, n FROM funnel_daily"), [{ step: "add_cart", n: 2 }]);
});

test("ค้นหาที่ส่ง: ค้นถี่เกินถูกพัก · ชื่อใกล้หมุดมาจากรายชื่อของเรา · พิกัดผิดหรือนอกพื้นที่ไม่มีชื่อ", async () => {
  const a = await makeApp();
  const pin = { lat: 13.8193, lng: 100.5141 };
  await a.expect(200, "admin", "POST", "/admin/places", { name: "หอทดสอบ", ...pin });
  const near = await a.expect(200, "guest", "POST", "/places/near", pin);
  assert.equal(near.auto, "หอทดสอบ");
  for (const b of [{}, { lat: "x", lng: 1 }, { lat: 18.7, lng: 98.9 }])
    assert.deepEqual(await a.expect(200, "guest", "POST", "/places/near", b), { auto: null, list: [] });
  for (let i = 0; i < 60; i++) await a.expect(200, "guest", "POST", "/places", { q: "" });
  await a.expect(429, "guest", "POST", "/places", { q: "" });
  let last = 200;
  for (let i = 0; i < 121 && last === 200; i++) last = (await a.call("guest", "POST", "/places/near", {})).status;
  assert.equal(last, 429);
});

test("โฆษณา: ดูและกดซ้ำนับคนละครั้ง · ร้านตัวเองไม่นับ · แบนเนอร์ที่ยังไม่ผ่านไม่นับและไม่หัก Token", async () => {
  const a = await makeApp();
  for (const p of ["/ads/banner-events", "/ads/card-views", "/ads/click"]) await a.expect(400, "customer", "POST", p, {});
  a.setting("banner_view_tokens", 10);
  a.setting("banner_view_count", 1);
  const banner = (id: string, review: string) =>
    a.insert("ad_banners", {
      id,
      shop_id: "s1",
      image_key: "k",
      price: 0,
      starts_at: a.t - 60,
      ends_at: a.t + 86400,
      created_at: a.t,
      review,
      billing: "per_view",
      daily_budget: 40,
    });
  banner("b1", "approved");
  banner("b2", "pending");
  a.insert("ad_search", { shop_id: "s1", active: 1, daily_budget: 20, updated_at: a.t });
  // เจ้าของและพนักงานดูร้านตัวเอง ไม่มีอะไรเกิดขึ้น
  for (const w of ["owner", "front"] as const) {
    await a.expect(204, w, "POST", "/ads/banner-events", { views: ["b1"] });
    await a.expect(204, w, "POST", "/ads/card-views", { shops: ["s1"] });
    await a.expect(200, w, "POST", "/ads/click", { shopId: "s1" });
  }
  assert.deepEqual([a.balance(), count(a, "ad_people"), count(a, "ad_clicks")], [500, 0, 0]);
  for (let i = 0; i < 2; i++) {
    await a.expect(204, "customer", "POST", "/ads/banner-events", { views: ["b1", "b2"] });
    await a.expect(204, "customer", "POST", "/ads/card-views", { shops: ["s1", "s2"] });
    await a.expect(200, "customer", "POST", "/ads/click", { shopId: "s1" });
  }
  assert.equal(a.balance(), 490);
  assert.deepEqual(
    a.ledger().map((l) => [l.delta, l.kind, l.ref]),
    [[-10, "ad_banner", "b1"]]
  );
  assert.deepEqual(a.all("SELECT banner_id, views FROM ad_banner_stats"), [{ banner_id: "b1", views: 1 }]);
  assert.deepEqual(a.all("SELECT shop_id, viewer FROM ad_clicks"), [{ shop_id: "s1", viewer: `u:${a.id.customer}` }]);
  assert.deepEqual(a.all("SELECT ad, tapped FROM ad_people ORDER BY ad"), [
    { ad: "b:b1", tapped: 0 },
    { ad: "s:s1", tapped: 1 },
  ]);
});
