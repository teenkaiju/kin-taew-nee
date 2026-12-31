/** แอดมินดูแลระบบและเว็บกลาง: ปิดปรับปรุง เวอร์ชันแอป ประกาศ โพสต์ สถานที่ และเข้ารหัสข้อมูลเก่า (สิทธิ์ทุกคำสั่งดู api-permissions) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { imageForm, makeApp, type App } from "./helpers/app.ts";

const count = (a: App, table: string, where = "1") => a.one(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).n as number;

test("โหมดปิดปรับปรุง: เปิดแล้วลูกค้าสั่งใหม่ไม่ได้ ปิดแล้วสั่งต่อได้ · ค่าผิดไม่เปลี่ยนอะไร", async () => {
  const a = await makeApp();
  const put = (status: number, b: unknown) => a.expect(status, "admin", "PUT", "/admin/maintenance", b);
  const order = async () => (await a.call("customer", "POST", "/orders", { shopId: "s1", items: [] })).status;
  for (const b of [{}, { on: "yes" }, { on: true, minutes: 7 }]) await put(400, b);
  assert.notEqual(await order(), 503);
  const { maintenance } = await put(200, { on: true, minutes: 30, note: "ย้ายระบบ" });
  assert.ok(Math.abs(maintenance.until - (a.t + 1800)) < 5);
  assert.equal(await order(), 503);
  await put(200, { on: false });
  assert.notEqual(await order(), 503);
  assert.equal(count(a, "admin_audit", "kind = 'maintenance' AND status < 400"), 2);
});

test("เวอร์ชันแอป: แอปลูกค้ากับแอปร้านแยกกัน · ลิงก์นอกสโตร์และแอปที่ไม่รู้จักไม่รับ", async () => {
  const a = await makeApp();
  const put = (status: number, b: unknown, app = "shop") => a.expect(status, "admin", "PUT", `/admin/app-version/${app}`, b);
  const customer = await a.expect(200, "guest", "GET", "/app/version");
  await put(404, {}, "admin");
  await put(400, { ios: { min_version: "หนึ่ง" } });
  await put(400, { ios: { store_url: "https://example.com/app" } });
  await put(200, { ios: { min_version: "1.2.0", store_url: "https://apps.apple.com/app/id1" } });
  assert.equal((await a.expect(200, "guest", "GET", "/app/version/shop")).ios.min_version, "1.2.0");
  assert.deepEqual(await a.expect(200, "guest", "GET", "/app/version"), customer);
});

test("ประกาศ: ส่งถึงเฉพาะกลุ่มที่เลือก · ตั้งเวลาไว้ยังไม่ส่งและยกเลิกได้ครั้งเดียว · ส่งไปแล้วยกเลิกไม่ได้", async () => {
  const a = await makeApp();
  const send = (status: number, b: Record<string, unknown> = {}) =>
    a.expect(status, "admin", "POST", "/admin/broadcasts", { audience: "selected", shop_ids: ["s1"], title: "หยุดปีใหม่", body: "ทีมงานหยุด 2 วัน", ...b });
  for (const b of [{ audience: "all" }, { shop_ids: [] }, { title: "" }, { send_at: a.t + 8 * 86400 }]) await send(400, b);
  await send(409, { shop_ids: ["none"] });
  assert.equal(count(a, "broadcasts"), 0);
  const now = await send(200);
  // เจ้าของ พนักงานหน้าร้าน และคนส่งของร้าน s1
  assert.equal(now.count, 3);
  const got = () => (["owner", "front", "rider", "owner2", "front2", "customer"] as const).map((w) => a.notes(w, "broadcast").length);
  assert.deepEqual(got(), [1, 1, 1, 0, 0, 0]);
  await a.expect(409, "admin", "POST", `/admin/broadcasts/${now.id}/cancel`);
  const later = await send(200, { audience: "shops", send_at: a.t + 3600 });
  assert.deepEqual([later.scheduled, got()], [true, [1, 1, 1, 0, 0, 0]]);
  await a.expect(200, "admin", "POST", `/admin/broadcasts/${later.id}/cancel`);
  await a.expect(409, "admin", "POST", `/admin/broadcasts/${later.id}/cancel`);
  await a.expect(409, "admin", "POST", "/admin/broadcasts/none/cancel");
});

test("โพสต์บนเว็บกลาง: รูปเดียวกันเก็บไฟล์เดียว · ลบได้เฉพาะร่าง · รูปที่โพสต์อื่นยังใช้ไม่หาย", async () => {
  const a = await makeApp();
  await a.expect(400, "admin", "POST", "/admin/posts/image", imageForm(new File(["ไม่ใช่รูป"], "a.png", { type: "image/png" })));
  const file = imageForm();
  const { key } = await a.expect(200, "admin", "POST", "/admin/posts/image", file);
  assert.equal((await a.expect(200, "admin", "POST", "/admin/posts/image", file)).key, key);
  assert.equal(a.files.size, 1);
  const post = async () => {
    const { id } = await a.expect(200, "admin", "POST", "/admin/posts");
    a.run("UPDATE site_posts SET cover_key = ? WHERE id = ?", key, id);
    return id as string;
  };
  const mine = () => count(a, "site_posts", "cover_key IS NOT NULL");
  const [one, two] = [await post(), await post()];
  a.run("UPDATE site_posts SET status = 'published' WHERE id = ?", two);
  await a.expect(409, "admin", "DELETE", `/admin/posts/${two}`);
  await a.expect(409, "admin", "DELETE", "/admin/posts/none");
  await a.expect(200, "admin", "DELETE", `/admin/posts/${one}`);
  assert.deepEqual([mine(), a.files.size], [1, 1]);
  a.run("UPDATE site_posts SET status = 'draft'");
  await a.expect(200, "admin", "DELETE", `/admin/posts/${two}`);
  assert.deepEqual([mine(), a.files.size], [0, 0]);
});

test("แก้สถานที่: ค้นด้วยชื่อใหม่เจอทันที · พิกัดนอกพื้นที่หรือสถานที่ที่ไม่มีแก้ไม่ได้", async () => {
  const a = await makeApp();
  const pin = { lat: 13.8193, lng: 100.5141 };
  const { id } = await a.expect(200, "admin", "POST", "/admin/places", { name: "หอเก่า", ...pin });
  const put = (status: number, b: unknown, i = id) => a.expect(status, "admin", "PUT", `/admin/places/${i}`, b);
  await put(400, { name: "", ...pin });
  await put(400, { name: "หอใหม่", lat: 18.7, lng: 98.9 });
  await put(404, { name: "หอใหม่", ...pin }, "none");
  const auto = async () => (await a.expect(200, "guest", "POST", "/places/near", pin)).auto;
  assert.equal(await auto(), "หอเก่า");
  await put(200, { name: "หอใหม่", ...pin });
  assert.equal(await auto(), "หอใหม่");
});

test("เข้ารหัสข้อมูลเก่า: ไม่มีกุญแจไม่แตะข้อมูล · มีกุญแจเข้ารหัสครบและทำซ้ำไม่เข้ารหัสทับ · ตอบแค่จำนวน", async () => {
  const off = await makeApp();
  assert.deepEqual(await off.expect(200, "admin", "POST", "/admin/maintenance/encrypt"), { skipped: "no DATA_KEY" });
  const a = await makeApp({ DATA_KEY: Buffer.alloc(32, 7).toString("base64") });
  const pay = () => a.all("SELECT promptpay_id AS p FROM shops ORDER BY id").map((r) => r.p as string);
  assert.deepEqual(pay(), ["0800000000", "0800000000"]);
  const r = await a.expect(200, "admin", "POST", "/admin/maintenance/encrypt");
  assert.equal(r["shops.promptpay_id"], 2);
  assert.ok(!JSON.stringify(r).includes("0800000000"));
  const sealed = pay();
  assert.ok(sealed.every((p) => !p.includes("0800000000")));
  assert.equal((await a.expect(200, "admin", "POST", "/admin/maintenance/encrypt"))["shops.promptpay_id"], 0);
  assert.deepEqual(pay(), sealed);
});
