import { test } from "node:test";
import assert from "node:assert/strict";
import { askFor, cleanQuery, searchPlaces, toPlaces } from "../../worker/services/places.ts";

const feature = (name: string | undefined, lng: unknown, lat: unknown, more: Record<string, unknown> = {}) => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [lng, lat] },
  properties: { ...(name ? { name } : {}), ...more },
});

test("คำค้น: ตัดช่องว่าง สั้นกว่า 2 ตัวไม่ค้น ยาวเกินตัดทิ้ง", () => {
  assert.equal(cleanQuery("  หอพัก   นักศึกษา "), "หอพัก นักศึกษา");
  assert.equal(cleanQuery("ห"), null);
  assert.equal(cleanQuery(5), null);
  assert.equal(cleanQuery("ก".repeat(200))?.length, 80);
});

test("คำตอบ: เอาเฉพาะที่มีชื่อและพิกัดจริง ที่ซ้ำกันเหลือที่เดียว ไม่เกิน 6 ที่", () => {
  const got = toPlaces({
    features: [
      feature("มจพ.", 100.5142, 13.8196, { street: "ถนนประชาราษฎร์ 1", district: "วงศ์สว่าง", city: "กรุงเทพมหานคร" }),
      feature("มจพ.", 100.51421, 13.81961),
      feature(undefined, 100.51, 13.82, { housenumber: "81", street: "ซอยวงศ์สว่าง 11" }),
      feature(undefined, 100.51, 13.82),
      feature("พิกัดเสีย", "x", null),
      ...Array.from({ length: 9 }, (_, i) => feature(`หอ ${i}`, 100.5 + i / 100, 13.8)),
    ],
  });
  assert.equal(got.length, 6);
  assert.deepEqual(got[0], { name: "มจพ.", detail: "ถนนประชาราษฎร์ 1 · วงศ์สว่าง · กรุงเทพมหานคร", lat: 13.8196, lng: 100.5142 });
  assert.deepEqual(got[1], { name: "81 ซอยวงศ์สว่าง 11", detail: "", lat: 13.82, lng: 100.51 });
  assert.deepEqual(toPlaces(null), []);
  assert.deepEqual(toPlaces({ features: "x" }), []);
});

test("ส่งออกไปแค่คำค้น และคำเดิมไม่ถามซ้ำ", async () => {
  const urls: string[] = [];
  const get = (async (u: string, init: RequestInit) => {
    urls.push(u);
    assert.deepEqual(Object.keys(init.headers as object), ["Accept"]);
    return Response.json({ features: [feature("สถานีวงศ์สว่าง", 100.5269, 13.8299)] });
  }) as unknown as typeof fetch;
  assert.equal((await searchPlaces("วงศ์สว่าง", get))[0].name, "สถานีวงศ์สว่าง");
  await searchPlaces("วงศ์สว่าง", get);
  assert.equal(urls.length, 1);
  assert.deepEqual([...new URL(urls[0]).searchParams.keys()], ["q", "limit", "bbox", "lat", "lon", "zoom", "location_bias_scale"]);
  await assert.rejects(searchPlaces("ล่ม", (async () => new Response("", { status: 429 })) as unknown as typeof fetch));
});

test("ค้นหาสถานที่: ชื่อเรียก มจพ. ต้องไม่พาไปที่อื่น", () => {
  const uni = "มหาวิทยาลัยเทคโนโลยีพระจอมเกล้า";
  for (const q of ["มจพ", "มจพ.", "KMUTNB", "พระจอมเกล้าพระนครเหนือ", "มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าพระนครเหนือ"]) assert.equal(askFor(q), uni, q);
  assert.equal(askFor("หอพัก มจพ"), "หอพัก");
  assert.equal(askFor("อาคาร 81 มจพ."), "อาคาร 81");
  assert.equal(askFor("ตึก81 มจพ"), "อาคาร 81");
  assert.equal(askFor("พระจอมเกล้าธนบุรี"), "พระจอมเกล้าธนบุรี");
  assert.equal(askFor("วงศ์สว่าง"), "วงศ์สว่าง");
});
