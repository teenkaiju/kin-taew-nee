import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { bestPromo, quoteOf, type PromoRule } from "../../shared/token-promo.ts";
import { cleanTokenPromo, createTokenPromo, listTokenPromos, priceTopup, promoOverused } from "../../worker/services/token-promos.ts";
import { approveTopup, reverseAutoTopup } from "../../worker/services/billing.ts";
import type { Env } from "../../worker/types.ts";

const T = Math.floor(Date.now() / 1000);
const rule = (id: string, kind: "pct" | "add", value: number, min_amount = 300): PromoRule => ({ id, name: id, kind, value, min_amount, ends_at: null });

test("ส่วนลดเติม Token: คิดราคาและเลือกโปรที่คุ้มสุดตามยอด", () => {
  const pct = rule("pct", "pct", 10);
  const add = rule("add", "add", 50);
  assert.deepEqual(quoteOf(pct, 300), { pay: 270, bonus: 0 });
  assert.equal(quoteOf(pct, 299), null);
  assert.equal(bestPromo([pct, add], 300)!.promo.id, "add", "350/300 ดีกว่า 300/270");
  assert.equal(bestPromo([add, pct], 1000)!.promo.id, "pct", "1000/900 ดีกว่า 1050/1000");
  assert.equal(bestPromo([pct, add], 100), null);
  // คุ้มเท่ากัน (ลด 50% กับแถมเท่าตัว) → จ่ายน้อยกว่า
  assert.equal(bestPromo([rule("double", "add", 300), rule("half", "pct", 50)], 300)!.promo.id, "half");
});

function setup() {
  const { d1, raw } = makeD1();
  raw.prepare("INSERT INTO users (id, email, created_at, role) VALUES ('o', 'o@example.com', 0, 'customer')").run();
  for (const s of ["s1", "s2"])
    raw
      .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES (?, 'o', ?, 'x', 'x', 'approved', 0)")
      .run(s, s);
  const topup = (id: string, shop: string, q: { pay: number; bonus: number; promo_id: string | null }, status: string, at = T, check: string | null = null) =>
    raw
      .prepare(
        "INSERT INTO token_topups (id, shop_id, amount, qr_payload, status, created_at, pay, bonus, promo_id, check_result) VALUES (?, ?, 300, 'x', ?, ?, ?, ?, ?, ?)"
      )
      .run(id, shop, status, at, q.pay, q.bonus, q.promo_id, check);
  return { env: { DB: d1 } as unknown as Env, raw, topup };
}
const make = async (env: Env, patch = {}) => {
  const v = cleanTokenPromo({ name: "ปีใหม่", kind: "pct", value: "10", min: "300", audience: "all", per_shop: "1", ...patch }, T - 10);
  assert.ok(!("error" in v), JSON.stringify(v));
  const r = await createTokenPromo(env, v, T - 10);
  assert.ok("id" in r, JSON.stringify(r));
  return (r as { id: string }).id;
};

test("ส่วนลดเติม Token: ตรวจค่าที่กรอก", () => {
  const good = { name: "ปีใหม่", kind: "pct", value: "10", min: "300", audience: "all", per_shop: "1" };
  assert.ok(!("error" in cleanTokenPromo(good, T)));
  for (const bad of [
    { name: "" },
    { kind: "x" },
    { value: "51" },
    { value: "0" },
    { audience: "some" },
    { per_shop: "0" },
    { ends: "2020-01-01" },
    { kind: "add", value: "301" },
  ])
    assert.ok("error" in cleanTokenPromo({ ...good, ...bad }, T), JSON.stringify(bad));
});

test("ส่วนลดเติม Token: ร้านละครั้ง QR ที่ยังจ่ายได้จองสิทธิ์ และเก็บ QR ไว้ใช้ซ้ำไม่ผ่านอัตโนมัติ", async () => {
  const { env, topup } = setup();
  const id = await make(env);
  const q = await priceTopup(env, "s1", 300, T);
  assert.deepEqual(q, { pay: 270, bonus: 0, promo_id: id, promo_name: "ปีใหม่" });
  topup("a", "s1", q, "awaiting_slip", T);
  assert.equal((await priceTopup(env, "s1", 300, T)).promo_id, null);
  assert.equal((await priceTopup(env, "s2", 300, T)).promo_id, id, "ร้านอื่นไม่เกี่ยว");
  // QR แรกหมดอายุแล้ว สร้างใหม่ได้โปร แต่ใบที่สองที่ส่งสลิปต้องให้คนตรวจ
  assert.equal((await priceTopup(env, "s1", 300, T + 1900)).promo_id, id);
  topup("b", "s1", q, "approved", T);
  assert.equal(await promoOverused(env, "a"), true);
  assert.equal(await promoOverused(env, "b"), false);
});

test("ส่วนลดเติม Token: เฉพาะร้านที่เลือก เติมครั้งแรก ปิดและหมดเวลา", async () => {
  const { env, raw, topup } = setup();
  await make(env, { audience: "some", shop_ids: ["s2"], name: "เฉพาะ" });
  assert.equal((await priceTopup(env, "s1", 300, T)).promo_id, null);
  assert.equal((await priceTopup(env, "s2", 300, T)).promo_name, "เฉพาะ");
  raw.prepare("UPDATE token_promos SET ends_at = ?").run(T);
  assert.equal((await priceTopup(env, "s2", 300, T)).promo_id, null);
  await make(env, { audience: "first", name: "ครั้งแรก", kind: "add", value: "50" });
  assert.equal((await priceTopup(env, "s1", 300, T)).bonus, 50);
  topup("old", "s1", { pay: 300, bonus: 0, promo_id: null }, "approved", T - 86400);
  assert.equal((await priceTopup(env, "s1", 300, T)).promo_id, null);
  raw.prepare("UPDATE token_promos SET active = 0").run();
  assert.equal((await priceTopup(env, "s2", 300, T)).promo_id, null);
});

test("ส่วนลดเติม Token: ผ่านแล้วเข้า Token รวมที่แถม ย้อนแล้วหักครบ", async () => {
  const { env, raw, topup } = setup();
  const id = await make(env, { kind: "add", value: "50" });
  topup("a", "s1", { pay: 300, bonus: 50, promo_id: id }, "pending", T, '{"auto_passed":true}');
  const bal = () => (raw.prepare("SELECT token_balance AS n FROM shops WHERE id = 's1'").get() as { n: number }).n;
  assert.equal((await approveTopup(env, "a", "เติม Token"))!.amount, 350);
  assert.equal(bal(), 350);
  assert.equal((raw.prepare("SELECT note FROM token_ledger").get() as { note: string }).note, "เติม Token · ปีใหม่");
  const [p] = await listTokenPromos(env);
  assert.deepEqual([p.used, p.used_shops, p.bonus, p.cost], [1, 1, 50, 0]);
  await reverseAutoTopup(env, "a", "เงินไม่เข้า");
  assert.equal(bal(), 0);
});
