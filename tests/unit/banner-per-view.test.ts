import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { activeBanners, approveBanner, bookBanner, recordBannerEvents, rejectBanner, stopBanner } from "../../worker/services/ads.ts";
import type { Env } from "../../worker/types.ts";

function setup(balance: number) {
  const { d1, raw } = makeD1();
  raw.prepare("INSERT INTO users (id, email, created_at) VALUES ('u1', 'a@example.com', 0)").run();
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, token_balance, created_at) VALUES ('s1', 'u1', 'ร้าน', 'x', 'x', 'approved', ?, 0)"
    )
    .run(balance);
  const env = { DB: d1 } as unknown as Env;
  const balanceOf = () => (raw.prepare("SELECT token_balance AS b FROM shops WHERE id = 's1'").get() as { b: number }).b;
  const ledger = () => raw.prepare("SELECT delta, kind FROM token_ledger WHERE shop_id = 's1'").all() as { delta: number; kind: string }[];
  const stats = (id: string) => ({
    ...(raw.prepare("SELECT views, billed_views, cost FROM ad_banner_stats WHERE banner_id = ?").get(id) as Record<string, number>),
  });
  return { env, raw, balanceOf, ledger, stats };
}

async function liveBanner(env: Env, budget: number) {
  const b = await bookBanner(env, "s1", "images/banners/s1/x.png", budget);
  assert.ok(b);
  assert.equal(await approveBanner(env, b.id), "ok");
  return b.id;
}

async function views(env: Env, id: string, from: number, n: number) {
  for (let i = from; i < from + n; i++) await recordBannerEvents(env, [id], null, `ip:v${i}`);
}

test("คิดต่อครั้งที่แสดง: 150 ครั้ง = 10 Token · ลงสมุดบัญชีแถวเดียวต่อวัน · ผู้ชมเดิมใน 30 นาทีไม่นับซ้ำ", async () => {
  const { env, balanceOf, ledger, stats } = setup(100);
  const id = await liveBanner(env, 40);
  assert.equal(balanceOf(), 100, "ส่งตรวจและผ่านแล้วยังไม่หัก");
  await views(env, id, 0, 150);
  assert.equal(balanceOf(), 90);
  assert.deepEqual(stats(id), { views: 150, billed_views: 150, cost: 10 });
  assert.deepEqual(
    ledger().map((r) => ({ ...r })),
    [{ delta: -10, kind: "ad_banner" }]
  );
  await recordBannerEvents(env, [id], null, "ip:v0");
  assert.equal(stats(id).views, 150);
  await views(env, id, 150, 15);
  assert.equal(balanceOf(), 89);
  assert.equal(ledger().length, 1);
  assert.equal(ledger()[0].delta, -11);
});

test("งบต่อวันเต็ม: หยุดหักและแบนเนอร์ไม่ขึ้นหน้าแรก", async () => {
  const { env, balanceOf, stats } = setup(500);
  const id = await liveBanner(env, 40);
  assert.equal((await activeBanners(env)).length, 1);
  await views(env, id, 0, 700);
  assert.equal(balanceOf(), 460);
  assert.equal(stats(id).cost, 40);
  assert.equal(stats(id).views, 700, "ยอดแสดงยังนับ แต่ไม่คิดเงินเกินงบ");
  assert.equal((await activeBanners(env)).length, 0);
});

test("Token หมด: ไม่หักติดลบ และแบนเนอร์ไม่ขึ้น", async () => {
  const { env, raw, balanceOf } = setup(100);
  const id = await liveBanner(env, 40);
  raw.prepare("UPDATE shops SET token_balance = 0 WHERE id = 's1'").run();
  await views(env, id, 0, 150);
  assert.equal(balanceOf(), 0);
  assert.equal((await activeBanners(env)).length, 0);
});

test("ไม่ผ่านการตรวจ: ไม่มีอะไรต้องคืน · ร้านหยุดแบนเนอร์เองได้", async () => {
  const { env, balanceOf, ledger } = setup(100);
  const b = await bookBanner(env, "s1", "images/banners/s1/x.png", 40);
  assert.ok(b);
  assert.equal(await bookBanner(env, "s1", "images/banners/s1/y.png", 40), null, "ร้านละ 1 แบนเนอร์");
  const r = await rejectBanner(env, b.id, "รูปไม่ชัด");
  assert.deepEqual(r, { shop_id: "s1", refund: 0 });
  assert.equal(balanceOf(), 100);
  assert.equal(ledger().length, 0);
  const id = await liveBanner(env, 40);
  assert.equal(await stopBanner(env, "s1"), true);
  assert.equal((await activeBanners(env)).length, 0);
  await recordBannerEvents(env, [id], null, "ip:late");
  assert.equal(balanceOf(), 100);
});
