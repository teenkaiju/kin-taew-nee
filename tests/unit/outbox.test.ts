// กล่องรอส่งของแชท: ไม่หาย ไม่ซ้ำ ไม่สลับลำดับ (src/lib/outbox-core.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { createOutbox, GIVE_UP_MS, type OutItem } from "../../src/lib/outbox-core.ts";

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
/** เครือข่ายจำลอง: คืนผลตามที่สั่งทีละครั้ง แล้วสำเร็จตลอด */
function world(script: (Error | "ok")[] = [], disk: Record<string, OutItem[]> = {}) {
  const w = { online: true, now: 1_000_000_000_000, disk, got: [] as { path: string; key: string; body: string; tries: number }[], inFlight: 0, most: 0 };
  const make = () =>
    createOutbox({
      post: async (path, it) => {
        w.inFlight++;
        w.most = Math.max(w.most, w.inFlight);
        await tick(Math.random() * 4);
        w.inFlight--;
        w.got.push({ path, key: it.key, body: it.body, tries: it.tries });
        const next = script.shift() ?? "ok";
        if (next !== "ok") throw next;
        return { id: `id-${it.key}`, created_at: 1 };
      },
      verdict: (e) => ((e as Error).message === "refused" ? { retry: false, error: "ไม่รับ" } : { retry: true }),
      idOf: async (_p, it) => `id-${it.key}`,
      online: () => w.online,
      now: () => w.now,
      load: () => structuredClone(w.disk),
      store: (all) => void (w.disk = structuredClone(all)),
      backoff: () => 2,
    });
  return { w, make, box: make() };
}
const net = () => new Error("net");

test("ส่งทีละข้อความตามลำดับที่กด แม้บางครั้งเน็ตสะดุด และใช้รหัสเดิมทุกครั้งที่ลองใหม่", async () => {
  const { w, box } = world(["ok", net(), net(), "ok", net()]);
  const sent: string[] = [];
  box.watch("/r", (m) => m && sent.push(m.body));
  for (const n of ["1", "2", "3", "4"]) box.push("/r", { key: `k${n}`, body: n });
  await tick(120);
  assert.deepEqual(sent, ["1", "2", "3", "4"]);
  assert.equal(w.most, 1, "ไม่ส่งพร้อมกัน");
  assert.deepEqual(
    w.got.filter((x) => x.body === "2").map((x) => [x.key, x.tries]),
    [
      ["k2", 1],
      ["k2", 2],
      ["k2", 3],
    ]
  );
  assert.deepEqual(box.items("/r"), []);
  assert.deepEqual(w.disk, {});
});

test("ออฟไลน์: ข้อความรอในเครื่อง เปิดเว็บใหม่แล้วส่งต่อครบ", async () => {
  const { w, make, box } = world();
  w.online = false;
  box.push("/a", { key: "a1", body: "หนึ่ง" });
  box.push("/a", { key: "a2", body: "สอง" });
  box.push("/b", { key: "b1", body: "ห้องอื่น" });
  await tick();
  assert.equal(w.got.length, 0);
  assert.deepEqual(
    box.items("/a").map((x) => x.state),
    ["queued", "queued"]
  );
  // ปิดเว็บแล้วเปิดใหม่
  w.online = true;
  const again = make();
  await again.resume();
  await tick(40);
  assert.deepEqual(
    w.got.filter((x) => x.path === "/a").map((x) => x.body),
    ["หนึ่ง", "สอง"]
  );
  assert.equal(w.got.filter((x) => x.path === "/b").length, 1);
  assert.deepEqual(w.disk, {});
});

test("เซิร์ฟเวอร์ไม่รับ: บอกเหตุผล ไม่ลองซ้ำเอง และไม่ขวางข้อความถัดไป", async () => {
  const { w, box } = world([new Error("refused")]);
  box.push("/r", { key: "x", body: "ไม่ผ่าน" });
  box.push("/r", { key: "y", body: "ผ่าน" });
  await tick(40);
  assert.deepEqual(
    box.items("/r").map((x) => [x.key, x.state, x.error]),
    [["x", "failed", "ไม่รับ"]]
  );
  assert.deepEqual(
    w.got.map((x) => x.key),
    ["x", "y"]
  );
  box.drop("/r", "x");
  assert.deepEqual(w.disk, {});
});

test("ค้างเกิน 10 นาที: ไม่ส่งเอง ให้คนกดส่งใหม่", async () => {
  const { w, make, box } = world();
  w.online = false;
  box.push("/r", { key: "old", body: "ถึงหน้าร้านแล้ว" });
  w.now += GIVE_UP_MS + 1000;
  w.online = true;
  const again = make();
  await again.resume();
  await tick(20);
  assert.equal(w.got.length, 0);
  assert.equal(again.items("/r")[0].state, "failed");
  await again.retry("/r", "old");
  assert.equal(w.got.length, 1);
  assert.deepEqual(again.items("/r"), []);
});

test("เปลี่ยนบัญชี: ข้อความรอส่งของคนก่อนหายหมด ไม่ส่งในชื่อคนใหม่", async () => {
  const { w, make, box } = world();
  w.online = false;
  box.push("/r", { key: "k", body: "ของคนแรก" });
  box.clear();
  w.online = true;
  await box.resume();
  await make().resume();
  await tick(20);
  assert.equal(w.got.length, 0);
  assert.deepEqual(w.disk, {});
});

test("รูปไม่เก็บลงเครื่อง", async () => {
  const { w, box } = world();
  w.online = false;
  box.push("/r", { key: "p", body: "รูปภาพ", file: new File(["x"], "a.jpg") });
  assert.deepEqual(w.disk, {});
  assert.equal(box.items("/r").length, 1);
});
