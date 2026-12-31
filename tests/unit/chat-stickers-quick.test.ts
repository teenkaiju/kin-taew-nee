/** สติกเกอร์ (#216) และข้อความด่วนตามสถานะ (#215) */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { quickReplies } from "../../shared/chat-quick.ts";
import { STICKERS } from "../../shared/stickers.ts";
import { existsSync, readFileSync } from "node:fs";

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
const room = async (who: string) => (await call(who, "/orders/o/messages")).json;

test("สติกเกอร์: เก็บแค่รหัส · ทั้งสองฝั่งเห็น · แอปเก่าอ่าน body ได้ · ตอบกลับและยกเลิกได้", async () => {
  const q = (await call("cus", "/orders/o/messages", { body: "อีกนานไหม" })).json.id;
  const r = await call("front", "/orders/o/messages", { kind: "sticker", sticker: "cooking", body: "ไม่ใช้ช่องนี้", reply_to: q });
  assert.equal(r.status, 200);
  const m = (await room("cus")).messages.find((x: any) => x.id === r.json.id);
  assert.deepEqual([m.kind, m.sticker, m.body, m.meta, m.reply.id], ["sticker", "cooking", "สติกเกอร์ กำลังทำ", null, q]);
  assert.match((raw.prepare("SELECT meta FROM order_messages WHERE id = ?").get(r.json.id) as { meta: string }).meta, /^enc/);
  assert.equal((await call("cus", "/chats")).json.chats[0].last_body, "สติกเกอร์ กำลังทำ");
  // ตอบสติกเกอร์: ข้อความเดิมย่อบอกว่าเป็นสติกเกอร์อะไร
  const a = (await call("cus", "/orders/o/messages", { body: "โอเค", reply_to: r.json.id })).json.id;
  const back = (await room("own")).messages.find((x: any) => x.id === a).reply;
  assert.deepEqual([back.kind, back.sticker], ["sticker", "cooking"]);
  assert.equal((await call("front", `/orders/o/messages/${r.json.id}`, undefined, "DELETE")).status, 200);
  const gone = (await room("cus")).messages.find((x: any) => x.id === r.json.id);
  assert.deepEqual([gone.kind, gone.sticker], ["unsent", undefined]);
});

test("สติกเกอร์: รหัสมั่วถูกปฏิเสธทุกห้อง ไม่มีอะไรถูกบันทึก", async () => {
  for (const sticker of ["nope", "", null, 5, "toString", undefined])
    for (const [who, path] of [
      ["cus", "/orders/o/messages"],
      ["own", "/orders/o/messages"],
      ["cus", "/shops/s/ask"],
      ["cus", "/team-chat/messages"],
      ["own", "/shop/support/messages"],
      ["boss", "/admin/support/s/messages"],
      ["boss", "/admin/team-chats/cus/messages"],
    ])
      assert.equal((await call(who, path, { kind: "sticker", sticker, body: "x" })).status, 400, `${who} ${path} ${sticker}`);
  for (const t of ["order_messages", "ask_messages", "team_messages", "support_messages"])
    assert.equal((raw.prepare(`SELECT COUNT(*) n FROM ${t}`).get() as { n: number }).n, 0);
});

test("สติกเกอร์: ส่งได้ทุกห้อง", async () => {
  const s = (sticker: string) => ({ kind: "sticker", sticker });
  const has = (list: any[], id: string, code: string) => assert.equal(list.find((m) => m.id === id)?.sticker, code);
  const a = await call("cus", "/shops/s/ask", s("hello"));
  has((await call("cus", "/shops/s/ask")).json.messages, a.json.id, "hello");
  const chat = (await call("own", "/shop/orders")).json.asks[0];
  assert.equal(chat.last.body, "สติกเกอร์ สวัสดี");
  const b = await call("own", `/shop/asks/${chat.id}/messages`, s("ok"));
  has((await call("cus", "/shops/s/ask")).json.messages, b.json.id, "ok");
  const c = await call("cus", "/team-chat/messages", s("sorry"));
  has((await call("boss", "/admin/team-chats/cus")).json.messages, c.json.id, "sorry");
  const d = await call("boss", "/admin/team-chats/cus/messages", s("nevermind"));
  has((await call("cus", "/team-chat")).json.messages, d.json.id, "nevermind");
  const e = await call("own", "/shop/support/messages", s("thanks"));
  has((await call("boss", "/admin/support/s")).json.messages, e.json.id, "thanks");
  const f = await call("boss", "/admin/support/s/messages", s("wait"));
  has((await call("own", "/shop/support")).json.messages, f.json.id, "wait");
});

test("สติกเกอร์: มีไฟล์ครบทั้งเว็บและ iOS ทั้งสองแอป", () => {
  const codes = Object.keys(STICKERS);
  assert.equal(codes.length, 12);
  for (const c of codes)
    for (const f of [
      `src/assets/stickers/${c}.svg`,
      `ios/KinTaewNee/Assets.xcassets/Stickers/${c}.imageset/${c}.svg`,
      `ios-shop/KinTaewNeeShop/Assets.xcassets/Stickers/${c}.imageset/${c}.svg`,
    ])
      assert.ok(existsSync(f), f);
  // รหัสและชื่อในแอป iOS ตรงกับชุดเดียวกัน (ไฟล์เดียวกันทั้งสองแอป)
  const swift = readFileSync("ios/KinTaewNee/Views/Stickers.swift", "utf8");
  assert.equal(swift, readFileSync("ios-shop/KinTaewNeeShop/Views/Stickers.swift", "utf8"));
  assert.deepEqual(Object.fromEntries([...swift.matchAll(/case \.(\w+): "(.+?)"/g)].map((m) => [m[1], m[2]])), STICKERS);
});

