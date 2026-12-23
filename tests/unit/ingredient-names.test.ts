/** วัตถุดิบสำเร็จรูป: รายชื่อไม่ซ้ำ แนะนำจากชื่อเมนู เพิ่มหลายอย่าง ไม่สร้างซ้ำ ผูกกับเมนู */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { INGREDIENT_NAMES, sameKey, suggestIngredients } from "../../shared/ingredient-names.ts";
import { EN } from "../../src/locales/en.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: SHOP, ADMIN_EMAILS: "", DEV_LOGIN: "false" };
  const t = Math.floor(Date.now() / 1000);
  for (const [u, s] of [
    ["own", "s1"],
    ["own2", "s2"],
  ]) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, 'customer', ?)").run(u, `${u}@x.co`, u, t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 89 * 86400);
    raw
      .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES (?,?,'ร้าน','x','x','approved',?)")
      .run(s, u, t);
    raw.prepare("INSERT INTO menu_items (id, shop_id, name, price, sort) VALUES (?, ?, 'กะเพราหมูสับไข่ดาว', 5000, 1)").run(`m-${s}`, s);
  }
  raw.prepare("INSERT INTO menu_items (id, shop_id, name, price, sort) VALUES ('m2', 's1', 'ข้าวผัดหมู', 5000, 2)").run();
});
async function call(method: string, path: string, body?: unknown, want = 200) {
  const res = await worker.fetch(
    new Request(`${SHOP}/api/shop${path}`, {
      method,
      headers: { Cookie: "ktn_sid=t-own", Origin: SHOP, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as never,
    env as never,
    ctx
  );
  const json = (await res.json()) as Record<string, any>;
  assert.equal(res.status, want, JSON.stringify(json));
  return json;
}
const item = async (id: string) => {
  const m = await call("GET", "/menu");
  const names = new Map(m.ingredients.map((x: any) => [x.id, x.name]));
  return m.items.find((x: any) => x.id === id).ingredients.map((x: string) => names.get(x));
};

test("รายชื่อ: ทุกชื่อไม่ซ้ำกัน ไม่ยาวเกินช่อง และหมวดมีคำแปล", () => {
  const all = INGREDIENT_NAMES.flatMap((g) => g.names.flatMap((n) => [n.name, ...n.also]));
  assert.equal(new Set(all).size, all.length, all.filter((x, i) => all.indexOf(x) !== i).join());
  assert.ok(all.length > 180 && all.every((x) => x && x.length <= 40));
  assert.deepEqual(
    INGREDIENT_NAMES.filter((g) => !EN[g.title]).map((g) => g.title),
    []
  );
  assert.equal(sameKey("หมู บด"), sameKey("หมูสับ"));
});

test("แนะนำจากชื่อเมนู", () => {
  assert.deepEqual(suggestIngredients("กระเพราหมูสับ ไข่ดาว"), ["กะเพรา", "พริกสด", "กระเทียม", "หมูสับ", "ไข่ดาว"]);
  assert.deepEqual(suggestIngredients("ข้าวมันไก่ทอด"), ["ข้าวมัน", "ไก่ต้ม", "แตงกวา", "น้ำจิ้มข้าวมันไก่"]);
  assert.equal(suggestIngredients("ส้มตำไทย").includes("ส้ม"), false);
  assert.equal(suggestIngredients("ไก่ทอดน้ำปลา").includes("ปลา"), false);
  assert.deepEqual(suggestIngredients("ข้าวผัดหมู").at(-1), "หมูชิ้น");
  assert.deepEqual(suggestIngredients("เมนูลับของร้าน"), []);
  const known = new Set(INGREDIENT_NAMES.flatMap((g) => g.names.map((n) => n.name)));
  for (const m of ["กะเพรา", "ข้าวมันไก่", "ผัดซีอิ๊ว", "ผัดไทย", "ข้าวผัด", "ส้มตำ", "สุกี้", "ก๋วยเตี๋ยว", "เขียวหวาน"])
    for (const n of suggestIngredients(m)) assert.ok(known.has(n), `${m}: ${n} ไม่อยู่ในรายชื่อ`);
});

test("ตั้งวัตถุดิบของเมนู: สร้างที่ไม่มีให้ ใช้ของเดิมที่เป็นอย่างเดียวกัน และเอาออกได้", async () => {
  await call("POST", "/ingredients", { name: "หมูบด" });
  await call("POST", "/ingredients", { names: ["กะเพรา", "หมูสับ", "ไข่ดาว"], set_item: "m-s1" });
  assert.deepEqual(await item("m-s1"), ["กะเพรา", "หมูบด", "ไข่ดาว"]);
  const names = await call("GET", `/ingredient-names?for=${encodeURIComponent("กะเพราหมูสับ")}`);
  assert.ok(names.suggest.includes("หมูบด"));
  assert.equal(JSON.stringify(names.groups).includes('"หมูสับ"'), false);
  await call("POST", "/ingredients", { names: ["ไข่ดาว"], set_item: "m-s1" });
  assert.deepEqual(await item("m-s1"), ["ไข่ดาว"]);
  await call("POST", "/ingredients", { names: [], set_item: "m-s1" });
  assert.deepEqual(await item("m-s1"), []);
  assert.equal((await call("GET", "/menu")).ingredients.length, 3);
});

test("เพิ่มหลายอย่างเข้าหลายเมนู · ร้านอื่นไม่โดน · เกินจำนวนไม่บันทึกอะไร", async () => {
  await call("POST", "/ingredients", { names: ["ไข่ไก่", "ข้าวสวย"], item_ids: ["m2", "m-s1", "m-s2"] });
  await call("POST", "/ingredients", { names: ["ไข่", "หมูชิ้น"], item_ids: ["m2"] });
  assert.deepEqual(await item("m2"), ["ไข่ไก่", "ข้าวสวย", "หมูชิ้น"]);
  assert.equal((raw.prepare("SELECT ingredients FROM menu_items WHERE id = 'm-s2'").get() as any).ingredients, "[]");
  await call("POST", "/ingredients", { names: ["ก"], set_item: "m-s2" }, 404);
  await call("POST", "/ingredients", { names: Array.from({ length: 9 }, (_, i) => `ของ${i}`), set_item: "m2" }, 400);
  await call("POST", "/ingredients", { names: Array.from({ length: 58 }, (_, i) => `ของ${i}`) }, 400);
  await call("POST", "/ingredients", { names: [] }, 400);
  assert.equal((await call("GET", "/menu")).ingredients.length, 3);
});

test("ฟอร์มเมนูหน้าเดียว: เพิ่มและแก้พร้อมวัตถุดิบ ตัวเลือก และปิดขายไว้ก่อน", async () => {
  const json = { name: "ข้าวหมูกรอบ", price: 6000, description: "กรอบ", options: [], ingredient_names: ["หมูกรอบ", "ข้าวสวย"], available: false };
  const { id } = await call("POST", "/menu/items", json);
  assert.deepEqual(await item(id), ["หมูกรอบ", "ข้าวสวย"]);
  const row = (await call("GET", "/menu")).items.find((x: any) => x.id === id);
  assert.deepEqual([row.available, row.description], [0, "กรอบ"]);
  await call("PATCH", `/menu/items/${id}`, { name: "ข้าวหมูแดง", ingredient_names: ["หมูแดง"], available: true });
  assert.deepEqual(await item(id), ["หมูแดง"]);
  // แอปรุ่นเก่าไม่ส่งวัตถุดิบมา = ของเดิมอยู่ครบ
  await call("PATCH", `/menu/items/${id}`, { price: 7000 });
  assert.deepEqual(await item(id), ["หมูแดง"]);
  await call("POST", "/menu/items", { name: "ก", price: 100, ingredient_names: Array.from({ length: 9 }, (_, i) => `ข${i}`) }, 400);
  assert.equal((raw.prepare("SELECT available FROM menu_items WHERE name = 'ข้าวผัดหมู'").get() as any).available, 1);
});
