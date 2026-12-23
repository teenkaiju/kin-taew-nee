/** /api/shop/*: ร้านโหลดมาพร้อม session ในรอบเดียว · ต้องไม่ใช้ข้อมูลเก่าหลังแก้ และไม่หลุดสิทธิ์พนักงาน */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";

const ORIGIN = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
let sent: string[] = [];

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  const d1 = db.d1;
  sent = [];
  env = {
    DB: {
      prepare: (q: string) => (sent.push(q), d1.prepare(q)),
      batch: (l: D1PreparedStatement[]) => d1.batch(l),
    },
    APP_URL: ORIGIN,
    ADMIN_EMAILS: "",
    DEV_LOGIN: "false",
  };
  const t = Math.floor(Date.now() / 1000);
  for (const u of ["own", "front", "bike", "none"]) {
    raw.prepare("INSERT INTO users (id, email, name, created_at) VALUES (?, ?, ?, ?)").run(u, `${u}@x.co`, u, t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 89 * 86400);
  }
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1','own','ร้านเอ','0812345678','เจ้าของ','approved',?)"
    )
    .run(t);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('a','s1','front','front',?), ('b','s1','bike','delivery',?)").run(t, t);
});

async function call(who: string, method: string, path: string, body?: unknown) {
  const res = await worker.fetch(
    new Request(`${ORIGIN}/api${path}`, {
      method,
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: ORIGIN, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as never,
    env as never,
    ctx
  );
  return { status: res.status, json: (await res.json()) as Record<string, any> };
}

test("เจ้าของ: GET /shop ไม่ถามแถวร้านซ้ำ และแก้แล้วได้ค่าใหม่ทันที", async () => {
  const r = await call("own", "GET", "/shop");
  assert.equal(r.json.role, "owner");
  assert.equal(r.json.shop.promptpay_id, "0812345678");
  assert.equal(r.json.shop._user, undefined);
  assert.equal(sent.filter((q) => /FROM shops WHERE owner_id = \? ORDER BY/.test(q)).length, 0);
  const p = await call("own", "PATCH", "/shop", { name: "ร้านบี" });
  assert.equal(p.json.shop.name, "ร้านบี");
});

test("พนักงานไม่เห็นพร้อมเพย์ และสิทธิ์ตามบทบาทเหมือนเดิม", async () => {
  const r = await call("front", "GET", "/shop");
  assert.equal(r.json.role, "front");
  assert.equal(r.json.shop.name, "ร้านเอ");
  assert.ok(!r.json.shop.promptpay_id && !r.json.shop.promptpay_name);
  assert.equal((await call("front", "PATCH", "/shop", { name: "x" })).status, 403);
  assert.equal((await call("bike", "GET", "/shop/orders")).status, 403);
});

test("ออกจากร้านหรือบัญชีถูกระงับ: ใช้ร้านที่โหลดมาไม่ได้", async () => {
  raw.prepare("UPDATE shop_staff SET removed_at = 1 WHERE user_id = 'front'").run();
  assert.equal((await call("front", "GET", "/shop")).json.shop, null);
  assert.equal((await call("none", "GET", "/shop")).json.shop, null);
  raw.prepare("UPDATE users SET suspended_at = 1 WHERE id = 'own'").run();
  assert.equal((await call("own", "GET", "/shop")).status, 401);
});

test("สถานะร้าน: ปิดชั่วคราวต้องกดเปิดเอง · ปิดร้านตามเวลาที่ตั้งไว้ · แอปรุ่นเก่ายังใช้ได้", async () => {
  const set = async (b: object) => (await call("own", "PATCH", "/shop", b)).json.shop;
  assert.equal((await set({ open_state: "open" })).open_state, "open");
  assert.equal((await set({ is_open: false })).open_state, "paused");
  assert.equal((await set({ is_open: true })).open_state, "open");
  const c = await set({ open_state: "closed" });
  assert.deepEqual([c.open_state, c.is_open, c.opens_at], ["closed", 0, null]);
  assert.equal((await call("own", "PATCH", "/shop", { open_state: "x" })).status, 400);
  assert.equal((await call("front", "PATCH", "/shop", { open_state: "paused" })).status, 403);

  // เปิดตามเวลาทั้งวัน: ปิดชั่วคราวไม่หลุดแม้แก้เวลา · ปิดร้านบอกเวลาเปิดเอง
  const all = { auto: true, days: Array.from({ length: 7 }, () => [[0, 1440]]) };
  await set({ open_state: "paused" });
  assert.equal((await set({ hours: all })).open_state, "paused");
  assert.equal((await set({ open_state: "open" })).open_state, "open");
  const d = await set({ open_state: "closed" });
  assert.equal(d.open_state, "closed");
  assert.equal((d.opens_at + 7 * 3600) % 86400, 0);
});

test("ชื่อคนตอบที่ร้านเห็นเป็น แอดมิน เท่านั้น", async () => {
  const t = Math.floor(Date.now() / 1000);
  raw.prepare("INSERT INTO support_messages (id, shop_id, sender, author_id, body, created_at) VALUES ('m','s1','team','none','สวัสดี',?)").run(t);
  const r = await call("own", "GET", "/shop/support");
  assert.equal(r.json.messages[0].author_name, "แอดมิน");
  assert.equal(r.json.messages[0].author_id, null);
});
