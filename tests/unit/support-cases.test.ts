/** เคสแชทแอดมิน: เลขเคส ปิด ให้ดาว เปิดใหม่ ปิดเอง · เมนูช่วยเหลือ · การ์ดและรูปในห้องแอดมินของร้าน */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { closeIdleCases } from "../../worker/routes/support.ts";
import { runDailyCleanup } from "../../worker/services/cleanup.ts";
import { EN } from "../../src/locales/en.ts";
import { CLOSED_TEXT } from "../../worker/services/cases.ts";
import { HELP } from "../../shared/help-topics.ts";
import type { Env } from "../../worker/types.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const ADMIN = "https://kin-taew-nee-admin.kintaewnee.workers.dev";
const DAY = 86400;
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: CUS, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  const t = Math.floor(Date.now() / 1000);
  for (const u of ["own", "own2", "cus", "adm"]) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)").run(u, `${u}@x.co`, u, u === "adm" ? "admin" : "customer", t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 89 * DAY);
  }
  for (const [s, o] of [
    ["s1", "own"],
    ["s2", "own2"],
  ]) {
    raw.prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES (?,?,?,'x','x','approved',?)").run(s, o, s, t);
    raw
      .prepare(
        `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, phone, qr_payload, qr_expires_at, created_at, updated_at)
         VALUES (?, ?, ?, 'cus', 'pickup', 'preparing', 4567, 0, 4567, '0899999999', 'x', ?, ?, ?)`
      )
      .run(`o-${s}`, `A-${s}`, s, t, t, t);
  }
});

async function req(site: string, who: string, method: string, path: string, body?: unknown) {
  const form = body instanceof FormData;
  const res = await worker.fetch(
    new Request(`${site}/api${path}`, {
      method,
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: site, ...(form ? {} : { "Content-Type": "application/json" }) },
      body: form ? body : body ? JSON.stringify(body) : undefined,
    }) as never,
    env as never,
    ctx
  );
  await Promise.all(jobs.splice(0));
  return res;
}
async function call(site: string, who: string, method: string, path: string, body?: unknown, want = 200) {
  const res = await req(site, who, method, path, body);
  const json = (await res.json()) as Record<string, any>;
  assert.equal(res.status, want, `${method} ${path} → ${res.status} ${JSON.stringify(json)}`);
  return json;
}
const shopRoom = () => call(SHOP, "own", "GET", "/shop/support");
const count = (sql: string) => (raw.prepare(sql).get() as { n: number }).n;

test("เมนูช่วยเหลือมาเฉพาะตอนไม่มีเคสเปิด · ส่งข้อความแรกเปิดเคสพร้อมหัวข้อ", async () => {
  const a = await shopRoom();
  assert.equal(a.case, null);
  assert.deepEqual(
    a.help.map((x: any) => x.id),
    ["money", "orders", "menu", "hours", "alerts", "app", "other"]
  );
  await call(SHOP, "own", "POST", "/shop/support/messages", { body: "ช่วยด้วย", topic: "money" });
  await call(SHOP, "own", "POST", "/shop/support/messages", { body: "อีกข้อความ" });
  const b = await shopRoom();
  assert.equal(b.help, null);
  assert.equal(b.case.open, true);
  assert.equal(b.case.title, "เงินและสลิป");
  assert.equal(count("SELECT COUNT(*) AS n FROM support_cases"), 1);
});

