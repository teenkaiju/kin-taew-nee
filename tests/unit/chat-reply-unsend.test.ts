/** ตอบกลับ (#212) และยกเลิกข้อความภายใน 15 นาที (#229) ในแชทออเดอร์ ถามก่อนสั่ง และห้องทีมงาน */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { mayUnsend } from "../../worker/services/unsend.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const ADMIN = "https://kin-taew-nee-admin.kintaewnee.workers.dev";
const site: Record<string, string> = { own: SHOP, front: SHOP, front2: SHOP, rider: SHOP, cus: CUS, cus2: CUS, boss: ADMIN };
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
let files: Map<string, { data: ArrayBuffer; type: string }>;
const t = Math.floor(Date.now() / 1000);

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  files = new Map();
  const SLIPS = {
    put: async (k: string, data: ArrayBuffer, o: { httpMetadata: { contentType: string } }) => void files.set(k, { data, type: o.httpMetadata.contentType }),
    get: async (k: string) => {
      const f = files.get(k);
      return f ? { arrayBuffer: async () => f.data, httpMetadata: { contentType: f.type } } : null;
    },
    delete: async (k: string | string[]) => [k].flat().forEach((x) => files.delete(x)),
  };
  env = { DB: db.d1, SLIPS, APP_URL: CUS, ADMIN_EMAILS: "boss@x.co", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  for (const u of Object.keys(site)) {
    raw
      .prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(u, `${u}@x.co`, `${u} นามสกุล`, u === "boss" ? "admin" : "customer", t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 80 * 86400);
  }
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s','own','ร้านทดสอบ','x','x','approved',?)")
    .run(t);
  for (const [u, role] of [
    ["front", "front"],
    ["front2", "front"],
    ["rider", "delivery"],
  ])
    raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES (?, 's', ?, ?, 1)").run(u, u, role);
  for (const [id, who] of [
    ["o", "cus"],
    ["o2", "cus2"],
  ])
    raw
      .prepare(
        `INSERT INTO orders (id, code, shop_id, customer_id, courier_id, method, status, subtotal, delivery_fee, total, qr_payload, qr_expires_at, created_at, updated_at, paid_at)
         VALUES (?, ?, 's', ?, 'rider', 'delivery', 'preparing', 10500, 0, 10500, 'x', ?, ?, ?, ?)`
      )
      .run(id, `A${id}`, who, t, t - 600, t - 600, t - 600);
});

async function call(who: string, path: string, body?: unknown, method = body === undefined ? "GET" : "POST") {
  const form = body instanceof FormData;
  const res = await worker.fetch(
    new Request(`${site[who]}/api${path}`, {
      method,
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: site[who], ...(form ? {} : { "Content-Type": "application/json" }) },
    }) as never,
    env as never,
    ctx
  );
  while (jobs.length) await Promise.all(jobs.splice(0));
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, any> };
}
const del = (who: string, path: string) => call(who, path, undefined, "DELETE");
const say = async (who: string, body: string, reply_to?: string, o = "o") => (await call(who, `/orders/${o}/messages`, { body, reply_to })).json.id as string;
const room = async (who: string) => (await call(who, "/orders/o/messages")).json.messages as any[];
const one = async (who: string, id: string) => (await room(who)).find((m) => m.id === id);
const ago = (id: string, min: number, table = "order_messages") => raw.prepare(`UPDATE ${table} SET created_at = ? WHERE id = ?`).run(t - min * 60, id);
const dump = () => JSON.stringify(raw.prepare("SELECT * FROM order_messages").all());

test("ตอบกลับ: เห็นข้อความเดิมย่อทั้งสองฝั่ง · เก็บแค่รหัสแบบเข้ารหัส · ข้ามห้องและรหัสมั่วถูกปฏิเสธ", async () => {
  const q = await say("cus", "แล้วมีช้อนส้อมให้ไหม");
  const a = await say("front", "มี ใส่ให้แล้ว", q);
  const [shop, cus] = [await one("own", a), await one("cus", a)];
  assert.deepEqual([shop.reply.id, shop.reply.body, shop.reply.mine, shop.reply.kind], [q, "แล้วมีช้อนส้อมให้ไหม", false, "text"]);
  assert.equal(cus.reply.mine, true);
  // แอปรุ่นเก่าวาดข้อความที่มี meta เป็นการ์ด: ข้อความที่ตอบกลับต้องไม่มี meta
  assert.equal(cus.meta, null);
  assert.equal(cus.body, "มี ใส่ให้แล้ว");
  const row = raw.prepare("SELECT meta FROM order_messages WHERE id = ?").get(a) as { meta: string };
  assert.match(row.meta, /^enc/);
  const other = await say("cus2", "ห้องอื่น", undefined, "o2");
  assert.equal((await call("cus", "/orders/o/messages", { body: "x", reply_to: other })).status, 400);
  assert.equal((await call("cus", "/orders/o/messages", { body: "x", reply_to: 5 })).status, 400);
  // ลูกค้าเห็นแค่ว่าเป็นร้าน ไม่เห็นชื่อคนในร้าน
  const back = await one("cus", await say("cus", "ขอบคุณ", a));
  assert.equal(back.reply.by.name, null);
});

