import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { onlineNow, touchPresence, viaOf } from "../../worker/services/presence.ts";
import { activity, adList, moneyOverview, shopsNow } from "../../worker/routes/admin-insights.ts";
import { markBannerOrder, recordBannerEvents, recordCardViews } from "../../worker/services/ads.ts";
import { listReviews, reviewSummary } from "../../worker/routes/admin-reviews.ts";
import { reviewRules, saveReviewRule } from "../../worker/services/review-rules.ts";
import { changeCustomerCode, cleanCustomerCode, createCustomerCode, listCustomerCodes } from "../../worker/services/customer-codes.ts";
import type { Env } from "../../worker/types.ts";

const T = Math.floor(Date.now() / 1000);

function setup() {
  const { d1, raw } = makeD1();
  const user = (id: string, role = "customer", demo = 0) =>
    raw
      .prepare("INSERT INTO users (id, email, name, created_at, role, is_demo) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, `${id}@example.com`, id, T - 40 * 86400, role, demo);
  for (const u of ["owner", "a", "b", "rider", "front"]) user(u);
  user("boss", "admin");
  const shop = (id: string, status = "approved", extra = "") =>
    raw
      .prepare(
        `INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at, approved_at, token_balance, is_open) VALUES (?, 'owner', ?, 'x', 'x', ?, 0, 1, 100, 1)${extra}`
      )
      .run(id, `ร้าน ${id}`, status);
  shop("s1");
  const order = (id: string, who: string, at: number, x: Record<string, unknown> = {}) => {
    const row = {
      id,
      code: id,
      shop_id: "s1",
      customer_id: who,
      method: "pickup",
      status: "completed",
      subtotal: 5000,
      total: 5000,
      qr_payload: "x",
      qr_expires_at: 0,
      created_at: at,
      updated_at: at,
      paid_at: at,
      ...x,
    };
    const k = Object.keys(row);
    raw.prepare(`INSERT INTO orders (${k.join(",")}) VALUES (${k.map(() => "?").join(",")})`).run(...(Object.values(row) as string[]));
  };
  return { env: { DB: d1 } as unknown as Env, raw, shop, order, user };
}

test("ออนไลน์: แยกลูกค้า ร้าน คนส่ง ไม่นับแอดมิน และคนที่เงียบเกิน 5 นาทีหลุด", async () => {
  const { env, raw } = setup();
  for (const [u, r] of [
    ["rider", "delivery"],
    ["front", "front"],
  ])
    raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES (?, 's1', ?, ?, 0)").run(u, u, r);
  for (const u of ["owner", "a", "b", "rider", "front", "boss"]) await touchPresence(env, u, "web", T);
  await touchPresence(env, "a", "ios", T + 1);
  const on = await onlineNow(env, T + 1);
  assert.deepEqual([on.total, on.customers, on.shops, on.riders], [5, 2, 2, 1]);
  assert.deepEqual(on.hours, [{ hour: on.hour, n: 5 }]);
  assert.equal((await onlineNow(env, T + 301)).total, 0);
});

test("ออนไลน์: รู้ว่าเปิดผ่านเว็บหรือแอปไหน", () => {
  assert.equal(viaOf("KinTaewNee/42 CFNetwork/1568.100.1 Darwin/24.0.0"), "ios");
  assert.equal(viaOf("okhttp/4.12.0"), "android");
  assert.equal(viaOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1"), "web");
});

test("ผู้ใช้: ช่วงนี้เทียบช่วงก่อนหน้า และสั่งซ้ำ", async () => {
  const { env, order, raw } = setup();
  order("o1", "a", T - 3600);
  order("o2", "a", T - 9 * 86400);
  order("o3", "b", T - 3600);
  order("o4", "b", T - 3600, { status: "cancelled" });
  raw.prepare("INSERT INTO usage_days (day, user_id) VALUES (date(?, 'unixepoch', '+7 hours'), 'a')").run(T);
  const r = await activity(env, 7, T);
  assert.deepEqual([r.sum.buyers, r.sum.orders, r.sum.orders_before, r.sum.active], [2, 2, 1, 1]);
  assert.equal(r.repeat, 50);
  assert.equal(r.series.length, 7);
  assert.equal(
    r.series.reduce((s, d) => s + d.orders, 0),
    2
  );
});

test("ร้านตามสถานะ: รวมแล้วเท่าจำนวนร้าน", async () => {
  const { env, raw, shop } = setup();
  shop("s2", "pending");
  shop("s3");
  raw.prepare("UPDATE shops SET admin_hold = 'hidden', admin_hold_at = 1 WHERE id = 's3'").run();
  const s = await shopsNow(env, T);
  assert.equal(s.total, 3);
  assert.equal(s.open + s.closed + s.held + s.pending, 3);
  assert.deepEqual([s.held, s.pending], [1, 1]);
});

test("เงิน: ค่าบริการและเติม Token นับยอดที่โอนจริงหลังส่วนลด", async () => {
  const { env, raw } = setup();
  raw
    .prepare(
      "INSERT INTO token_topups (id, shop_id, amount, qr_payload, status, created_at, decided_at, pay, bonus) VALUES ('t', 's1', 300, 'x', 'approved', ?, ?, 270, 20)"
    )
    .run(T, T);
  const m = await moneyOverview(env, T);
  assert.equal(m.months.at(-1)!.tokens, 270);
  assert.equal(m.gift_tokens, 20);
  assert.equal(m.months.length, 6);
});

test("โฆษณา: คนเดียวเห็นหลายครั้งนับคนเดียว กดแล้วสั่งวันเดียวกันนับว่าสั่ง", async () => {
  const { env, raw } = setup();
  raw
    .prepare(
      "INSERT INTO ad_banners (id, shop_id, image_key, price, starts_at, ends_at, review, created_at, billing, daily_budget) VALUES ('b1', 's1', 'k', 0, 0, ?, 'approved', 0, 'per_view', 40)"
    )
    .run(T + 86400);
  await recordBannerEvents(env, ["b1"], null, "u:a", "web");
  await recordBannerEvents(env, ["b1"], "b1", "u:a", "web");
  await recordBannerEvents(env, ["b1"], null, "ip:x", "ios");
  await recordBannerEvents(env, ["ไม่มี"], "ไม่มี", "u:a", "web");
  await markBannerOrder(env, "s1", ["u:a", "ip:x"]);
  const [b] = await adList(env, T);
  assert.deepEqual([b.people, b.tapped, b.ordered], [2, 1, 1], "คนที่เห็นแต่ไม่กดไม่นับว่าสั่งจากแบนเนอร์");
});

test("โฆษณา: การ์ดนับเฉพาะร้านที่ลงอยู่ และไม่นับคนของร้าน", async () => {
  const { env, raw } = setup();
  await recordCardViews(env, ["s1"], "u:a", "a", "web");
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM ad_people").get() as { n: number }).n, 0);
  raw.prepare("INSERT INTO ad_search (shop_id, active, daily_budget, updated_at) VALUES ('s1', 1, 20, 0)").run();
  await recordCardViews(env, ["s1"], "u:a", "a", "web");
  await recordCardViews(env, ["s1"], "u:a", "a", "web");
  await recordCardViews(env, ["s1"], "u:owner", "owner", "web");
  assert.equal((await adList(env, T)).find((x) => x.kind === "card")!.people, 1);
});

test("รีวิว: กรอง สรุป และกติกาเปิดไว้ตั้งแต่แรก", async () => {
  const { env, raw, order } = setup();
  for (const [id, who, star, hidden] of [
    ["r1", "a", 5, null],
    ["r2", "b", 1, null],
    ["r3", "b", 2, 1],
  ] as const) {
    order(id, who, T);
    raw
      .prepare("INSERT INTO reviews (order_id, shop_id, customer_id, rating, body, created_at, hidden_at) VALUES (?, 's1', ?, ?, '100% อร่อย', ?, ?)")
      .run(id, who, star, T, hidden);
  }
  const ids = async (f: Parameters<typeof listReviews>[1]) => (await listReviews(env, f)).reviews.map((r) => (r as unknown as { id: string }).id).sort();
  assert.deepEqual(await ids({}), ["r1", "r2"]);
  assert.deepEqual(await ids({ show: "low" }), ["r2"]);
  assert.deepEqual(await ids({ show: "hidden" }), ["r3"]);
  assert.deepEqual(await ids({ q: "100%" }), ["r1", "r2"]);
  assert.deepEqual(await ids({ q: "%%" }), []);
  assert.deepEqual(await ids({ shop: "อื่น" }), []);
  const s = (await reviewSummary(env, T + 1))!;
  assert.deepEqual([s.total, s.avg, s.week, s.hidden], [2, 3, 2, 1]);
  assert.deepEqual(await reviewRules(env), { auto_hide: true, low_alert: true, shop_reply: true, report_alert: true });
  await saveReviewRule(env, "shop_reply", false);
  assert.equal((await reviewRules(env)).shop_reply, false);
});

test("แก้โค้ดแจกลูกค้า: เปลี่ยนร้านได้ ตั้งต่ำกว่าที่ใช้ไปแล้วไม่ได้", async () => {
  const { env, order } = setup();
  const v = cleanCustomerCode({ code: "HELLO20", baht: 20, max_uses: 5 });
  assert.ok(!("error" in v));
  await createCustomerCode(env, v, T);
  const [k] = await listCustomerCodes(env, T);
  order("o1", "a", T, { platform_code_id: k.id });
  order("o2", "b", T, { platform_code_id: k.id });
  assert.ok("error" in (await changeCustomerCode(env, k.id, { max_uses: 1 }, T)));
  assert.ok("error" in (await changeCustomerCode(env, k.id, { shop_ids: [] }, T)));
  assert.ok(!("error" in (await changeCustomerCode(env, k.id, { shop_ids: ["s1"], max_uses: 2 }, T))));
  let [n] = await listCustomerCodes(env, T);
  assert.deepEqual([n.shops.length, n.max_uses, n.expires_at], [1, 2, null]);
  await changeCustomerCode(env, k.id, { shop_ids: null }, T);
  [n] = await listCustomerCodes(env, T);
  assert.equal(n.shops.length, 0);
});
