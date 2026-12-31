/** พนักงานร้าน: เชิญ เข้าร่วม เปลี่ยนบทบาท เอาออก และลาออก ผ่าน API จริง */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp, type App } from "./helpers/app.ts";
import { SHOP_TERMS_VERSION } from "../../shared/terms.ts";

const accept = (a: App, ...ids: string[]) => ids.forEach((id) => a.run("UPDATE users SET shop_terms_version = ? WHERE id = ?", SHOP_TERMS_VERSION, id));
const working = (a: App, user: string) => a.one("SELECT shop_id, role FROM shop_staff WHERE user_id = ? AND removed_at IS NULL", user);
const invite = async (a: App, role = "front") => (await a.expect(200, "owner", "POST", "/shop/staff/invites", { role })).code as string;

test("รหัสเชิญ: เจ้าของสร้างได้คนเดียว · รหัสใหม่ทำให้รหัสเดิมของบทบาทเดียวกันใช้ไม่ได้ · ยกเลิกได้", async () => {
  const a = await makeApp();
  await a.refuse(401, ["guest"], "POST", "/shop/staff/invites", { role: "front" });
  await a.refuse(403, ["customer", "front", "rider"], "POST", "/shop/staff/invites", { role: "front" });
  await a.expect(400, "owner", "POST", "/shop/staff/invites", { role: "owner" });
  const old = await invite(a);
  const code = await invite(a);
  const rider = await invite(a, "delivery");
  await a.expect(404, "customer", "POST", "/staff/preview", { code: old });
  const p = await a.expect(200, "customer", "POST", "/staff/preview", { code: code.toLowerCase() });
  assert.deepEqual([p.shop.name, p.role], ["ร้านหนึ่ง", "front"]);
  assert.equal("shop_id" in p, false);
  await a.refuse(401, ["guest"], "POST", "/staff/preview", { code });
  await a.expect(404, "customer", "POST", "/staff/preview", { code: "ZZ" });

  await a.refuse(403, ["customer", "front", "rider"], "POST", `/shop/staff/invites/${code}/revoke`);
  await a.expect(200, "owner2", "POST", `/shop/staff/invites/${code}/revoke`);
  await a.expect(200, "customer", "POST", "/staff/preview", { code });
  await a.expect(200, "owner", "POST", `/shop/staff/invites/${code}/revoke`);
  await a.expect(404, "customer", "POST", "/staff/preview", { code });
  await a.expect(200, "customer", "POST", "/staff/preview", { code: rider });
});

test("เข้าร่วมร้าน: ต้องยอมรับข้อกำหนด · รหัสใช้ได้คนเดียว · อยู่ร้านอื่นหรือเป็นเจ้าของร้านเข้าไม่ได้", async () => {
  const a = await makeApp();
  const code = await invite(a);
  await a.expect(401, "guest", "POST", "/staff/join", { code });
  assert.equal((await a.expect(403, "customer", "POST", "/staff/join", { code })).needs, "shop_terms");
  accept(a, a.id.customer, a.id.other, a.id.owner2, a.id.front2);
  await a.expect(409, "owner2", "POST", "/staff/join", { code });
  await a.expect(409, "front2", "POST", "/staff/join", { code });
  await a.expect(404, "customer", "POST", "/staff/join", { code: "ABCDEF" });
  assert.equal((await a.expect(200, "customer", "POST", "/staff/join", { code })).role, "front");
  assert.deepEqual({ ...working(a, a.id.customer) }, { shop_id: "s1", role: "front" });
  assert.equal(a.notes("owner", "staff_joined").length, 1);
  await a.expect(404, "other", "POST", "/staff/join", { code });
  await a.expect(409, "customer", "POST", "/staff/join", { code });
  assert.equal(working(a, a.id.other), undefined);

  const late = await invite(a);
  a.run("UPDATE staff_invites SET expires_at = ? WHERE code = ?", a.t - 1, late);
  await a.expect(404, "other", "POST", "/staff/join", { code: late });
  assert.equal(working(a, a.id.other), undefined);
});

test("เปลี่ยนบทบาท: คนส่งที่เปลี่ยนเป็นหน้าร้านต้องคืนงานที่ยังไม่ส่ง · ร้านอื่นเปลี่ยนไม่ได้", async () => {
  const a = await makeApp();
  const path = `/shop/staff/st-${a.id.rider}`;
  const going = a.order({ method: "delivery", status: "delivering", courier_id: a.id.rider });
  const done = a.order({ method: "delivery", status: "delivered", courier_id: a.id.rider });
  await a.refuse(403, ["customer", "front", "rider"], "PATCH", path, { role: "front" });
  await a.expect(404, "owner2", "PATCH", path, { role: "front" });
  await a.expect(400, "owner", "PATCH", path, { role: "owner" });
  await a.expect(200, "owner", "PATCH", path, { role: "delivery" });
  assert.equal(a.notes("rider", "staff_role").length, 0, "บทบาทเดิม ไม่แจ้ง");
  await a.expect(200, "owner", "PATCH", path, { role: "front" });
  assert.equal(working(a, a.id.rider).role, "front");
  const courier = (id: string) => a.one("SELECT courier_id FROM orders WHERE id = ?", id).courier_id;
  assert.deepEqual([courier(going), courier(done)], [null, a.id.rider]);
  assert.equal(a.notes("rider", "staff_role").length, 1);
});

test("เอาออกจากร้าน: หมดสิทธิ์ทันที งานที่ยังไม่ส่งกลับมาที่ร้าน · เอาออกซ้ำไม่ได้", async () => {
  const a = await makeApp();
  const path = `/shop/staff/st-${a.id.rider}/remove`;
  const o = a.order({ method: "delivery", status: "delivering", courier_id: a.id.rider });
  await a.refuse(403, ["customer", "front", "rider"], "POST", path);
  await a.expect(404, "owner2", "POST", path);
  assert.equal((await a.expect(200, "rider", "GET", "/shop/deliveries")).jobs.length, 1);
  await a.expect(200, "owner", "POST", path);
  assert.equal(working(a, a.id.rider), undefined);
  assert.equal(a.one("SELECT courier_id FROM orders WHERE id = ?", o).courier_id, null);
  await a.expect(403, "rider", "GET", "/shop/deliveries");
  await a.expect(404, "owner", "POST", path);
});

test("ลาออกเอง: ออกแล้วเข้าร้านอื่นได้ · กดซ้ำไม่มีผล · เจ้าของร้านกดแล้วร้านยังอยู่", async () => {
  const a = await makeApp();
  await a.expect(401, "guest", "POST", "/staff/leave");
  await a.expect(200, "front2", "POST", "/staff/leave");
  assert.equal(working(a, a.id.front2), undefined);
  assert.equal(a.one("SELECT removed_by FROM shop_staff WHERE user_id = ?", a.id.front2).removed_by, "self");
  await a.expect(200, "front2", "POST", "/staff/leave");
  accept(a, a.id.front2);
  await a.expect(200, "front2", "POST", "/staff/join", { code: await invite(a) });
  assert.equal(working(a, a.id.front2).shop_id, "s1");
  await a.expect(200, "owner", "POST", "/staff/leave");
  assert.equal(a.one("SELECT owner_id FROM shops WHERE id = 's1'").owner_id, a.id.owner);
  assert.equal(working(a, a.id.front).shop_id, "s1");
});
