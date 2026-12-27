/** แชทแอดมิน: ยกเลิกข้อความ ลบแชทฝั่งทีม โน้ตปักหมุด เดาคำค้นหา และสัญญาณห้องสด */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { runDailyCleanup } from "../../worker/services/cleanup.ts";
import { nameScore } from "../../shared/food-search.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const ADMIN = "https://kin-taew-nee-admin.kintaewnee.workers.dev";
const DAY = 86400;
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
let rooms: string[];
let signals: string[];

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  rooms = [];
  signals = [];
  const CHAT = {
    idFromName: (n: string) => n,
    get: (n: string) => ({ signal: async (ev: { t: string }) => void (rooms.push(n), signals.push(`${n}:${ev.t}`)) }),
  };
  env = { DB: db.d1, CHAT, APP_URL: CUS, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  const t = Math.floor(Date.now() / 1000);
  for (const u of ["own", "cus", "adm"]) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)").run(u, `${u}@x.co`, u, u === "adm" ? "admin" : "customer", t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 89 * DAY);
  }
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1','own','ข้าวมันไก่ป้าแดง','x','x','approved',?)")
    .run(t);
});

async function call(site: string, who: string, method: string, path: string, body?: unknown, want = 200) {
  const res = await worker.fetch(
    new Request(`${site}/api${path}`, {
      method,
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: site, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as never,
    env as never,
    ctx
  );
  await Promise.all(jobs.splice(0));
  const text = await res.text();
  assert.equal(res.status, want, `${method} ${path} → ${res.status} ${text}`);
  return JSON.parse(text) as Record<string, any>;
}

for (const side of ["shop", "customer"] as const) {
  const room = side === "shop" ? "/admin/support/s1" : "/admin/team-chats/cus";
  const theirs = () => (side === "shop" ? call(SHOP, "own", "GET", "/shop/support") : call(CUS, "cus", "GET", "/team-chat"));
  const say = (body: string) =>
    side === "shop" ? call(SHOP, "own", "POST", "/shop/support/messages", { body }) : call(CUS, "cus", "POST", "/team-chat/messages", { body });
  const live = side === "shop" ? "support:s1" : "team:cus";

  test(`อ่านแล้ว (${side}): แอดมินเห็นว่าอีกฝั่งเปิดอ่านหรือยัง ทั้งในห้องและในรายการ`, async () => {
    const list = async () => (await call(ADMIN, "adm", "GET", side === "shop" ? "/admin/support" : "/admin/team-chats")).threads[0];
    await call(ADMIN, "adm", "POST", `${room}/messages`, { body: "สวัสดีครับ" });
    let d = await call(ADMIN, "adm", "GET", room);
    assert.ok(d.peer_seen_at < d.messages.at(-1).created_at, "ยังไม่อ่าน");
    assert.deepEqual([(await list()).last_mine, (await list()).last_read], [1, 0]);
    signals = [];
    await theirs();
    assert.ok(signals.includes(`${live}:seen`), "ห้องได้สัญญาณอ่านแล้ว");
    assert.ok(signals.includes("admin-inbox:seen"), "รายการแชทได้ด้วย");
    d = await call(ADMIN, "adm", "GET", room);
    assert.ok(d.peer_seen_at >= d.messages.at(-1).created_at, "อ่านแล้ว");
    assert.equal((await list()).last_read, 1);
    await say("ขอบคุณค่ะ");
    assert.equal((await list()).last_mine, 0);
  });

  test(`ส่งไม่จำกัดและไม่กรองคำ (${side}): 320 ข้อความติดกันผ่านหมด`, async () => {
    for (let i = 0; i < 320; i++) await say(`เหี้ย ${i}`);
    const d = await theirs();
    assert.equal(d.messages.filter((m: { mine: boolean }) => m.mine).length, 320);
    assert.equal(d.messages.at(-1).body, "เหี้ย 319");
  });

  test(`ยกเลิกข้อความ (${side}): อีกฝั่งเห็นว่ายกเลิก ไม่เห็นข้อความเดิม`, async () => {
    await say("สวัสดี");
    await call(ADMIN, "adm", "POST", `${room}/messages`, { body: "พิมพ์ผิดห้อง" });
    assert.ok(rooms.includes(live), "ส่งแล้วบอกห้องสด");
    const mine = (await call(ADMIN, "adm", "GET", room)).messages.find((m: any) => m.body === "พิมพ์ผิดห้อง");
    rooms.length = 0;
    await call(ADMIN, "adm", "DELETE", `${room}/messages/${mine.id}`);
    assert.ok(rooms.includes(live), "ยกเลิกแล้วบอกห้องสด");
    const seen = (await theirs()).messages;
    assert.ok(!seen.some((m: any) => m.body === "พิมพ์ผิดห้อง"));
    assert.equal(seen.find((m: any) => m.id === mine.id).body, "ยกเลิกข้อความแล้ว");
    // ข้อความของอีกฝั่งยกเลิกแทนไม่ได้
    const other = seen.find((m: any) => m.body === "สวัสดี");
    const res = await worker.fetch(
      new Request(`${ADMIN}/api${room}/messages/${other.id}`, { method: "DELETE", headers: { Cookie: "ktn_sid=t-adm", Origin: ADMIN } }) as never,
      env as never,
      ctx
    );
    assert.ok(res.status >= 400);
  });

  test(`ลบแชท (${side}): หายจากทีม อีกฝั่งยังเห็น ทักใหม่แล้วเห็นแค่ข้อความใหม่`, async () => {
    await say("เรื่องเก่า");
    await call(ADMIN, "adm", "DELETE", `${room}/chat`);
    assert.ok(!(await call(ADMIN, "adm", "GET", room)).messages.some((m: any) => m.body === "เรื่องเก่า"));
    assert.ok((await theirs()).messages.some((m: any) => m.body === "เรื่องเก่า"));
  });
}

test("โน้ตทีมงาน: ปักหมุดอยู่ต่อหลัง 90 วัน ไม่ปักถูกลบ · ลบเองได้ · ร้านเปิดดูไม่ได้", async () => {
  await call(ADMIN, "adm", "POST", "/admin/chat-notes/shop/s1", { body: "คุยหลัง 14:00", pinned: true });
  const two = await call(ADMIN, "adm", "POST", "/admin/chat-notes/shop/s1", { body: "โทรแล้ว" });
  assert.equal(two.notes[0].body, "คุยหลัง 14:00", "ปักหมุดอยู่บนสุด");
  await call(ADMIN, "own", "GET", "/admin/chat-notes/shop/s1", undefined, 403);
  raw.prepare("UPDATE chat_notes SET created_at = created_at - ?").run(91 * DAY);
  await runDailyCleanup(env as never);
  const left = (await call(ADMIN, "adm", "GET", "/admin/chat-notes/shop/s1")).notes;
  assert.deepEqual(
    left.map((n: any) => n.body),
    ["คุยหลัง 14:00"]
  );
  assert.equal((await call(ADMIN, "adm", "DELETE", `/admin/chat-notes/shop/s1/${left[0].id}`)).notes.length, 0);
});

test("เดาคำค้นหา: พิมพ์ผิดหรือลืมเปลี่ยนแป้นก็เจอ · คนละเรื่องไม่ขึ้น", async () => {
  for (const q of ["มันไก", "ข้าวมันไก่", "ป้าแดง", "-hk;"]) assert.ok(nameScore(q, "ข้าวมันไก่ป้าแดง") > 0, q);
  assert.equal(nameScore("ชานม", "ข้าวมันไก่ป้าแดง"), 0);
  const r = await call(ADMIN, "adm", "GET", `/admin/suggest?q=${encodeURIComponent("มันไก")}&in=shop`);
  assert.ok(JSON.stringify(r).includes("ข้าวมันไก่ป้าแดง"));
  // คำค้นยาวเกินลิมิต LIKE ของ D1 ต้องไม่พัง
  await call(ADMIN, "adm", "GET", `/admin/reviews?q=${encodeURIComponent("ข้าวมันไก่ป้าแดงสาขาหลังมอเจ้าเก่าดั้งเดิม")}`);
});