test("ตอบกลับ: ลบแชทฝั่งตัวเองแล้ว ข้อความเดิมขึ้นว่าลบแล้ว อีกฝั่งยังเห็น", async () => {
  const q = await say("cus", "ความลับเก่า");
  ago(q, 5);
  await del("own", "/orders/o/chat");
  raw.prepare("UPDATE orders SET chat_cleared_shop = ? WHERE id = 'o'").run(t - 60);
  const a = await say("cus", "ตามเรื่องเดิม", q);
  const shop = await one("own", a);
  assert.deepEqual([shop.reply.gone, shop.reply.body], ["deleted", ""]);
  assert.equal((await one("cus", a)).reply.body, "ความลับเก่า");
});

test("ยกเลิก: ทั้งสองฝั่งเห็น · ข้อความเดิมไม่เหลือ · ไม่นับค้าง · แจ้งเตือนหาย · กดซ้ำได้ผลเดียว", async () => {
  const keep = await say("cus", "รับหน้าหอ 5");
  const id = await say("cus", "รับหน้าหอ 3");
  const reply = await say("own", "ได้", id);
  raw.prepare("UPDATE orders SET chat_seen_shop = 0 WHERE id = 'o'").run();
  const notes = () => (raw.prepare("SELECT COUNT(*) n FROM notifications WHERE url = '/shop?chat=o'").get() as { n: number }).n;
  const before = notes();
  assert.ok((await one("cus", id)).unsend_until > t + 800);
  assert.equal((await one("own", id)).unsend_until, undefined);
  assert.equal((await del("cus", `/orders/o/messages/${id}`)).status, 200);
  assert.equal((await del("cus", `/orders/o/messages/${id}`)).status, 200);
  // เจ้าของ หน้าร้าน 2 คน และคนส่ง คนละ 1 รายการ ของข้อความนี้เท่านั้น
  assert.equal(before - notes(), 4);
  const m = await one("own", id);
  assert.deepEqual([m.kind, m.body, m.meta], ["unsent", "ยกเลิกข้อความแล้ว", null]);
  assert.equal((await one("cus", id)).unsend_until, undefined);
  assert.deepEqual([(await one("cus", reply)).reply.gone, (await one("cus", reply)).reply.body], ["unsent", ""]);
  assert.equal((await one("own", keep)).body, "รับหน้าหอ 5");
  assert.doesNotMatch(dump(), /หน้าหอ/);
});

test("ยกเลิก: ยังไม่อ่านแล้วถูกยกเลิก ไม่นับเป็นข้อความค้าง · ตัวอย่างในรายการแชทเปลี่ยนตาม", async () => {
  const id = await say("own", "ผิดห้อง");
  assert.equal((await call("cus", "/chats")).json.chats[0].unread, 1);
  await del("own", `/orders/o/messages/${id}`);
  const row = (await call("cus", "/chats")).json.chats[0];
  assert.equal(row.unread, 0);
  assert.equal(row.last_body, "ยกเลิกข้อความแล้ว");
  assert.equal((await call("cus", "/orders/o")).json.chat_unread, 0);
});

test("ยกเลิก: นาทีที่ 14 ได้ นาทีที่ 16 ไม่ได้ ข้อความยังอยู่", async () => {
  const [a, b] = [await say("cus", "สิบสี่"), await say("cus", "สิบหก")];
  ago(a, 14);
  ago(b, 16);
  assert.equal((await del("cus", `/orders/o/messages/${a}`)).status, 200);
  const late = await del("cus", `/orders/o/messages/${b}`);
  assert.deepEqual([late.status, late.json.code], [409, "too_late"]);
  assert.equal((await one("cus", b)).body, "สิบหก");
});

test("ยกเลิก: เฉพาะคนส่งเอง · เจ้าของยกเลิกของหน้าร้านได้ แต่ของคนส่งไม่ได้ · ข้ามห้องไม่ได้", async () => {
  const [c, f, f2, r] = [await say("cus", "ลูกค้า"), await say("front", "หน้าร้าน"), await say("front", "หน้าร้าน2"), await say("rider", "คนส่ง")];
  const go = async (who: string, id: string, o = "o") => (await del(who, `/orders/${o}/messages/${id}`)).status;
  assert.equal(await go("own", c), 403);
  assert.equal(await go("front2", f), 403);
  assert.equal(await go("rider", f), 403);
  assert.equal(await go("own", r), 403);
  assert.equal(await go("cus", f), 403);
  assert.equal(await go("cus", c, "o2"), 404);
  assert.equal(await go("own", c, "o2"), 404);
  assert.equal(await go("own", f), 200);
  assert.equal(await go("front", f2), 200);
  assert.equal(await go("rider", r), 200);
});

