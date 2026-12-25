import { test } from "node:test";
import assert from "node:assert/strict";
import { pushSql } from "../../worker/services/broadcast.ts";
import { BROADCAST_MAX_AHEAD, BROADCAST_TITLE_MAX, broadcastUrl, cleanBroadcast } from "../../shared/broadcast.ts";

const T = 1_800_000_000;

test("ลิงก์ไปกล่องแจ้งเตือนของเว็บที่ถูกต้อง", () => {
  assert.equal(broadcastUrl("customers"), "/notifications");
  assert.equal(broadcastUrl("shops"), "/shop/notifications");
  assert.equal(broadcastUrl("selected"), "/shop/notifications");
});

test("ต้องเลือกกลุ่ม หัวข้อ และข้อความ", () => {
  assert.deepEqual(cleanBroadcast({ audience: "all", title: "a", body: "b" }, T), { error: "เลือกกลุ่มผู้รับ" });
  assert.deepEqual(cleanBroadcast({ audience: "shops", title: " ", body: "b" }, T), { error: "ใส่หัวข้อและข้อความ" });
  assert.deepEqual(cleanBroadcast({ audience: "selected", shop_ids: [], title: "a", body: "b" }, T), { error: "เลือกร้านอย่างน้อย 1 ร้าน" });
});

test("ตัดความยาว ลบร้านซ้ำ ค่าเริ่มต้นส่ง Push และส่งทันที", () => {
  const r = cleanBroadcast({ audience: "selected", shop_ids: ["s1", "s1", 5, "s2"], title: "x".repeat(200), body: "ปิดระบบคืนนี้" }, T);
  assert.ok(!("error" in r));
  assert.deepEqual(r.shop_ids, ["s1", "s2"]);
  assert.equal(r.title.length, BROADCAST_TITLE_MAX);
  assert.equal(r.push, true);
  assert.equal(r.send_at, T);
  const shops = cleanBroadcast({ audience: "shops", shop_ids: ["s1"], title: "a", body: "b", push: false }, T);
  assert.ok(!("error" in shops));
  assert.deepEqual(shops.shop_ids, []);
  assert.equal(shops.push, false);
});

test("ตั้งเวลาได้ไม่เกิน 7 วัน และไม่ย้อนหลัง", () => {
  const ok = cleanBroadcast({ audience: "customers", title: "a", body: "b", send_at: T + 3600 }, T);
  assert.ok(!("error" in ok) && ok.send_at === T + 3600);
  assert.ok("error" in cleanBroadcast({ audience: "customers", title: "a", body: "b", send_at: T + BROADCAST_MAX_AHEAD + 1 }, T));
  assert.ok("error" in cleanBroadcast({ audience: "customers", title: "a", body: "b", send_at: T - 3600 }, T));
});

test("Push ประกาศถึงลูกค้า: เฉพาะคนที่กดรับข่าวโปรโมชัน · ร้านได้ทุกคน", () => {
  assert.match(pushSql("customers"), /promo_opt_in = 1/);
  assert.equal(pushSql("shops"), "");
  assert.equal(pushSql("selected"), "");
});
