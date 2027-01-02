/** ชุดแก้ #313: จำเบอร์ลูกค้า แจ้งปัญหาของแอป และโฆษณาในหน้าค้นหา */
import { test } from "node:test";
import assert from "node:assert/strict";
import { imageForm, makeApp } from "./helpers/app.ts";
import { isLimitQuery, pickSearchAds } from "../../shared/search-ads.ts";
import { appReportText } from "../../shared/help-topics.ts";
import { accountDeleteBlock, deleteAccount } from "../../worker/services/account-delete.ts";

test("จำเบอร์: เข้ารหัสก่อนเก็บ แก้ ลบ และหายเมื่อลบบัญชี", async () => {
  const a = await makeApp({ DATA_KEY: Buffer.alloc(32, 7).toString("base64") });
  assert.deepEqual(await a.expect(200, "customer", "GET", "/account/phone"), { phone: null });
  await a.expect(400, "customer", "PUT", "/account/phone", { phone: "021234567" });
  assert.equal((await a.expect(200, "customer", "PUT", "/account/phone", { phone: "081-234-5678" })).phone, "0812345678");
  const row = a.one("SELECT phone FROM users WHERE id = ?", a.id.customer);
  assert.ok(!row.phone.includes("0812345678"), "ในฐานข้อมูลต้องไม่ใช่เบอร์ตรง ๆ");
  assert.equal((await a.expect(200, "customer", "GET", "/account/phone")).phone, "0812345678");
  assert.equal((await a.expect(200, "other", "GET", "/account/phone")).phone, null);
  await a.refuse(401, ["guest"], "GET", "/account/phone");
  await a.expect(200, "customer", "DELETE", "/account/phone");
  assert.equal((await a.expect(200, "customer", "GET", "/account/phone")).phone, null);
  await a.expect(200, "other", "PUT", "/account/phone", { phone: "0999999999" });
  assert.equal(await accountDeleteBlock(a.env as never, a.id.other), null);
  await deleteAccount({ ...a.env, SLIPS: undefined } as never, a.id.other, 1);
  assert.equal(a.one("SELECT phone FROM users WHERE id = ?", a.id.other).phone, null);
});

test("แจ้งแอปมีปัญหา: เข้าแชททีมงานเดิม หัวข้อ app พร้อมรูป · แอดมินเห็น", async () => {
  const a = await makeApp();
  const body = appReportText("โหลดไม่ขึ้น", "จอขาว", "iPhone 15 · iOS 18.1");
  assert.match(body, /^แอปมีปัญหา: โหลดไม่ขึ้น\nจอขาว\nข้อมูลเครื่อง: iPhone 15/);
  assert.equal(appReportText("โหลดไม่ขึ้น", " ", null), "แอปมีปัญหา: โหลดไม่ขึ้น");
  await a.expect(200, "customer", "POST", "/team-chat/messages", { topic: "app", body });
  const { id } = await a.expect(200, "customer", "POST", "/team-chat/photo?topic=app", imageForm());
  await a.expect(400, "customer", "POST", "/team-chat/photo", new FormData());
  const mine = await a.expect(200, "customer", "GET", "/team-chat");
  assert.deepEqual([mine.case.topic, mine.case.title, mine.messages.at(-1).id, mine.messages.at(-1).kind], ["app", "แอปมีปัญหา", id, "image"]);
  const box = await a.expect(200, "admin", "GET", "/admin/team-chats");
  assert.equal(box.threads[0].case_topic, "app");
  assert.equal((await a.expect(200, "admin", "GET", `/admin/team-chats/${a.id.customer}`)).messages.length, 2);
});

test("โฆษณาในหน้าค้นหา: ร้านที่ตรงก่อน ไม่เกิน 2 · ไม่ตรง = บางครั้ง 1 ร้าน · ค้นข้อจำกัดอาหาร = ไม่ขึ้น", () => {
  const all = new Map([
    ["a", 10],
    ["b", 10],
    ["c", 10],
    ["shut", 99],
  ]);
  const ready = (id: string) => id !== "shut";
  const ads = pickSearchAds("ข้าว", ["x", "a", "b", "c", "shut"], all, ready, () => 0);
  assert.deepEqual(ads, [
    { shop_id: "a", related: true },
    { shop_id: "b", related: true },
  ]);
  assert.deepEqual(
    pickSearchAds("พิซซ่า", ["x"], all, ready, () => 0),
    [{ shop_id: "a", related: false }]
  );
  assert.deepEqual(
    pickSearchAds("พิซซ่า", ["x"], all, ready, () => 0.5),
    []
  );
  for (const q of ["ฮาลาล", "อาหารเจ", "เจ", "ไม่ใส่ถั่ว", "แพ้กุ้ง", "vegan"]) {
    assert.ok(isLimitQuery(q), q);
    assert.deepEqual(
      pickSearchAds(q, [], all, ready, () => 0),
      [],
      q
    );
  }
  for (const q of ["ข้าวไข่เจียว", "เจ๊กฮวย", "noodle"]) assert.ok(!isLimitQuery(q), q);
  // งบเหลือมากกว่าขึ้นบ่อยกว่า แต่ทุกร้านได้ขึ้น
  const hits: Record<string, number> = {};
  for (let i = 0; i < 400; i++) {
    const [x] = pickSearchAds(
      "ข้าว",
      ["a", "b"],
      new Map([
        ["a", 90],
        ["b", 10],
      ]),
      ready,
      () => (i % 100) / 100
    );
    hits[x.shop_id] = (hits[x.shop_id] ?? 0) + 1;
  }
  assert.ok(hits.a > hits.b && hits.b > 0, JSON.stringify(hits));
});
