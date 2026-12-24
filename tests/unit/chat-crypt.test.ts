/** แชททุกห้องเข้ารหัสก่อนเก็บ: ฐานข้อมูลไม่มีตัวหนังสือ แต่คนในห้องอ่านได้ครบทุกหน้า */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { encryptLegacy } from "../../worker/services/cleanup.ts";
import { openChat, sealChat } from "../../worker/lib/chat-crypt.ts";
import type { Env } from "../../worker/types.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const ADMIN = "https://kin-taew-nee-admin.kintaewnee.workers.dev";
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: CUS, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  const t = Math.floor(Date.now() / 1000);
  for (const u of ["own", "cus", "adm"]) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)").run(u, `${u}@x.co`, u, u === "adm" ? "admin" : "customer", t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 89 * 86400);
  }
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1','own','ร้านเอ','x','x','approved',?)")
    .run(t);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES ('o1','A1','s1','cus','pickup','preparing',4500,0,4500,'x',?,?,?)`
    )
    .run(t, t, t);
});

async function call(site: string, who: string, method: string, path: string, body?: unknown) {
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
  const json = (await res.json()) as Record<string, any>;
  assert.ok(res.ok, `${method} ${path} → ${res.status} ${JSON.stringify(json)}`);
  return json;
}

const SECRET = "ความลับ";
/** ทุกค่าในทุกตารางของฐานข้อมูล ต้องไม่มีข้อความลับ */
function leaks() {
  const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[];
  return tables.filter(({ name }) => JSON.stringify(raw.prepare(`SELECT * FROM "${name}"`).all()).includes(SECRET)).map((x) => x.name);
}

test("แชทออเดอร์: เก็บเป็นรหัส อ่านได้ทั้งห้อง รายการแชท แจ้งเตือน และเรื่องที่แจ้งแอดมิน", async () => {
  await call(CUS, "cus", "POST", "/orders/o1/messages", { body: `${SECRET} จากลูกค้า` });
  await call(CUS, "cus", "POST", "/orders/o1/messages", { kind: "pickup", note: `${SECRET} หน้าตึก` });
  const board = await call(SHOP, "own", "GET", "/shop/orders");
  assert.ok(board.orders[0].chat_last.body.includes(SECRET));
  assert.ok((await call(SHOP, "own", "GET", "/notifications")).notifications.some((n: any) => n.body === `${SECRET} จากลูกค้า`));
  await call(SHOP, "own", "POST", "/orders/o1/messages", { body: `${SECRET} จากร้าน` });
  const room = await call(CUS, "cus", "GET", "/orders/o1/messages");
  assert.deepEqual(room.messages.map((m: any) => m.body).sort(), [`${SECRET} จากร้าน`, `${SECRET} จากลูกค้า`, `จุดรับของ: ${SECRET} หน้าตึก`].sort());
  assert.equal(room.messages.find((m: any) => m.kind === "pickup").meta.note, `${SECRET} หน้าตึก`);
  assert.ok((await call(CUS, "cus", "GET", "/chats")).chats[0].last_body.includes(SECRET));
  await call(CUS, "cus", "POST", "/orders/o1/report", { reason: "ไม่สุภาพ" });
  const rep = await call(ADMIN, "adm", "GET", "/admin/chat-reports");
  assert.equal(rep.reports[0].excerpt.length, 3);
  assert.ok(rep.reports[0].excerpt.every((m: any) => m.body.includes(SECRET)));
  assert.deepEqual(leaks(), []);
});

test("แชทกับแอดมิน (ร้านและลูกค้า): เก็บเป็นรหัส อ่านได้ทั้งสองฝั่ง", async () => {
  await call(SHOP, "own", "POST", "/shop/support/messages", { body: `${SECRET} ร้าน` });
  await call(ADMIN, "adm", "POST", "/admin/support/s1/messages", { body: `${SECRET} ตอบร้าน` });
  await call(CUS, "cus", "POST", "/team-chat/messages", { body: `${SECRET} ลูกค้า` });
  await call(ADMIN, "adm", "POST", "/admin/team-chats/cus/messages", { body: `${SECRET} ตอบลูกค้า` });
  assert.ok((await call(ADMIN, "adm", "GET", "/admin/support")).threads[0].last_body.includes(SECRET));
  assert.ok((await call(ADMIN, "adm", "GET", "/admin/team-chats")).threads[0].last_body.includes(SECRET));
  assert.ok((await call(SHOP, "own", "GET", "/shop/support?peek=1")).last.body.includes(SECRET));
  assert.equal((await call(SHOP, "own", "GET", "/shop/support")).messages.filter((m: any) => m.body.includes(SECRET)).length, 2);
  assert.equal((await call(CUS, "cus", "GET", "/team-chat")).messages.filter((m: any) => m.body.includes(SECRET)).length, 2);
  assert.ok((await call(CUS, "cus", "GET", "/chats")).team.last.body.includes(SECRET));
  assert.deepEqual(leaks(), []);
});

test("ข้อความเก่าถูกเข้ารหัสย้อนหลัง · ข้อความที่พิมพ์ขึ้นต้นด้วย enc1: ไม่ทำให้ห้องพัง", async () => {
  const t = Math.floor(Date.now() / 1000);
  raw
    .prepare("INSERT INTO order_messages (id, order_id, sender, body, created_at, kind, meta) VALUES ('m','o1','customer',?,?,'pickup',?)")
    .run(`${SECRET} เก่า`, t, JSON.stringify({ note: SECRET }));
  assert.deepEqual(leaks(), ["order_messages"]);
  await encryptLegacy(env as unknown as Env);
  assert.deepEqual(leaks(), []);
  await call(CUS, "cus", "POST", "/orders/o1/messages", { body: "enc1:ลองดู" });
  const bodies = (await call(SHOP, "own", "GET", "/orders/o1/messages")).messages.map((m: any) => m.body.trim()).sort();
  assert.deepEqual(bodies, ["enc1:ลองดู", `${SECRET} เก่า`].sort());
  assert.equal(await openChat({ DATA_KEY: Buffer.alloc(32, 9).toString("base64") }, await sealChat(env, "ก")), "อ่านข้อความนี้ไม่ได้");
});