test("ยกเลิก: รูปหายจากที่เก็บจริงทั้งรูปเต็มและรูปเล็ก · รูปหลักฐานส่งถึงและการ์ดยกเลิกไม่ได้", async () => {
  const webp = (n: number) => new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80, n]);
  const f = new FormData();
  f.append("file", new File([webp(1)], "a.webp", { type: "image/webp" }));
  f.append("thumb", new File([webp(2)], "b.webp", { type: "image/webp" }));
  const id = (await call("cus", "/orders/o/messages/photo", f)).json.id;
  assert.equal(files.size, 2);
  assert.equal((await del("cus", `/orders/o/messages/${id}`)).status, 200);
  assert.equal(files.size, 0);
  assert.equal((await call("cus", `/orders/o/messages/${id}/photo`)).status, 404);
  const card = (await call("cus", "/orders/o/messages", { kind: "pickup", note: "หน้าหอ" })).json.id;
  assert.equal((await del("cus", `/orders/o/messages/${card}`)).status, 403);
  const me = { role: "courier", me: true } as const;
  assert.equal(mayUnsend({ sender: "shop", kind: "image", meta: { proof: true } }, me, { side: "shop", owner: false }), false);
  assert.equal(mayUnsend({ sender: "shop", kind: "text" }, null, { side: "shop", owner: true }), false);
});

test("ถามก่อนสั่ง: ตอบกลับและยกเลิกได้เหมือนกัน · เกินเวลาไม่ได้", async () => {
  const q = (await call("cus", "/shops/s/ask", { body: "มีที่นั่งไหม" })).json.id;
  const chat = (await call("own", "/shop/orders")).json.asks[0].id;
  const a = (await call("front", `/shop/asks/${chat}/messages`, { body: "มี 2 โต๊ะ", reply_to: q })).json.id;
  const cus = async () => (await call("cus", "/shops/s/ask")).json.messages as any[];
  assert.equal((await cus()).find((m) => m.id === a).reply.body, "มีที่นั่งไหม");
  const wrong = await say("cus", "อีกห้อง");
  assert.equal((await call("cus", "/shops/s/ask", { body: "x", reply_to: wrong })).status, 400);
  assert.equal((await call("cus2", "/shops/s/ask", { body: "x", reply_to: q })).status, 400);
  assert.equal((await del("own", `/shop/asks/${chat}/messages/${q}`)).status, 403);
  assert.equal((await del("cus2", `/shops/s/ask/messages/${q}`)).status, 404);
  assert.equal((await del("own", `/shop/asks/${chat}/messages/${a}`)).status, 200);
  assert.equal((await cus()).find((m) => m.id === a).kind, "unsent");
  assert.equal((raw.prepare("SELECT COUNT(*) n FROM notifications WHERE url = '/s/s/ask'").get() as { n: number }).n, 0);
  ago(q, 16, "ask_messages");
  assert.equal((await del("cus", `/shops/s/ask/messages/${q}`)).status, 409);
  const own = (await call("cus", "/shops/s/ask", { body: "พิมพ์ผิด" })).json.id;
  assert.equal((await del("cus", `/shops/s/ask/messages/${own}`)).status, 200);
  assert.equal((await cus()).find((m) => m.id === own).kind, "unsent");
});

test("ห้องทีมงาน: ตอบกลับได้ทั้งห้องลูกค้าและห้องร้าน · กฎยกเลิกเดิมไม่เปลี่ยน", async () => {
  const q = (await call("cus", "/team-chat/messages", { body: "เงินคืนเมื่อไร", topic: "refund" })).json.id;
  const a = (await call("boss", "/admin/team-chats/cus/messages", { body: "ภายในวันนี้", reply_to: q })).json.id;
  const m = ((await call("cus", "/team-chat")).json.messages as any[]).find((x) => x.id === a);
  assert.deepEqual([m.reply.body, m.reply.mine, m.author_name], ["เงินคืนเมื่อไร", true, "แอดมิน"]);
  assert.equal((await call("boss", "/admin/team-chats/cus2/messages", { body: "x", reply_to: q })).status, 400);
  const s = (await call("own", "/shop/support/messages", { body: "แก้เวลาเปิดยังไง", topic: "shop" })).json.id;
  const r = (await call("boss", "/admin/support/s/messages", { body: "หน้าตั้งค่า", reply_to: s })).json.id;
  const seen = ((await call("own", "/shop/support")).json.messages as any[]).find((x) => x.id === r);
  assert.deepEqual([seen.reply.body, seen.author_name], ["แก้เวลาเปิดยังไง", "แอดมิน"]);
  assert.equal((await call("own", "/shop/support/messages", { body: "x", reply_to: q })).status, 400);
  const back = (await call("own", "/shop/support/messages", { body: "ขอบคุณ", reply_to: r })).json.id;
  assert.equal(((await call("own", "/shop/support")).json.messages as any[]).find((x) => x.id === back).reply.author_name, "แอดมิน");
  // ลูกค้าและร้านยกเลิกในห้องทีมงานไม่ได้
  assert.equal((await del("cus", `/team-chat/messages/${q}`)).status, 404);
});
