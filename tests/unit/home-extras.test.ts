/** หน้าต่างตอนเปิดแอป แถบปักหมุด ชุดการ์ด และลบรูปเก่า (#313) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp } from "./helpers/app.ts";
import { endPopup, inkOn, notePopup, okTarget, openIn, pickPopup, targetPath, type Popup } from "../../shared/home-extras.ts";
import { sweepImages } from "../../worker/services/stale-images.ts";

/** หัวไฟล์ PNG ที่บอกขนาดจริง */
let n = 0;
function sized(w: number, h: number) {
  const b = new Uint8Array(40);
  b.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const v = new DataView(b.buffer);
  v.setUint32(16, w);
  v.setUint32(20, h);
  b[39] = ++n;
  const f = new FormData();
  f.append("file", new File([b], "a.png", { type: "image/png" }));
  return f;
}
const DAY = 86400;
const now = () => Math.floor(Date.now() / 1000);

test("เลือกหน้าต่าง: ข่าวก่อนโปรก่อนโฆษณา · วันละอัน · ครั้งเดียวไม่ขึ้นซ้ำ · กดแล้วหรือไม่ให้แสดงอีกไม่กลับมา", () => {
  const p = (id: string, kind: string, often = "once") =>
    ({ id, kind, often, layout: "card", image_url: null, title: id, body: "", cta: "", target: "" }) as Popup;
  const list = [p("ad", "ad"), p("ours", "ours", "daily"), p("news", "news"), p("later", "someday")];
  let log = {};
  const see = (day: string) => {
    const x = pickPopup(list, log, day);
    if (x) log = notePopup(log, x.id, day);
    return x?.id ?? null;
  };
  assert.deepEqual([see("1"), see("1"), see("2"), see("3")], ["news", null, "ours", "ours"], "แบบวันละครั้งขึ้นจนกว่าจะกด");
  log = endPopup(log, "ours");
  assert.deepEqual([see("4"), see("5")], ["ad", null], "ชนิดที่ไม่รู้จักข้ามไป");
});

test("สีตัวหนังสือบนพื้น ปลายทาง และร้านที่เหลือน้อย", () => {
  assert.deepEqual(["#FFFFFF", "#F6C945", "#1C1917", "#14532D"].map(inkOn), ["#111111", "#111111", "#FFFFFF", "#FFFFFF"]);
  assert.equal(targetPath("shop:a/b"), "/s/a%2Fb");
  assert.ok(okTarget("") && okTarget("codes") && !okTarget("tokens") && !okTarget("https://x.test") && !okTarget("shop:"));
  const shops = [1, 2, 3].map((i) => ({ id: `s${i}`, is_open: i < 3 }));
  assert.deepEqual(
    openIn({ shop_ids: ["s2", "x", "s1"] }, shops).map((s) => s.id),
    ["s2", "s1"]
  );
  assert.deepEqual(openIn({ shop_ids: ["s3", "s1"] }, shops), [], "เหลือร้านเดียว = ซ่อนทั้งชุด");
});

