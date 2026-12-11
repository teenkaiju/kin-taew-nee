import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import { approveTopup, reverseAutoTopup } from "../../worker/services/billing.ts";
import type { Env } from "../../worker/types.ts";

function setup(check: object | null) {
  const { d1, raw } = makeD1();
  const t = Math.floor(Date.now() / 1000);
  raw.prepare("INSERT INTO users (id, email, created_at) VALUES ('u1', 'shop@example.com', ?)").run(t);
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', 'u1', 'ร้านทดสอบ', '0800000000', 'ทดสอบ', 'approved', ?)"
    )
    .run(t);
  raw
    .prepare(
      "INSERT INTO token_topups (id, shop_id, amount, qr_payload, status, check_result, created_at, slip_uploaded_at) VALUES ('tp1', 's1', 100, 'x', 'pending', ?, ?, ?)"
    )
    .run(check ? JSON.stringify(check) : null, t, t);
  const env = { DB: d1 } as unknown as Env;
  const balance = () => (raw.prepare("SELECT token_balance AS b FROM shops WHERE id = 's1'").get() as { b: number }).b;
  const ledger = () => raw.prepare("SELECT delta FROM token_ledger WHERE shop_id = 's1' ORDER BY created_at, rowid").all() as { delta: number }[];
  return { env, raw, balance, ledger };
}

test("เติม Token: อนุมัติครั้งเดียว เติมครั้งเดียว", async () => {
  const s = setup({ verdict: "pass", auto_passed: true });
  const r = await approveTopup(s.env, "tp1", "เติม Token (สลิปผ่านอัตโนมัติ)");
  assert.equal(r?.amount, 100);
  assert.equal(s.balance(), 100);
  assert.equal(await approveTopup(s.env, "tp1", "ซ้ำ"), null);
  assert.equal(s.balance(), 100);
  assert.deepEqual(
    s.ledger().map((l) => l.delta),
    [100]
  );
});

test("ย้อนเติมที่ผ่านอัตโนมัติ: หัก token คืน สถานะไม่ผ่าน ย้อนซ้ำไม่ได้", async () => {
  const s = setup({ verdict: "pass", auto_passed: true });
  await approveTopup(s.env, "tp1", "เติม Token (สลิปผ่านอัตโนมัติ)");
  const r = await reverseAutoTopup(s.env, "tp1", "ตรวจแล้วไม่พบเงินเข้า");
  assert.equal(r?.amount, 100);
  assert.equal(s.balance(), 0);
  const row = s.raw.prepare("SELECT status, admin_note FROM token_topups WHERE id = 'tp1'").get() as { status: string; admin_note: string };
  assert.equal(row.status, "rejected");
  assert.equal(row.admin_note, "ตรวจแล้วไม่พบเงินเข้า");
  assert.deepEqual(
    s.ledger().map((l) => l.delta),
    [100, -100]
  );
  assert.equal(await reverseAutoTopup(s.env, "tp1", "ซ้ำ"), null);
  assert.equal(s.balance(), 0);
});

test("ย้อนได้เฉพาะรายการที่ผ่านอัตโนมัติ ภายใน 7 วัน", async () => {
  const manual = setup({ verdict: "warn" });
  await approveTopup(manual.env, "tp1", "เติม Token (สลิปผ่าน)");
  assert.equal(await reverseAutoTopup(manual.env, "tp1", "x"), null);
  assert.equal(manual.balance(), 100);

  const old = setup({ verdict: "pass", auto_passed: true });
  await approveTopup(old.env, "tp1", "auto");
  old.raw.prepare("UPDATE token_topups SET decided_at = decided_at - 8 * 86400 WHERE id = 'tp1'").run();
  assert.equal(await reverseAutoTopup(old.env, "tp1", "x"), null);
  assert.equal(old.balance(), 100);
});

test("ย้อนหลังร้านใช้ token ไปแล้ว: ยอดติดลบได้ (ค้างแพลตฟอร์ม)", async () => {
  const s = setup({ verdict: "pass", auto_passed: true });
  await approveTopup(s.env, "tp1", "auto");
  s.raw.prepare("UPDATE shops SET token_balance = 30 WHERE id = 's1'").run();
  await reverseAutoTopup(s.env, "tp1", "x");
  assert.equal(s.balance(), -70);
});