const STATUS = [
  "pending_payment",
  "awaiting_slip",
  "slip_review",
  "preparing",
  "ready",
  "delivering",
  "delivered",
  "served",
  "completed",
  "cancelled",
  "rejected",
];

test("ข้อความด่วน: ทุกสถานะ ทุกวิธีรับ ทุกคน มีอย่างน้อย 1 ข้อ ไม่มีครับหรือค่ะ", () => {
  for (const status of STATUS)
    for (const method of ["pickup", "delivery", "dinein"])
      for (const arrived of [false, true])
        for (const who of ["customer", "shop", "courier"] as const) {
          const l = quickReplies(who, { status, method, arrived });
          assert.ok(l.length > 0, `${who} ${status} ${method}`);
          assert.ok(!l.some((x) => /ครับ|ค่ะ|คะ$/.test(x)));
        }
});

test("ข้อความด่วน: ตรงตารางในแบบ", () => {
  const q = (who: "customer" | "shop" | "courier", status: string, method = "pickup", arrived = false) =>
    quickReplies(who, { status, method, arrived }).join(" · ");
  assert.equal(q("customer", "slip_review"), "ขอไม่ใส่ผักชี · ขอช้อนส้อม · ขอแก้ออเดอร์");
  assert.equal(q("shop", "slip_review"), "รอเช็กเงินแป๊บนะ · รับออเดอร์แล้ว");
  assert.equal(q("customer", "preparing"), "อีกกี่คิว · ขอเพิ่มเมนูได้ไหม");
  assert.equal(q("shop", "preparing"), "กำลังทำให้อยู่ · ใกล้เสร็จแล้ว · คิวเยอะ ขอเวลาอีกนิดนะ");
  assert.equal(q("customer", "ready"), "กำลังไป · อีก 5 นาทีถึง · ขอไปช้าหน่อยนะ");
  assert.equal(q("shop", "ready"), "พร้อมแล้ว มารับได้เลย · ร้านใกล้ปิดแล้ว");
  assert.equal(q("customer", "delivering", "delivery"), "ถึงแล้วโทรมาได้เลย · วางไว้หน้าห้องได้เลย");
  assert.equal(q("courier", "delivering", "delivery"), "ออกจากร้านแล้ว · หาตึกไม่เจอ ช่วยบอกทางหน่อย");
  assert.equal(q("customer", "delivering", "delivery", true), "กำลังลงไป · วางไว้หน้าห้องได้เลย · รอแป๊บนะ");
  assert.equal(q("courier", "delivering", "delivery", true), "รออยู่หน้าตึก · วางไว้ให้แล้ว");
  assert.equal(q("customer", "served", "dinein"), "ขอน้ำเปล่าเพิ่ม · ขอช้อนส้อม");
  assert.equal(q("shop", "served", "dinein"), "รับอะไรเพิ่มบอกได้");
  assert.equal(q("customer", "completed"), "ขอบคุณนะ · อร่อยมาก");
  assert.equal(q("shop", "completed"), "ขอบคุณ แวะมาใหม่นะ");
  assert.equal(q("customer", "cancelled"), "ขอบคุณนะ");
});

test("ข้อความด่วน: ของร้านขึ้นก่อน ไม่ซ้ำ · เปลี่ยนเองเมื่อสถานะเปลี่ยน · คนส่งได้ชุดของคนส่ง", async () => {
  assert.deepEqual((await room("own")).quick_now, ["กำลังทำให้อยู่", "ใกล้เสร็จแล้ว", "คิวเยอะ ขอเวลาอีกนิดนะ"]);
  raw.prepare("UPDATE shops SET chat_quick_replies = ? WHERE id = 's'").run(JSON.stringify(["มาทางซอย 3", "ใกล้เสร็จแล้ว"]));
  assert.deepEqual((await room("own")).quick_now, ["มาทางซอย 3", "ใกล้เสร็จแล้ว", "กำลังทำให้อยู่", "คิวเยอะ ขอเวลาอีกนิดนะ"]);
  assert.deepEqual((await room("cus")).quick_now, ["อีกกี่คิว", "ขอเพิ่มเมนูได้ไหม"]);
  raw.prepare("UPDATE orders SET status = 'delivering' WHERE id = 'o'").run();
  assert.deepEqual((await room("rider")).quick_now, ["ออกจากร้านแล้ว", "หาตึกไม่เจอ ช่วยบอกทางหน่อย"]);
  assert.deepEqual((await room("cus")).quick_now, ["ถึงแล้วโทรมาได้เลย", "วางไว้หน้าห้องได้เลย"]);
  assert.equal((await room("rider")).quick.length > 0, true);
});
