/** ร้านเลือกวิธีรับเงินเอง: สแกน QR เลขพร้อมเพย์ เลขบัญชี · ชื่อและโลโก้ธนาคาร (#313) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { imageForm, makeApp } from "./helpers/app.ts";
import { accountMark, checkBankSlip } from "../../shared/slip-bank.ts";
import { bankAccountOf, BANKS, readPayWays, showAccount, showPromptPay } from "../../shared/banks.ts";

const KEY = { DATA_KEY: Buffer.alloc(32, 7).toString("base64") };

test("ตั้งวิธีรับเงิน: อย่างน้อย 1 แบบ · เลขบัญชีเข้ารหัส เก็บประวัติ แจ้งเตือน · พนักงานไม่เห็นและแก้ไม่ได้", async () => {
  const a = await makeApp(KEY);
  const patch = (json: object, status = 200) => a.expect(status, "owner", "PATCH", "/shop", json);
  assert.equal((await a.expect(200, "owner", "GET", "/shop")).shop.pay_ways, "qr", "ร้านเดิมเป็น QR เหมือนเดิม");
  await patch({ pay_ways: [] }, 400);
  await patch({ pay_ways: ["bank"] }, 400);
  await patch({ bank_code: "035", bank_account: "1234567890", bank_holder: "นาย ก" }, 400);
  await patch({ bank_code: "004", bank_account: "12345", bank_holder: "นาย ก" }, 400);
  await patch({ bank_code: "004", bank_account: "1234567890", bank_holder: " " }, 400);
  const { shop } = await patch({ bank_code: "004", bank_account: "123-4-56789-0", bank_holder: "นายตัวอย่าง ทดสอบ", pay_ways: ["bank", "qr", "x"] });
  assert.deepEqual([shop.pay_ways, shop.bank_code, shop.bank_account, shop.bank_holder], ["qr,bank", "004", "1234567890", "นายตัวอย่าง ทดสอบ"]);
  const row = a.one("SELECT bank_account FROM shops WHERE id = 's1'");
  assert.ok(!row.bank_account.includes("1234567890"), "ต้องเข้ารหัสก่อนเก็บ");
  assert.deepEqual(a.all("SELECT kind, new_name FROM payout_changes WHERE shop_id = 's1'"), [{ kind: "bank", new_name: "กสิกรไทย · นายตัวอย่าง ทดสอบ" }]);
  assert.equal(a.notes("owner", "payout_changed").length, 1);
  const seen = JSON.stringify(await a.expect(200, "front", "GET", "/shop"));
  assert.ok(!seen.includes("1234567890") && !seen.includes("bank_account"));
  assert.ok(!JSON.stringify(await a.expect(200, "guest", "GET", "/shops/s1")).includes("1234567890"));
  const r = await a.call("front", "PATCH", "/shop", { pay_ways: ["number"] });
  assert.equal(a.one("SELECT pay_ways FROM shops WHERE id = 's1'").pay_ways, "qr,bank", `พนักงานเปลี่ยนไม่ได้ (${r.status})`);
});

test("ลูกค้าเห็นเลขเฉพาะออเดอร์ของตัวเองที่ยังต้องจ่าย และเฉพาะแบบที่ร้านเปิด", async () => {
  const a = await makeApp(KEY);
  await a.expect(200, "owner", "PATCH", "/shop", {
    promptpay_id: "0812345678",
    promptpay_name: "นายตัวอย่าง ทดสอบ",
    bank_code: "014",
    bank_account: "1112223334",
    bank_holder: "นายตัวอย่าง ทดสอบ",
    pay_ways: ["qr", "bank"],
  });
  const id = a.order({ status: "pending_payment" });
  const got = async (who: "customer" | "owner" = "customer") => (await a.expect(200, who, "GET", `/orders/${id}`)).pay_to;
  const p = await got();
  assert.deepEqual(
    [p.ways, p.promptpay, p.bank.no, p.bank.show, p.bank.bank, p.bank.name],
    [["qr", "bank"], null, "1112223334", "111-2-22333-4", "ไทยพาณิชย์", "นายตัวอย่าง ทดสอบ"]
  );
  assert.equal(await got("owner"), undefined);
  await a.expect(200, "owner", "PATCH", "/shop", { pay_ways: ["number"] });
  const n = await got();
  assert.deepEqual([n.ways, n.promptpay.show, n.bank], [["number"], "081-234-5678", null]);
  a.run("UPDATE orders SET status = 'preparing' WHERE id = ?", id);
  assert.equal(await got(), undefined, "จ่ายแล้วไม่ส่งเลข");
});

test("เทียบผู้รับบนสลิปกับบัญชีธนาคารของร้าน", () => {
  const ours = { bank: "004", no: "1234567890" };
  assert.equal(accountMark("xxx-x-x6789-x", "004", ours), "match");
  assert.equal(accountMark("xxx-x-x6780-x", "004", ours), "mismatch");
  assert.equal(accountMark("xxx-x-x6789-x", "014", ours), "mismatch");
  assert.equal(accountMark("xxx-x-xxx89-x", "004", ours), null);
  assert.equal(accountMark(null, "004", ours), null);
  const want = {
    ref: "R",
    amount: 5000,
    from: 0,
    to: 100,
    promptpay: "0812345678",
    name: "นายหนึ่ง ใจดี",
    bank: { code: "004", no: "1234567890", holder: "นายสอง มีสุข" },
  };
  const slip = (to: object) => ({ ref: "R", amount: 5000, at: 50, to: { name: null, proxy: null, account: null, bank: null, ...to } });
  assert.equal(checkBankSlip(slip({ account: "xxx-x-x6789-x", bank: "004" }), want).state, "ok");
  assert.equal(checkBankSlip(slip({ proxy: "xxx-xxx-5678" }), want).payee, "match");
  assert.equal(checkBankSlip(slip({ name: "นายสอง ม." }), want).payee, "match");
  assert.equal(checkBankSlip(slip({ name: "นายอื่น ค.", account: "xxx-x-x1111-x", bank: "004" }), want).state, "bad");
  assert.equal(checkBankSlip(slip({ name: "นายสอง ม." }), { ...want, bank: null }).state, "bad", "ร้านไม่ได้ตั้งบัญชีไว้ ใช้ชื่อพร้อมเพย์อย่างเดียว");
});

test("รายชื่อธนาคาร: แอดมินแก้ชื่อและโลโก้ ทุกคนเห็นทันที · คนอื่นแก้ไม่ได้", async () => {
  const a = await makeApp();
  const first = await a.expect(200, "guest", "GET", "/banks");
  assert.deepEqual([first.banks.length, first.banks.filter((b: any) => b.listed).length, first.marks.thaiqr], [33, 18, null]);
  await a.refuse(403, ["customer", "owner"], "PUT", "/admin/banks/004", { name: "x" });
  await a.expect(404, "admin", "PUT", "/admin/banks/999", { name: "x" });
  await a.expect(200, "admin", "PUT", "/admin/banks/004", { name: "กสิกร" });
  const r = await a.expect(200, "admin", "POST", "/admin/banks/004/logo", imageForm());
  const k = r.banks.find((b: any) => b.code === "004");
  assert.equal(k.name, "กสิกร");
  assert.match(k.logo_url, /^\/api\/img\/images\/banks\/004-/);
  const old = [...a.files.keys()].find((x) => x.startsWith("images/banks/"))!;
  await a.expect(200, "admin", "POST", "/admin/banks/004/logo", imageForm());
  assert.ok(!a.files.has(old), "โลโก้เก่าถูกลบ");
  await a.expect(200, "admin", "POST", "/admin/banks/thaiqr/logo", imageForm());
  await a.expect(200, "admin", "DELETE", "/admin/banks/004/logo");
  await a.expect(200, "admin", "PUT", "/admin/banks/004", { name: "" });
  const end = await a.expect(200, "guest", "GET", "/banks");
  assert.deepEqual([end.banks.find((b: any) => b.code === "004"), !!end.marks.thaiqr], [{ code: "004", name: "กสิกรไทย", listed: true, logo_url: null }, true]);
});

test("รูปแบบเลข", () => {
  assert.deepEqual([bankAccountOf("123-4-56789-0"), bankAccountOf("12 3"), bankAccountOf("abc")], ["1234567890", null, null]);
  assert.deepEqual([showAccount("1234567890"), showAccount("123456789012")], ["123-4-56789-0", "1234-5678-9012"]);
  assert.deepEqual([showPromptPay("0812345678"), showPromptPay("1234567890123")], ["081-234-5678", "1-2345-67890-12-3"]);
  assert.deepEqual(readPayWays("bank,zzz,qr"), ["qr", "bank"]);
  assert.equal(new Set(BANKS.map((b) => b.code)).size, BANKS.length);
});