test("แอดมินปิดเคส: ปิดสิทธิ์ช่วยตั้งค่าตาม ให้ดาวได้ครั้งเดียว พิมพ์ใหม่เป็นเคสใหม่", async () => {
  await call(SHOP, "own", "POST", "/shop/support/messages", { body: "ช่วยด้วย" });
  await call(ADMIN, "adm", "POST", "/admin/support/s1/grant-request");
  const g = (await shopRoom()).grant;
  await call(SHOP, "own", "POST", `/shop/support/grants/${g.id}/accept`);
  const first = (await shopRoom()).case.no;
  await call(SHOP, "own", "POST", `/shop/support/cases/${first}/rate`, { stars: 5 }, 400);
  await call(SHOP, "own", "POST", "/admin/support/s1/close", undefined, 403);
  await call(ADMIN, "adm", "POST", "/admin/support/s1/close");
  await call(ADMIN, "adm", "POST", "/admin/support/s1/close", undefined, 409);
  const closed = await shopRoom();
  assert.equal(closed.grant, null);
  assert.equal(closed.case.open, false);
  assert.equal(closed.case.can_rate, true);
  assert.ok(closed.help.length);
  assert.equal(JSON.stringify(closed).includes("adm"), false, "ร้านต้องไม่เห็นว่าแอดมินคนไหนปิด");
  await call(SHOP, "own", "POST", `/shop/support/cases/${first}/rate`, { stars: 9 }, 400);
  await call(SHOP, "own2", "POST", `/shop/support/cases/${first}/rate`, { stars: 1 }, 400);
  await call(SHOP, "own", "POST", `/shop/support/cases/${first}/rate`, { stars: 4, note: "ตอบไวมาก" });
  await call(SHOP, "own", "POST", `/shop/support/cases/${first}/rate`, { stars: 1 }, 400);
  assert.equal(count("SELECT COUNT(*) AS n FROM support_cases WHERE note LIKE '%ตอบไว%'"), 0, "ความเห็นต้องเข้ารหัส");
  const inbox = await call(ADMIN, "adm", "GET", "/admin/support");
  assert.deepEqual(inbox.score, { avg: 4, count: 1 });
  assert.equal(inbox.threads[0].case_stars, 4);
  assert.equal((await call(ADMIN, "adm", "GET", "/admin/support/s1")).case.note, "ตอบไวมาก");
  await call(SHOP, "own", "POST", "/shop/support/messages", { body: "มีอีกเรื่อง" });
  const next = await shopRoom();
  assert.equal(next.case.open, true);
  assert.ok(next.case.no > first);
});

test("ให้ดาวเกิน 7 วันไม่ได้", async () => {
  await call(SHOP, "own", "POST", "/shop/support/messages", { body: "x" });
  await call(ADMIN, "adm", "POST", "/admin/support/s1/close");
  raw.prepare("UPDATE support_cases SET closed_at = closed_at - ?").run(8 * DAY);
  const k = (await shopRoom()).case;
  assert.equal(k.can_rate, false);
  await call(SHOP, "own", "POST", `/shop/support/cases/${k.no}/rate`, { stars: 5 }, 400);
});

test("ลูกค้า: ปิดเคส ให้ดาว และเห็นข้อความปิดในห้อง", async () => {
  await call(CUS, "cus", "POST", "/team-chat/messages", { body: "ยังไม่ได้เงินคืน", topic: "refund" });
  await call(ADMIN, "adm", "POST", "/admin/team-chats/cus/messages", { body: "ตรวจให้แล้ว" });
  assert.equal((await call(ADMIN, "adm", "GET", "/admin/team-chats")).threads[0].case_title, "ยังไม่ได้เงินคืน");
  await call(ADMIN, "adm", "POST", "/admin/team-chats/cus/close");
  const r = await call(CUS, "cus", "GET", "/team-chat");
  assert.equal(r.messages.at(-1).kind, "system");
  assert.equal(r.case.can_rate, true);
  assert.deepEqual(
    r.help.map((x: any) => x.id),
    HELP.customer.map((x) => x.id)
  );
  await call(CUS, "cus", "POST", `/team-chat/cases/${r.case.no}/rate`, { stars: 5 });
  assert.equal((await call(CUS, "cus", "GET", "/team-chat")).case.stars, 5);
});

test("ปิดเองเมื่อทีมงานตอบแล้วเงียบเกิน 3 วัน · ที่ร้านรอทีมงานตอบอยู่ไม่ปิด", async () => {
  await call(SHOP, "own", "POST", "/shop/support/messages", { body: "ก" });
  await call(ADMIN, "adm", "POST", "/admin/support/s1/messages", { body: "ข" });
  await call(SHOP, "own2", "POST", "/shop/support/messages", { body: "ยังไม่มีใครตอบ" });
  await call(CUS, "cus", "POST", "/team-chat/messages", { body: "ก" });
  await call(ADMIN, "adm", "POST", "/admin/team-chats/cus/messages", { body: "ข" });
  assert.equal(await closeIdleCases(env as unknown as Env), 0);
  raw.prepare("UPDATE support_cases SET last_user_at = last_user_at - ?, last_team_at = MAX(0, last_team_at - ?)").run(4 * DAY + 60, 4 * DAY);
  assert.equal(await closeIdleCases(env as unknown as Env), 2);
  assert.equal(count("SELECT COUNT(*) AS n FROM support_cases WHERE closed_at IS NULL AND ref_id = 's2'"), 1);
  assert.equal(await closeIdleCases(env as unknown as Env), 0);
});

