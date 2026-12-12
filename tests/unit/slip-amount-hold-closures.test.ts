import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { amountMatches, parseSlipAmount } from "../../shared/slip-amount.ts";
import { holdState, listedSql, notSuspendedSql } from "../../shared/shop-hold.ts";
import { cleanClosures, closureNotice, closureOn, closureText, parseClosures } from "../../shared/closures.ts";

test("parseSlipAmount อ่านยอดจากคำตอบโมเดล", () => {
  assert.equal(parseSlipAmount('{"amount": 179.00}'), 17900);
  assert.equal(parseSlipAmount('Sure! {"amount": "1,250.5"}'), 125050);
  assert.equal(parseSlipAmount('{"amount": null}'), null);
  assert.equal(parseSlipAmount("179 บาท"), null);
  assert.equal(parseSlipAmount('{"amount": 0}'), null);
  assert.equal(parseSlipAmount('{"amount": 999999}'), null);
  assert.equal(parseSlipAmount(undefined), null);
});

test("amountMatches", () => {
  assert.equal(amountMatches(17900, 17900), true);
  assert.equal(amountMatches(7900, 17900), false);
  assert.equal(amountMatches(null, 17900), false);
});

test("holdState: หมดเวลาแล้วไม่มีผล", () => {
  assert.equal(holdState({ admin_hold: "suspended", admin_hold_until: null }, 100), "suspended");
  assert.equal(holdState({ admin_hold: "hidden", admin_hold_until: 200 }, 100), "hidden");
  assert.equal(holdState({ admin_hold: "hidden", admin_hold_until: 100 }, 100), null);
  assert.equal(holdState({ admin_hold: null }, 100), null);
});

test("SQL ซ่อน/ระงับให้ผลตรงกับ holdState", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE shops (id TEXT, admin_hold TEXT, admin_hold_until INTEGER)");
  const t = Math.floor(Date.now() / 1000);
  const rows: [string, string | null, number | null][] = [
    ["normal", null, null],
    ["hidden", "hidden", null],
    ["hidden-expired", "hidden", t - 60],
    ["susp", "suspended", t + 3600],
    ["susp-expired", "suspended", t - 60],
  ];
  const ins = db.prepare("INSERT INTO shops VALUES (?, ?, ?)");
  for (const r of rows) ins.run(...r);
  const ids = (where: string) =>
    db
      .prepare(`SELECT id FROM shops s WHERE ${where} ORDER BY rowid`)
      .all()
      .map((r: any) => r.id);
  assert.deepEqual(ids(listedSql("s")), ["normal", "hidden-expired", "susp-expired"]);
  assert.deepEqual(ids(notSuspendedSql("s")), ["normal", "hidden", "hidden-expired", "susp-expired"]);
  assert.deepEqual(
    db
      .prepare(`SELECT id FROM shops WHERE ${listedSql()} ORDER BY rowid`)
      .all()
      .map((r: any) => r.id),
    ["normal", "hidden-expired", "susp-expired"]
  );
});

// 2026-12-20 12:00 เวลาไทย
const T = Date.UTC(2026, 11, 20, 5) / 1000;

test("parseClosures / cleanClosures", () => {
  assert.deepEqual(parseClosures("bad"), []);
  assert.deepEqual(
    parseClosures([
      { from: "2026-12-26", to: "2026-12-24" },
      { from: "2026-02-30", to: "2026-03-01" },
    ]),
    []
  );
  const list = cleanClosures(
    [
      { from: "2026-12-24", to: "2026-12-26", note: "  กลับบ้าน  " },
      { from: "2026-12-01", to: "2026-12-02" },
      { from: "2028-01-01", to: "2028-01-02" },
    ],
    T
  );
  assert.deepEqual(list, [{ from: "2026-12-24", to: "2026-12-26", note: "กลับบ้าน" }]);
});

test("closureOn / closureNotice", () => {
  const list = parseClosures([
    { from: "2026-12-24", to: "2026-12-26" },
    { from: "2026-12-27", to: "2026-12-27" },
  ]);
  assert.equal(closureOn(list, "2026-12-25")?.from, "2026-12-24");
  assert.equal(closureOn(list, "2026-12-28"), null);
  const n = closureNotice(list, T);
  assert.equal(n?.now, false);
  assert.equal(n?.reopen, "2026-12-28");
  assert.equal(closureNotice(list, Date.UTC(2026, 11, 24, 5) / 1000)?.now, true);
  assert.equal(closureNotice(list, Date.UTC(2026, 11, 1, 5) / 1000), null);
});

test("closureText", () => {
  assert.equal(closureText({ from: "2026-12-24", to: "2026-12-26" }), "24–26 ธ.ค.");
  assert.equal(closureText({ from: "2026-12-31", to: "2027-01-01" }, "en"), "31 Dec–1 Jan");
  assert.equal(closureText({ from: "2027-01-01", to: "2027-01-01" }), "1 ม.ค.");
});
