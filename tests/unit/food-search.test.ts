import { test } from "node:test";
import assert from "node:assert/strict";
import { dishOf, shopGroups } from "../../shared/dishes.ts";
import { fromEnglishKeys, readQuery, searchFood, type MenuDoc, type ShopDoc } from "../../shared/food-search.ts";

const DATA: Record<string, string[]> = {
  "ข้าวขาหมู SPK": ["ข้าวขาหมู", "บะหมี่ขาหมูจัมโบ้", "คากิ"],
  ข้าวมันไก่ป้าแดง: ["ข้าวมันไก่ต้ม", "ข้าวมันไก่ทอด", "ข้าวมันไก่ย่าง", "น้ำเปล่า", "น้ำเก๊กฮวย"],
  ก๋วยเตี๋ยวเรือลุงชัย: ["ก๋วยเตี๋ยวเรือน้ำตก หมู", "ก๋วยเตี๋ยวน้ำใส หมู", "เกาเหลาเรือ", "กากหมู"],
  "ชานมไข่มุก Bubble Corner": ["ชานมไข่มุก", "ชาเขียวนม", "ชาไทย", "โกโก้เย็น"],
  ครัวแม่ศรี: ["ข้าวกะเพราหมูสับ ไข่ดาว", "ข้าวกะเพราไก่ ไข่ดาว", "ข้าวผัดหมู", "ไข่เจียวหมูสับ"],
  ป้าน้อย: ["ส้มตำไทย", "ส้มตำปูปลาร้า", "ไก่ย่าง ครึ่งตัว", "คอหมูย่าง", "ข้าวเหนียว"],
};
const make = (closed: string[] = []) => {
  const shops: ShopDoc[] = Object.keys(DATA).map((name) => ({ id: name, name, groups: shopGroups(DATA[name]), ready: !closed.includes(name) }));
  const menus: MenuDoc[] = Object.entries(DATA).flatMap(([shop_id, l]) => l.map((name) => ({ id: name, shop_id, name, ready: !closed.includes(shop_id) })));
  return { shops, menus };
};
const { shops, menus } = make();
const items = (q: string) => searchFood(q, shops, menus).items;

test("เมนูเข้าหมวดจากชื่อ: คำยาวชนะ · ร้านมีได้หลายหมวด · น้ำของร้านข้าวไม่นับ", () => {
  assert.equal(dishOf("ข้าวมันไก่ทอด")?.group, "ข้าวมันไก่");
  assert.equal(dishOf("ไก่ทอดหาดใหญ่")?.group, "ของทานเล่น");
  assert.equal(dishOf("เซ็ตพิเศษ"), null);
  assert.deepEqual(shopGroups(DATA["ข้าวขาหมู SPK"]), ["ข้าวราด", "ก๋วยเตี๋ยว"]);
  assert.deepEqual(shopGroups(DATA["ข้าวมันไก่ป้าแดง"]), ["ข้าวมันไก่"]);
  assert.deepEqual(shopGroups(DATA["ป้าน้อย"], "ของทานเล่น"), ["ของทานเล่น", "อีสาน"]);
});

test("ค้นหา: เว้นวรรค สะกดผิด วรรณยุกต์ผิด คำอังกฤษ ลืมเปลี่ยนแป้น ได้ผลเหมือนพิมพ์ถูก", () => {
  assert.equal(fromEnglishKeys("-hk;,yowdj"), "ข้าวมันไก่");
  for (const q of ["ข้าวมันไก่", "ข้าว มันไก่", "ข้าวมันไก", "-hk;,yowdj", "chicken rice"]) assert.equal(items(q)[0]?.startsWith("ข้าวมันไก่"), true, q);
  for (const q of ["กะเพรา", "กระเพรา", "kaprao"]) assert.equal(items(q).length, 2, q);
  for (const q of ["ก๊วยเตี๋ยว", "ก๋วยเตียว"]) assert.equal(items(q)[0]?.startsWith("ก๋วยเตี๋ยว"), true, q);
  assert.equal(items("ไก่ยาง")[0], "ไก่ย่าง ครึ่งตัว");
  assert.equal(items("กะเพรา ไก่")[0], "ข้าวกะเพราไก่ ไข่ดาว");
  assert.deepEqual(items("ชาเย็น"), ["ชาไทย"]);
});

test("ค้นหา: คำของหมวดได้ทั้งหมวด · ชื่อร้าน · ไม่มีเมนูนี้ = เสนอร้านใกล้เคียง · คำแปลก ๆ ไม่ได้ผลมั่ว", () => {
  assert.ok(items("เส้น").includes("บะหมี่ขาหมูจัมโบ้") && items("เส้น").includes("เกาเหลาเรือ"));
  assert.deepEqual(searchFood("อีสาน", shops, menus).shops, ["ป้าน้อย"]);
  assert.deepEqual(searchFood("ลุงชัย", shops, menus).shops, ["ก๋วยเตี๋ยวเรือลุงชัย"]);
  const ramen = searchFood("ราเมน", shops, menus);
  assert.deepEqual([ramen.items, ramen.similar.includes("ก๋วยเตี๋ยวเรือลุงชัย")], [[], true]);
  assert.deepEqual(items("พิซซ่า"), []);
  assert.deepEqual(items("   "), []);
  assert.equal(readQuery("wifi").fixed, false);
});

test("เรียงผล: ร้านที่สั่งได้ตอนนี้มาก่อนเสมอ", () => {
  const d = make(["ครัวแม่ศรี"]);
  d.menus.push({ id: "กะเพราหม้อไฟ", shop_id: "ป้าน้อย", name: "หมูกะเพรากรอบ", ready: true });
  assert.equal(searchFood("กะเพรา", d.shops, d.menus).items[0], "กะเพราหม้อไฟ");
});
