/** ฐานสถานที่: ที่ที่ระบบเพิ่มเอง และหมุดที่เรียนรู้จากการส่งจริง (เจ้าของสั่ง 28 ธ.ค. 2569) */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { namesNear, spotName } from "../../shared/spot-name.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { forgetPins, knownPlace, learnPlaces, placeName, spots, typedPlace } from "../../worker/services/place-learn.ts";
import { entry, findCampus, nearIn, searchablePlaces, searchIn, type CampusPlace } from "../../worker/services/campus-places.ts";

const ADMIN = "https://kin-taew-nee-admin.kintaewnee.workers.dev";
const ctx = { waitUntil: (p: Promise<unknown>) => void p.catch(() => {}), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const T = Math.floor(Date.now() / 1000);
let raw: ReturnType<typeof makeD1>["raw"];
let env: any;
let no = 0;

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: "https://x", ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  for (const u of ["own", "a", "b", "c", "d", "adm"]) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)").run(u, `${u}@x.co`, u, u === "adm" ? "admin" : "customer", T);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, T + 86400 * 80);
  }
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', 'own', 'ร้าน', 'x', 'x', 'approved', ?)")
    .run(T);
  raw.exec("DELETE FROM place_candidates");
  raw.prepare("INSERT INTO platform_settings (key, value) VALUES ('place_pins_since', ?)").run(String(T - 86400 * 30));
});
const order = (u: string, note: string, lat: number, lng: number, over: { status?: string; at?: number } = {}) =>
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, queue_no, qr_payload, qr_expires_at, phone, delivery_note, delivery_lat, delivery_lng, created_at, updated_at)
       VALUES (?, ?, 's1', ?, 'delivery', ?, 100, 100, 1, 'x', 1, '0899999999', ?, ?, ?, ?, ?)`
    )
    .run(`o${++no}`, `C${no}`, u, over.status ?? "completed", note, lat, lng, over.at ?? T, over.at ?? T);
const call = async (path: string, method = "GET", json?: unknown, who = "adm") => {
  const r = await worker.fetch(
    new Request(`${ADMIN}/api/admin${path}`, {
      method,
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: ADMIN, "Content-Type": "application/json" },
      body: json ? JSON.stringify(json) : undefined,
    }) as any,
    env,
    ctx
  );
  return { status: r.status, body: (await r.json()) as any };
};
const auto = () => raw.prepare("SELECT * FROM place_candidates WHERE state = 'new'").all() as any[];

const search = async (q: string) => findCampus(q, await searchablePlaces(env));
const seed = (id: string, name: string) =>
  raw.prepare("INSERT INTO place_candidates (id, name, lat, lng, source, created_at) VALUES (?, ?, 13.82, 100.51, 'overture', ?)").run(id, name, T);

test("ชื่อสถานที่จากโน้ต: ตัดเลขห้อง เบอร์ ชื่อคน และวิธีส่ง · ไม่แน่ใจไม่เก็บ", () => {
  assert.equal(placeName("หอทดสอบเพลส ห้อง 305 โทร 0891234567"), "หอทดสอบเพลส");
  assert.equal(placeName("หอพัก ทดสอบ 0891234567"), "หอพัก ทดสอบ");
  assert.equal(placeName("ตึก 81 ชั้น 3"), "ตึก 81");
  assert.equal(placeName("อาคารทดสอบ คุณสมชาย"), "อาคารทดสอบ");
  assert.equal(placeName("ฝากไว้ที่หอ"), null);
  assert.equal(placeName("บ้านเลขที่ 12/3 ซอยทดสอบ"), null, "บ้านส่วนตัวไม่เก็บ");
});

test("เทียบกับสถานที่ที่มี: ตึก 4 ไม่ใช่ตึก 44", () => {
  const p = (id: string, name: string, aliases: string[] = []) => ({ id, name, aliases, detail: "", lat: 0, lng: 0 });
  const list = [p("4", "ตึก 4 มจพ."), p("44", "ตึก 44 มจพ.", ["อาคารประลองรวม"])];
  assert.equal(knownPlace("ตึก44 ชั้น 2", list)?.id, "44");
  assert.equal(knownPlace("ตึก 4 ห้องพัก", list)?.id, "4");
  assert.equal(knownPlace("หน้าอาคารประลองรวม", list)?.id, "44");
  assert.equal(knownPlace("ใต้ต้นไม้", list), null);
  const twins = [p("x", "หอสาขาเดียวกัน"), { ...p("y", "หอสาขาเดียวกัน"), lat: 1 }];
  assert.equal(knownPlace("หอสาขาเดียวกัน", twins, { lat: 0.99, lng: 0 })?.id, "y", "ชื่อซ้ำ = ที่ใกล้หมุดสุด");
});

test("รวมหมุด: ใช้จุดกลาง ตัดหมุดหลุด และแยกคนละที่", () => {
  const at = (n: number) => ({ lat: 13.82 + n, lng: 100.51 });
  const [one, ...none] = spots([at(0), at(0.0001), at(0.0002), at(0.01)]);
  assert.equal(none.length, 0);
  assert.equal(one.people, 3);
  assert.ok(Math.abs(one.lat - 13.8201) < 1e-9, "หมุดที่หลุดไป 1 กม. ไม่ดึงจุดกลาง");
  assert.equal(spots([at(0), at(0), at(0), at(0.01), at(0.01), at(0.01)]).length, 2);
  assert.equal(spots([at(0), at(0)]).length, 0);
});

test("ครบ 3 คนระบบเพิ่มเอง · คนเดิมสั่งซ้ำนับคนเดียว · ไม่มีตัวตนในตาราง", async () => {
  for (let i = 0; i < 5; i++) order("a", "หอทดสอบเพลส ห้อง 305", 13.8201, 100.5101);
  order("b", "หอทดสอบเพลส โทร 0899999999", 13.8202, 100.5101);
  order("d", "หอทดสอบเพลส", 13.8201, 100.5101, { status: "cancelled" });
  await learnPlaces(env, T);
  assert.equal(auto().length, 0, "มีแค่ 2 คน");
  const pins = raw.prepare("SELECT * FROM place_pins").all() as any[];
  assert.equal(pins.length, 2);
  // เวลาและแฮชมีเลขเหล่านี้โดยบังเอิญได้
  assert.doesNotMatch(
    JSON.stringify(pins, (k, v) => (k === "created_at" || k === "person" ? undefined : v)),
    /305|0899999999|"a"|"b"/
  );
  order("c", "หอ ทดสอบเพลส", 13.8203, 100.5101);
  await learnPlaces(env, T);
  await learnPlaces(env, T);
  assert.equal(auto().length, 1, "รันซ้ำไม่เพิ่มซ้ำ");
  assert.equal(auto()[0].people, 3);
  assert.equal(auto()[0].lat, 13.8202);
  const [found] = await search("หอทดสอบเพลส");
  assert.deepEqual([found.lat, found.detail], [13.8202, "500 ม. จาก มจพ."], "ค้นเจอทันที");
  await forgetPins(env, "a");
  assert.equal(raw.prepare("SELECT * FROM place_pins").all().length, 2, "ลบบัญชีแล้วหมุดของคนนั้นหาย");
});

test("ข้อมูลเปิด: ค้นเจอเลยพร้อมบอกว่าโดยประมาณ · 3 คนขยับแล้วหมุดเลื่อนเอง", async () => {
  seed("w1", "หอตัวอย่าง");
  assert.match((await search("หอตัวอย่าง"))[0].detail, /^หมุดโดยประมาณ/);
  for (const u of ["a", "b"]) order(u, "หอตัวอย่าง ห้อง 1", 13.825, 100.51);
  order("d", "หอตัวอย่าง", 13.82, 100.51);
  await learnPlaces(env, T);
  assert.equal((await search("หอตัวอย่าง"))[0].lat, 13.82, "2 คนยังไม่พอ");
  order("c", "หอตัวอย่าง", 13.825, 100.5101);
  await learnPlaces(env, T);
  const [p] = await search("หอตัวอย่าง");
  assert.equal(p.lat, 13.825);
  assert.doesNotMatch(p.detail, /โดยประมาณ/);
});

test("คนใช้ตามหมุดเดิมครบ 3 คน: เลิกบอกว่าโดยประมาณ หมุดไม่ขยับ", async () => {
  seed("w1", "หอตัวอย่าง");
  for (const u of ["a", "b", "c"]) order(u, "หอตัวอย่าง", 13.82, 100.51);
  await learnPlaces(env, T);
  const [p] = await search("หอตัวอย่าง");
  assert.equal(p.lat, 13.82);
  assert.doesNotMatch(p.detail, /โดยประมาณ/);
});

test("หมุดที่แอดมินใส่: ขยับเองได้ใกล้ ๆ ไม่กระโดดไปไกล · หมุดครบอายุลบ · ออเดอร์ก่อนเริ่มใช้ไม่นับ", async () => {
  const put = (id: string, name: string) =>
    raw.prepare("INSERT INTO places (id, name, aliases, detail, lat, lng, created_at) VALUES (?, ?, '', 'ซอย 1', 13.82, 100.51, ?)").run(id, name, T);
  put("p1", "หอใกล้กัน");
  put("p2", "หอไกลกัน");
  raw.prepare("INSERT INTO place_pins VALUES ('n:เก่า', 'x', 'เก่า', 1, 1, ?)").run(T - 181 * 86400);
  order("d", "หอใกล้กัน", 13.9, 100.6, { at: T - 86400 * 40 });
  for (const u of ["a", "b", "c"]) {
    order(u, "หอใกล้กัน ชั้น 2", 13.8205, 100.51);
    order(u, "หอไกลกัน", 13.85, 100.51);
  }
  await learnPlaces(env, T);
  assert.equal(raw.prepare("SELECT * FROM place_pins").all().length, 6);
  const at = Object.fromEntries((raw.prepare("SELECT id, lat FROM places").all() as any[]).map((r) => [r.id, r.lat]));
  assert.deepEqual(at, { p1: 13.8205, p2: 13.82 });
});

test("แอดมิน: ยืนยันใช้ id เดิม เอาออกแล้วค้นไม่เจอและไม่กลับมา ลูกค้าเข้าไม่ได้", async () => {
  seed("w1", "หอตัวอย่าง");
  seed("w2", "หอไม่มีจริง");
  assert.equal((await call("/places")).body.auto.length, 2);
  const ok = { auto_id: "w1", name: "หอตัวอย่าง", lat: 13.8201, lng: 100.51 };
  assert.deepEqual(await call("/places", "POST", ok), { status: 200, body: { id: "w1" } });
  assert.equal((await call("/places", "POST", ok)).status, 409);
  assert.equal((await call("/places/auto/w2/remove", "POST")).status, 200);
  assert.equal((await call("/places/auto/w2/remove", "POST")).status, 409);
  assert.equal((await search("หอไม่มีจริง")).length, 0);
  assert.equal((await search("หอตัวอย่าง"))[0].lat, 13.8201);
  for (const u of ["a", "b", "c"]) order(u, "หอไม่มีจริง", 13.82, 100.51);
  await learnPlaces(env, T);
  assert.equal((await search("หอไม่มีจริง")).length, 0);
  assert.equal((await call("/places", "GET", undefined, "a")).status, 403);
  assert.equal((await call("/places/auto/w2/remove", "POST", undefined, "a")).status, 403);
});

test("รายชื่อตั้งต้น: อยู่ในพื้นที่ ไม่ซ้ำในจุดเดียว ไม่มีเบอร์โทร และหอขึ้นก่อนร้าน", async () => {
  const db = makeD1();
  const rows = db.raw.prepare("SELECT name, detail, lat, lng, kind FROM place_candidates").all() as any[];
  assert.ok(rows.length > 90);
  for (const r of rows) assert.ok(r.name.length > 2 && r.lat > 13.79 && r.lat < 13.85 && r.lng > 100.48 && r.lng < 100.54, r.name);
  assert.equal(new Set(rows.map((r) => `${r.name}|${r.lat}|${r.lng}`)).size, rows.length);
  assert.equal(rows.filter((r) => /\d{9}|www\.|https?:/.test(r.name.replace(/[ -]/g, ""))).length, 0);
  if (!process.env.SPLIT_DB) return; // ชุดใหญ่อยู่ในฐานสถานที่เท่านั้น
  assert.ok(rows.length > 2500);
  const t0 = performance.now();
  const index = await searchablePlaces({ DB: db.d1 } as any);
  assert.equal(findCampus("เกศรา", index)[0].name, "หอพัก เกศราอพาร์ทเมนท์");
  assert.match(findCampus("หอพัก", index)[0].name, /หอพัก/);
  assert.ok(performance.now() - t0 < 1500);
});

test("ผลค้นหา: ตรงทั้งคำมาก่อน แล้วหอก่อนร้าน แล้วที่ใกล้กว่า · โน้ตไม่ขยับหมุดร้าน", async () => {
  const add = (id: string, name: string, lat: number, kind: string) =>
    raw
      .prepare("INSERT INTO place_candidates (id, name, lat, lng, source, kind, created_at) VALUES (?, ?, ?, 100.51, 'overture', ?, ?)")
      .run(id, name, lat, kind, T);
  add("a", "ทดสอบคาเฟ่", 13.82, "spot");
  add("b", "ทดสอบเพลส", 13.83, "home");
  add("c", "ทดสอบคาเฟ่ สาขาไกล", 13.84, "spot");
  assert.deepEqual(
    (await search("ทดสอบ")).map((p) => p.name),
    ["ทดสอบเพลส", "ทดสอบคาเฟ่", "ทดสอบคาเฟ่ สาขาไกล"]
  );
  assert.equal((await search("ทดสอบคาเฟ่"))[0].name, "ทดสอบคาเฟ่");
  for (const u of ["a", "b", "c"]) order(u, "หน้าทดสอบคาเฟ่", 13.8215, 100.51);
  await learnPlaces(env, T);
  assert.equal((await search("ทดสอบคาเฟ่"))[0].lat, 13.82);
});

const entries = (l: CampusPlace[]) => l.map(entry);
const at = (name: string, lat: number, over: Record<string, unknown> = {}) => ({
  id: name,
  name,
  aliases: [] as string[],
  detail: "",
  lat,
  lng: 100.5145,
  people: 0,
  ...over,
});

test("ค้นหา: คำพ้อง ไทยกับอังกฤษ เสียงเดียวกัน ลืมเปลี่ยนแป้น พิมพ์ผิด · เลขต้องตรง", () => {
  const list = [at("ตึก 81 มจพ.", 13.821), at("ตึก 8 มจพ.", 13.822), at("หอพักสวนพุด", 13.8214), at("สุนทรีย์ แมนชั่น", 13.825), at("เกศราอพาร์ทเมนท์", 13.826)];
  const top = (q: string) => findCampus(q, list)[0]?.name;
  for (const q of ["ตึก81", "อาคาร 81", "building 81", "หน้าตึก 81", "ตึก ๘๑"]) assert.equal(top(q), "ตึก 81 มจพ.", q);
  assert.equal(top("ตึก 8"), "ตึก 8 มจพ.");
  for (const q of ["สวนพุด", "หอสวนพุด", "หอพักสวนพุธ", "l;ord6f"]) assert.equal(top(q), "หอพักสวนพุด", q);
  for (const q of ["หอสุนทรีย์", "สุนทรี mansion"]) assert.equal(top(q), "สุนทรีย์ แมนชั่น", q);
  assert.equal(top("เกศรา อพาร์ตเมนต์"), "เกศราอพาร์ทเมนท์");
  assert.equal(top("ไม่มีที่นี่แน่นอน"), undefined);
});

test("ค้นหารวมกับแผนที่กลาง: ของใกล้ก่อนสาขาไกล · ที่เดียวกันไม่ซ้ำ · บอกระยะเมื่อชื่อซ้ำ", () => {
  const index = searchIn("เซเว่น", [], []);
  assert.deepEqual(index, []);
  const far = { name: "เซเว่น", detail: "ดุสิต", lat: 13.77, lng: 100.51 };
  const seven = at("7-Eleven", 13.8228, { kind: "spot", detail: "ร้านสะดวกซื้อ" });
  const got = searchIn("เซเว่น", entries([seven]), [far, { name: "เซเว่น อีเลฟเว่น", detail: "", lat: 13.82281, lng: 100.5145 }]);
  assert.equal(got.length, 2);
  assert.ok(got[0].lat > 13.82, "สาขาใกล้มาก่อน");
  assert.equal(got[1].detail, "ดุสิต");
  assert.match(searchIn("เซเว่น", entries([seven]))[0].detail, /ร้านสะดวกซื้อ · 350 ม\. จาก มจพ\./);
});

test("ลากหมุด: ขึ้นชื่อหอตรงนั้น · สองหอชิดกันให้เลือกเอง · ร้านไม่เติมให้เอง", () => {
  const list = entries([at("หอเอ", 13.82), at("หอบี", 13.8206), at("หอซี", 13.82065), at("ร้านกาแฟ", 13.83, { kind: "spot" })]);
  const near = (lat: number) => nearIn({ lat, lng: 100.5145 }, list);
  assert.equal(near(13.8201).auto, "หอเอ");
  assert.equal(near(13.82062).auto, null, "ชิดกันเกินไป");
  assert.deepEqual(new Set(near(13.82062).list.map((p) => p.name)), new Set(["หอบี", "หอซี", "หอเอ"]));
  assert.deepEqual([near(13.83).auto, near(13.83).list.map((p) => p.name)], [null, ["ร้านกาแฟ"]]);
  assert.deepEqual(near(13.84), { auto: null, list: [] });
});

test("ชื่อที่ลูกค้าพิมพ์เองเก็บไปใช้ได้ · ชื่อกว้าง ๆ บ้านส่วนตัว และชื่อที่ระบบเติมจากหมุดไม่เก็บ", async () => {
  assert.equal(typedPlace("เดอะ วิลล่า 9 · ห้อง 305"), "เดอะ วิลล่า 9");
  for (const x of ["บ้าน", "หอพัก", "บ้านเลขที่ 12", "99/1", "0891234567", "ออฟฟิศ · ชั้น 2"]) assert.equal(typedPlace(x), null, x);
  const typed = (by: string) => {
    for (const u of ["a", "b", "c"]) order(u, "เดอะ วิลล่า · ห้อง 305", 13.8201, 100.5101);
    raw.prepare("UPDATE orders SET place_by = ?").run(by);
  };
  typed("near");
  await learnPlaces(env, T);
  assert.equal(raw.prepare("SELECT * FROM place_pins").all().length, 0);
  typed("typed");
  await learnPlaces(env, T);
  assert.deepEqual(
    auto().map((r) => r.name),
    ["เดอะ วิลล่า"]
  );
  assert.equal((await search("วิลล่า"))[0].name, "เดอะ วิลล่า");
});

test("สั่งจาก: ที่อยู่ที่บันทึกมาก่อนชื่อหอ · ไกลหน่อยขึ้นว่าใกล้ · ไม่มีใกล้ ๆ ไม่เดา", () => {
  const here = { lat: 13.82, lng: 100.51 };
  const names: [string, number, number][] = [
    ["หอเอ", 13.8201, 100.51],
    ["หอบี", 13.8205, 100.51],
  ];
  const mine = { label: "หอเรา", lat: 13.8205, lng: 100.51 };
  assert.deepEqual(spotName(here, [mine], names), { name: "หอเรา", far: false, saved: mine, place: "หอเอ", near: ["หอเอ", "หอบี"] });
  assert.equal(spotName(here, [{ ...mine, lat: 13.9 }], names).name, "หอเอ");
  assert.deepEqual([spotName(here, [], [names[1]]).name, spotName(here, [], [names[1]]).far], ["หอบี", true]);
  assert.equal(spotName({ lat: 13.9, lng: 100.6 }, [], names).name, null);
});

test("ปักหมุดเอง: ชื่อใกล้หมุดเรียงใกล้สุดก่อน พร้อมระยะ ไม่ซ้ำ ไม่เกิน 150 ม.", () => {
  const here = { lat: 13.82, lng: 100.51 };
  const names: [string, number, number][] = [
    ["หอบี", 13.8205, 100.51],
    ["หอเอ", 13.8201, 100.51],
    ["หอเอ", 13.8203, 100.51],
    ["ไกล", 13.8215, 100.51],
  ];
  assert.deepEqual(namesNear(here, names), [
    { name: "หอเอ", m: 11 },
    { name: "หอบี", m: 56 },
  ]);
  assert.deepEqual(namesNear({ lat: 13.9, lng: 100.6 }, names), []);
});