test("หน้าต่าง: ปิดสวิตช์ไว้ก่อน · รูปต้องตรงขนาด · มีออเดอร์ค้างไม่ขึ้น · ประกาศด่วนเหลือแต่ข่าว · นับคนละครั้ง", async () => {
  const a = await makeApp();
  const E = "/admin/home-extras";
  await a.refuse(403, ["customer", "owner"], "GET", `${E}/popups`);
  assert.equal((await a.expect(200, "admin", "GET", `${E}/popups`)).on, false);
  await a.expect(400, "admin", "POST", `${E}/image?use=popup`, sized(1080, 800));
  const { key } = await a.expect(200, "admin", "POST", `${E}/image?use=popup`, sized(1080, 810));
  const base = { kind: "ours", title: "เก็บโค้ด", body: "x", cta: "เก็บ", target: "codes", status: "on", image_key: key, often: "daily" };
  await a.expect(400, "admin", "PUT", `${E}/popups/new`, { ...base, image_key: null });
  await a.expect(400, "admin", "PUT", `${E}/popups/new`, { ...base, target: "tokens" });
  await a.expect(400, "admin", "PUT", `${E}/popups/new`, { ...base, kind: "ad" });
  await a.expect(200, "admin", "PUT", `${E}/popups/new`, { ...base, title: "", status: "draft" });
  const { id } = await a.expect(200, "admin", "PUT", `${E}/popups/new`, base);
  const ad = await a.expect(200, "admin", "PUT", `${E}/popups/new`, { ...base, kind: "ad", shop_id: "s1", audience: "new" });
  await a.expect(200, "admin", "PUT", `${E}/popups/new`, { ...base, kind: "news", image_key: null, title: "ข่าว", starts_at: now() + DAY });
  const seen = async (who: "customer" | "guest" = "customer") =>
    (await a.expect(200, who, "GET", "/home/popups")).popups.map((p: any) => `${p.kind}:${p.target}`).sort();
  assert.deepEqual(await seen(), [], "สวิตช์ยังปิดอยู่");
  await a.expect(200, "admin", "PUT", `${E}/popups/switch`, { on: true });
  assert.deepEqual(await seen("guest"), ["ad:shop:s1", "ours:codes"], "ร่างและที่ตั้งเวลาไว้ไม่ขึ้น");
  a.order({ status: "completed" });
  assert.deepEqual(await seen(), ["ours:codes"], "เคยสั่งแล้วไม่เห็นอันของคนที่ยังไม่เคยสั่ง");
  const o = a.order({ status: "preparing" });
  assert.deepEqual(await seen(), []);
  a.run("UPDATE orders SET status = 'completed' WHERE id = ?", o);
  await a.expect(200, "admin", "PUT", `${E}/pin`, { app: "customer", on: true, level: "urgent", title: "ระบบจ่ายเงินมีปัญหา" });
  assert.deepEqual(await seen(), [], "ประกาศด่วนเปิดอยู่: โปรและโฆษณาไม่ขึ้น");
  for (const tap of [false, false, true, false]) await a.expect(204, "customer", "POST", "/home/seen", { id, tap });
  await a.expect(204, "other", "POST", "/home/seen", { id });
  await a.expect(204, "other", "POST", "/home/seen", { id: "nope" });
  await a.refuse(400, ["other", "guest"], "POST", "/home/seen", { id: 5 });
  const row = (await a.expect(200, "admin", "GET", `${E}/popups`)).popups.find((p: any) => p.id === id);
  assert.deepEqual([row.seen, row.tapped], [2, 1]);
  assert.equal(a.one("SELECT COUNT(*) AS n FROM home_seen").n, 2);
  await a.expect(409, "admin", "DELETE", `${E}/popups/${ad.id}`);
  await a.expect(200, "admin", "POST", `${E}/popups/${ad.id}/stop`);
  await a.expect(200, "admin", "DELETE", `${E}/popups/${ad.id}`);
});

test("แถบปักหมุด: แยกแอปลูกค้ากับแอปร้าน · แอปร้านไม่มีปลายทาง · หมดเวลาแล้วหายเอง ข้อความยังเก็บไว้", async () => {
  const a = await makeApp();
  const P = "/admin/home-extras/pin";
  const put = (json: object, status = 200) => a.expect(status, "admin", "PUT", P, { level: "warn", title: "ฝนตก", body: "ส่งช้า", on: true, ...json });
  const live = async () => [
    (await a.expect(200, "guest", "GET", "/home/extras?x=" + Math.random())).pin,
    (await a.expect(200, "guest", "GET", "/status?app=shop")).pin,
  ];
  assert.deepEqual(await live(), [null, null]);
  await put({ app: "both", title: " " }, 400);
  await put({ app: "both", level: "boom" }, 400);
  await put({ app: "nobody" }, 400);
  await put({ app: "both", target: "spin", until: now() + 3600 });
  const [c, s] = await live();
  assert.deepEqual([c.title, c.target, s.title, s.target], ["ฝนตก", "spin", "ฝนตก", ""]);
  assert.equal((await a.expect(200, "guest", "GET", "/status")).pin, undefined);
  a.run("UPDATE platform_settings SET value = json_set(value, '$.until', 5) WHERE key = 'pin_shop'");
  assert.equal((await live())[1], null);
  await put({ app: "customer", on: false });
  const saved = await a.expect(200, "admin", "GET", P);
  assert.deepEqual([(await live())[0], saved.customer.title], [null, "ฝนตก"]);
});

