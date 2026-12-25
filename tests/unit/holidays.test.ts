// วันหยุดร้านแบบใหม่: บางช่วงเวลา งดบางบริการ หยุดซ้ำ เปิดก่อนกำหนด
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  closureNotice,
  closureOn,
  cleanClosures,
  keepExtras,
  methodsOff,
  parseClosures,
  partClosureAt,
  partNotice,
  reopenNow,
  repeatWeekly,
  withClosures,
  type Closure,
} from "../../shared/closures.ts";
import { isShopOpen, nextOpenAt } from "../../shared/hours.ts";
import { remindClosures } from "../../worker/services/closure-remind.ts";
import { makeD1 } from "./helpers/d1.ts";

/** เวลาไทยของ 26 ธ.ค. 2569 */
const at = (h: number, m = 0, day = 26) => Date.UTC(2026, 11, day, h - 7, m) / 1000;
const D = "2026-12-26";

test("parseClosures: ช่วงเวลา บริการ และวันล่วงหน้า", () => {
  const list = parseClosures([
    { from: D, to: D, at: [780, 900] },
    { from: D, to: D, at: [900, 780] },
    { from: D, to: D, at: [0, 1440] },
    { from: D, to: D, only: ["delivery", "x"], ahead: 14 },
    { from: D, to: D, only: ["x"] },
    { from: D, to: D, only: ["pickup", "delivery", "dinein"], ahead: 7 },
    { from: D, to: D, at: null, only: null, ahead: 99 },
  ]);
  assert.deepEqual(
    list.map(({ at, only, ahead }) => ({ at, only, ahead })),
    [
      { at: [780, 900], only: undefined, ahead: undefined },
      { at: undefined, only: undefined, ahead: undefined },
      { at: undefined, only: ["delivery"], ahead: 14 },
      { at: undefined, only: undefined, ahead: undefined },
      { at: undefined, only: undefined, ahead: undefined },
    ]
  );
});

test("หยุดบางช่วง: ปิดเฉพาะเวลานั้น แล้วเปิดเอง", () => {
  const closures = JSON.stringify([{ from: D, to: D, at: [780, 900] }]);
  const manual = { is_open: 1, closures };
  assert.equal(isShopOpen(manual, at(12, 59)), true);
  assert.equal(isShopOpen(manual, at(13)), false);
  assert.equal(isShopOpen(manual, at(15)), true);
  assert.equal(nextOpenAt(manual, at(13, 30)), at(15));
  assert.equal(isShopOpen(manual, at(13, 30, 27)), true);
  // ร้านตั้งเวลา 10:00–14:00 และ 17:00–20:00 หยุด 13:00–15:00 → เปิดอีกทีรอบเย็น
  const hours = JSON.stringify({
    auto: true,
    days: Array.from({ length: 7 }, () => [
      [600, 840],
      [1020, 1200],
    ]),
  });
  assert.equal(nextOpenAt({ is_open: 0, hours, closures }, at(13, 30)), at(17));
  // หยุดตั้งแต่ร้านเปิด: บอกเวลาที่ช่วงหยุดจบ
  const early = JSON.stringify([{ from: D, to: D, at: [540, 720] }]);
  assert.equal(nextOpenAt({ is_open: 0, hours, closures: early }, at(8)), at(12));
});

test("งดบางบริการ: ร้านยังเปิด แต่บริการนั้นปิด", () => {
  const list: Closure[] = [{ from: D, to: D, only: ["delivery"], at: [780, 900] }];
  const shop = { is_open: 1, accept_pickup: 1, accept_delivery: 1, accept_dinein: 1, closures: JSON.stringify(list) };
  assert.equal(isShopOpen(shop, at(13, 30)), true);
  assert.equal(partClosureAt(list, at(13, 30)), null);
  assert.deepEqual(methodsOff(list, at(13, 30)), ["delivery"]);
  assert.equal(withClosures(shop, at(13, 30)).accept_delivery, 0);
  assert.equal(withClosures(shop, at(13, 30)).accept_pickup, 1);
  assert.equal(withClosures(shop, at(16)).accept_delivery, 1);
});

test("ป้ายของลูกค้า: แอปรุ่นเก่าเห็นเฉพาะหยุดทั้งวัน", () => {
  const list: Closure[] = [
    { from: D, to: D, at: [780, 900] },
    { from: "2026-12-31", to: "2027-01-01", ahead: 3 },
  ];
  assert.equal(closureNotice(list, at(9)), null);
  assert.equal(closureNotice(list, at(9, 0, 28))?.from, "2026-12-31");
  assert.equal(partNotice(list, at(9))?.now, false);
  assert.equal(partNotice(list, at(13))?.now, true);
  assert.equal(partNotice(list, at(15)), null);
});

test("แอปรุ่นเก่าส่งรายการกลับมา ช่องใหม่ไม่หาย", () => {
  const saved: Closure[] = [{ from: D, to: D, note: "ธุระ", at: [780, 900] }];
  assert.deepEqual(keepExtras([{ from: D, to: D, note: "ธุระ" }], saved), saved);
  // แอปรุ่นใหม่ส่ง at เสมอ เปลี่ยนเป็นทั้งวันได้
  assert.deepEqual(cleanClosures(keepExtras([{ from: D, to: D, note: "ธุระ", at: null, only: null }], saved), at(9)), [{ from: D, to: D, note: "ธุระ" }]);
});

test("หยุดซ้ำและเปิดก่อนกำหนด", () => {
  assert.deepEqual(
    repeatWeekly({ from: D, to: D }, 3).map((c) => c.from),
    ["2026-12-26", "2027-01-02", "2027-01-09"]
  );
  const list: Closure[] = [{ from: "2026-12-25", to: "2026-12-28", note: "x" }];
  const only = reopenNow(list, D, false);
  assert.deepEqual(
    only.map((c) => [c.from, c.to]),
    [
      ["2026-12-25", "2026-12-25"],
      ["2026-12-27", "2026-12-28"],
    ]
  );
  assert.equal(closureOn(only, D), null);
  assert.deepEqual(
    reopenNow(list, D, true).map((c) => [c.from, c.to]),
    [["2026-12-25", "2026-12-25"]]
  );
});

test("เตือนเย็นก่อนวันหยุด ครั้งเดียว เฉพาะหยุดทั้งวันที่เริ่มพรุ่งนี้", async () => {
  const { d1, raw } = makeD1();
  const add = (id: string, closures: Closure[]) => {
    raw.prepare("INSERT INTO users (id, email, name, created_at) VALUES (?, ?, ?, 0)").run(`u-${id}`, `${id}@x.co`, id);
    raw
      .prepare(
        "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at, closures) VALUES (?, ?, ?, '0800000000', 'x', 'approved', 0, ?)"
      )
      .run(id, `u-${id}`, id, JSON.stringify(closures));
  };
  add("a", [{ from: "2026-12-27", to: "2026-12-28" }]);
  add("b", [{ from: "2026-12-27", to: "2026-12-27", at: [780, 900] }]);
  add("c", [{ from: "2026-12-25", to: "2026-12-28" }]);
  const env = { DB: d1 } as any;
  assert.equal(await remindClosures(env, at(17, 59)), null);
  assert.deepEqual(await remindClosures(env, at(18, 2)), { shops: 1 });
  assert.equal(await remindClosures(env, at(18, 5)), null);
  assert.deepEqual(
    raw
      .prepare("SELECT user_id, kind FROM notifications")
      .all()
      .map((r: any) => [r.user_id, r.kind]),
    [["u-a", "shop_closure"]]
  );
});
