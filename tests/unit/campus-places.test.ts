import test from "node:test";
import assert from "node:assert/strict";
import { cleanPlace, findCampus, type CampusPlace } from "../../worker/services/campus-places.ts";
import { groupsOf, pickedGroups } from "../../shared/dishes.ts";

// ชื่อและพิกัดสมมติสำหรับทดสอบ
const list: CampusPlace[] = [
  { id: "1", name: "หอพักตัวอย่างหนึ่ง", aliases: ["หอ ก.ข.", "ตัวอย่างเพลส"], detail: "ซอยทดสอบ 1", lat: 13.82, lng: 100.51 },
  { id: "2", name: "อาคารทดสอบ 99", aliases: ["ตึก 99"], detail: "", lat: 13.821, lng: 100.512 },
];

test("ค้นสถานที่ของเรา: ชื่อเต็ม ชื่อเล่น และไม่สนจุดหรือเว้นวรรค", () => {
  const names = (q: string) => findCampus(q, list).map((p) => p.name);
  assert.deepEqual(names("หอ กข"), ["หอพักตัวอย่างหนึ่ง"]);
  assert.deepEqual(names("ตึก99"), ["อาคารทดสอบ 99"]);
  assert.deepEqual(names("เพลส"), ["หอพักตัวอย่างหนึ่ง"]);
  assert.deepEqual(names("ห"), [], "สั้นไป");
  assert.deepEqual(names("ไม่มีที่นี่"), []);
});

test("แอดมินเพิ่มสถานที่: ต้องมีชื่อและพิกัดในพื้นที่ · ชื่อเล่นไม่ซ้ำ", () => {
  assert.equal(typeof cleanPlace({ name: "ก", lat: 13.8, lng: 100.5 }), "string");
  assert.equal(typeof cleanPlace({ name: "หอทดสอบ" }), "string");
  assert.equal(typeof cleanPlace({ name: "หอทดสอบ", lat: 100.5, lng: 13.8 }), "string", "สลับพิกัด");
  const ok = cleanPlace({ name: " หอ  ทดสอบ ", aliases: ["ทด", "ทด", "", "หอ ทดสอบ"], lat: 13.8200001, lng: 100.5 });
  assert.deepEqual(ok, { name: "หอ ทดสอบ", aliases: ["ทด"], detail: "", lat: 13.82, lng: 100.5 });
});

test("หมวดร้าน: ร้านเลือกเองชนะ · ไม่เลือกจัดจากเมนู · ค่าผิดไม่นับ", () => {
  const menus = ["ข้าวขาหมู", "ข้าวหมูแดง"];
  assert.deepEqual(groupsOf({ food_groups: null, cuisine: "อื่นๆ" }, menus), ["ข้าวราด"]);
  assert.deepEqual(groupsOf({ food_groups: '["อีสาน"]' }, menus), ["อีสาน"]);
  assert.equal(pickedGroups(["ไม่มีหมวดนี้"]), null);
  assert.equal(pickedGroups("พัง{"), null);
  assert.equal(pickedGroups(["อีสาน", "ตามสั่ง", "ข้าวราด", "ของหวาน"])!.length, 3);
});