test("การ์ด: ออเดอร์ของร้านตัวเองเท่านั้น ไม่มียอดเงินหรือข้อมูลลูกค้า · เบอร์โทรอยู่ในการ์ด ไม่อยู่ในแจ้งเตือน", async () => {
  const send = (b: unknown, want = 200) => call(SHOP, "own", "POST", "/shop/support/messages", b, want);
  await send({ kind: "order", order_id: "o-s2" }, 400);
  await send({ kind: "order", order_id: "o-s1" });
  await send({ kind: "problem", topic: "alerts", note: "เสียงไม่ดัง" });
  await send({ kind: "problem", note: " " }, 400);
  await send({ kind: "setup", note: "ตั้งค่าส่ง" });
  await send({ kind: "callback", phone: "12" }, 400);
  await send({ kind: "callback", phone: "081-234-5678", when: "ช่วงเช้า 9:00–12:00" });
  await send({ kind: "image" }, 400);
  const { messages } = await call(ADMIN, "adm", "GET", "/admin/support/s1");
  assert.deepEqual(
    messages.map((m: any) => m.kind),
    ["order", "problem", "setup", "callback"]
  );
  const order = JSON.stringify(messages[0]);
  for (const x of ["4567", "0899999999", "cus"]) assert.equal(order.includes(x), false, `การ์ดออเดอร์มี ${x}`);
  assert.equal(messages[3].meta.phone, "0812345678");
  assert.equal(messages[3].body.includes("0812345678"), false);
  const db = JSON.stringify(raw.prepare("SELECT * FROM support_messages").all());
  assert.equal(db.includes("0812345678") || db.includes("เสียงไม่ดัง"), false, "การ์ดต้องเข้ารหัส");
});

test("รูป: ร้านกับแอดมินดูได้ ร้านอื่นไม่ได้ · ครบ 90 วันลบทั้งไฟล์และข้อความ", async () => {
  const files = new Map<string, { data: ArrayBuffer; type?: string }>();
  env.SLIPS = {
    put: async (k: string, data: ArrayBuffer, o?: any) => void files.set(k, { data, type: o?.httpMetadata?.contentType }),
    get: async (k: string) => (files.has(k) ? { arrayBuffer: async () => files.get(k)!.data, httpMetadata: { contentType: files.get(k)!.type } } : null),
    delete: async (k: string) => void files.delete(k),
  };
  const f = new FormData();
  f.append("file", new File([new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5, 6, 7, 8, 9])], "a.jpg", { type: "image/jpeg" }));
  const { id } = await call(SHOP, "own", "POST", "/shop/support/photo?topic=menu", f);
  const room = await shopRoom();
  assert.equal(room.messages[0].kind, "image");
  assert.equal(room.messages[0].meta, null);
  assert.equal(room.case.topic, "menu");
  assert.equal((await req(SHOP, "own", "GET", `/shop/support/photos/${id}`)).status, 200);
  assert.equal((await req(ADMIN, "adm", "GET", `/admin/support/s1/photos/${id}`)).status, 200);
  assert.equal((await req(SHOP, "own2", "GET", `/shop/support/photos/${id}`)).status, 404);
  assert.equal(files.size, 1);
  assert.notEqual(new Uint8Array([...files.values()][0].data)[0], 0xff, "รูปต้องเข้ารหัส");
  raw.prepare("UPDATE support_messages SET created_at = created_at - ?").run(91 * DAY);
  await runDailyCleanup(env as unknown as Env);
  assert.equal(count("SELECT COUNT(*) AS n FROM support_messages") + files.size, 0);
});

test("เมนูช่วยเหลือ: ไม่พูดถึงการเติม Token และลิงก์ไปหน้าที่มีจริง", () => {
  const text = JSON.stringify(HELP);
  assert.equal(/token|โทเค/i.test(text), false);
  const ok = new Set(["/shop", "/shop/chat", "/shop/refunds", "/shop/menu", "/shop/settings", "/shop/holidays", "/shop/more", "/orders", "/account"]);
  for (const side of Object.values(HELP)) for (const topic of side) for (const a of topic.answers) assert.ok(!a.url || (ok.has(a.url) && a.go), a.q);
  const words = [...text.matchAll(/"(?:q|go|title)":"([^"]+)"/g)].map((m) => m[1]);
  for (const side of Object.values(HELP)) for (const x of side) for (const a of x.answers) words.push(...a.steps);
  const missing = [...words, ...Object.values(CLOSED_TEXT)].filter((w) => !EN[w]);
  assert.deepEqual(missing, [], "ยังไม่มีคำแปลอังกฤษ");
});