test("ชุดการ์ด: เงื่อนไขหรือเลือกเอง · เรียงและย้ายตำแหน่ง · หน้าเฉพาะ · หมดเวลาแล้วหาย", async () => {
  const a = await makeApp();
  const G = "/admin/home-extras/groups";
  const base = { kind: "shops", title: "ส่งฟรี", sub: "", color: "#abcdef", page: "home", spot: "banner", status: "on" };
  const live = async () => (await a.expect(200, "guest", "GET", "/home/extras?x=" + Math.random())).groups;
  await a.expect(400, "admin", "PUT", `${G}/new`, { ...base, shop_ids: ["s1"] });
  await a.expect(400, "admin", "PUT", `${G}/new`, { ...base, rule: "free", cover: "left" });
  await a.expect(400, "admin", "PUT", `${G}/new`, { ...base, kind: "tiles", tiles: [{ title: "x", target: "group:free" }] });
  a.run(
    "UPDATE shops SET delivery_config = json_set(delivery_config, '$.fee_tiers', json('[{\"up_to_km\":3,\"fee\":0}]')), accept_delivery = 1 WHERE id = 's2'"
  );
  a.run("UPDATE shops SET delivery_config = json_set(delivery_config, '$.fee_tiers', json('[{\"up_to_km\":3,\"fee\":1000}]')) WHERE id = 's1'");
  const one = await a.expect(200, "admin", "PUT", `${G}/new`, { ...base, rule: "free" });
  const two = await a.expect(200, "admin", "PUT", `${G}/new`, { ...base, title: "เลือกเอง", shop_ids: ["s2", "s1", "s2", "gone"], paid: true });
  const tiles = await a.expect(200, "admin", "PUT", `${G}/new`, {
    ...base,
    kind: "tiles",
    title: "ทางลัด",
    spot: "cats",
    tiles: [
      { title: "ร้านส่งฟรี", icon: "truck", target: "group:free" },
      { title: "เปิดใหม่", icon: "zzz", target: "group:new" },
      { title: "เสีย", target: "tokens" },
    ],
  });
  const got = await live();
  assert.deepEqual(
    got.map((g: any) => [g.title, g.spot, g.shop_ids, g.ad, g.tag]),
    [
      ["ส่งฟรี", "banner", ["s2"], false, "ส่งฟรี"],
      ["เลือกเอง", "banner", ["s2", "s1"], true, null],
      ["ทางลัด", "cats", [], false, null],
    ]
  );
  assert.deepEqual(
    got[2].tiles.map((x: any) => x.icon),
    ["truck", "star"]
  );
  assert.equal(got[0].color, "#ABCDEF");
  const move = async (id: string, up: boolean) =>
    (await a.expect(200, "admin", "POST", `${G}/${id}/move`, { up })).groups.map((g: any) => `${g.title}@${g.spot}`);
  assert.deepEqual(
    (await move(two.id, true)).filter((x: string) => x.endsWith("banner")),
    ["เลือกเอง@banner", "ส่งฟรี@banner"]
  );
  assert.ok((await move(two.id, true)).includes("เลือกเอง@cats"), "สุดจุดแล้วเลื่อนขึ้น = ไปจุดก่อนหน้า");
  assert.equal((await a.expect(200, "guest", "GET", "/home/groups/free")).group.title, "ร้านส่งฟรี");
  assert.equal((await a.expect(200, "guest", "GET", `/home/groups/${one.id}`)).group.title, "ส่งฟรี");
  await a.expect(404, "guest", "GET", `/home/groups/${tiles.id}`);
  a.run("UPDATE home_groups SET starts_at = 1, ends_at = 2 WHERE id = ?", two.id);
  assert.equal((await live()).length, 2);
  await a.expect(404, "guest", "GET", `/home/groups/${two.id}`);
});

test("ลบรูปเก่า: ไม่มีใครใช้ครบ 7 วันติดกันจึงลบ · กลับมาใช้ = นับใหม่ · อ่านไม่ครบไม่ลบอะไรเลย", async () => {
  const a = await makeApp();
  const files = new Set([
    "images/menu/s1/used.webp",
    "images/menu/s1/used-sm.webp",
    "images/home/old.png",
    "images/home/old-sm.webp",
    "images/posts/back.png",
    "chat/o1/x.webp",
  ]);
  let broken = false;
  const env: any = {
    DB: a.env.DB,
    SLIPS: {
      list: async ({ prefix, cursor }: { prefix: string; cursor?: string }) => {
        if (broken && cursor) throw new Error("R2 ล่ม");
        const all = [...files].filter((k) => k.startsWith(prefix));
        const half = cursor ? all.slice(2) : all.slice(0, 2);
        return { objects: half.map((key) => ({ key })), truncated: !cursor, cursor: cursor ? undefined : "2" };
      },
      delete: async (k: string) => void files.delete(k),
    },
  };
  const t = now();
  await assert.rejects(sweepImages(env, t), /ไม่ลบอะไร/, "ไม่พบรูปที่ใช้เลย = ผิดปกติ");
  a.run("UPDATE shops SET image_key = 'images/menu/s1/used.webp' WHERE id = 's1'");
  assert.deepEqual([(await sweepImages(env, t)).deleted, files.size], [0, 6]);
  a.run("UPDATE shops SET description = 'ดู /api/img/images/posts/back.png' WHERE id = 's2'");
  await sweepImages(env, t + 3 * DAY);
  a.run("UPDATE shops SET description = '' WHERE id = 's2'");
  await sweepImages(env, t + 4 * DAY);
  broken = true;
  await assert.rejects(sweepImages(env, t + 7 * DAY));
  assert.equal(files.size, 6);
  broken = false;
  const r = await sweepImages(env, t + 7 * DAY);
  assert.deepEqual([...files].sort(), ["chat/o1/x.webp", "images/menu/s1/used-sm.webp", "images/menu/s1/used.webp", "images/posts/back.png"]);
  assert.deepEqual([r.deleted, r.waiting], [2, 1]);
  assert.equal((await a.expect(200, "admin", "GET", "/admin/image-sweep")).sweep.all, 2);
});
