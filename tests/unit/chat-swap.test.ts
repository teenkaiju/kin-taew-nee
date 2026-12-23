/** แผงแชทลูกค้าฝั่งร้าน: เสนอเมนูแทน (ราคาเท่ากัน ลูกค้าต้องตกลง) และจุดรับของ */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";

const SITE = {
  own: "https://kin-taew-nee-shop.kintaewnee.workers.dev",
  cus: "https://kin-taew-nee.kintaewnee.workers.dev",
  oth: "https://kin-taew-nee.kintaewnee.workers.dev",
};
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: SITE.cus, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  const t = Math.floor(Date.now() / 1000);
  for (const u of ["own", "cus", "oth"]) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, 'customer', ?)").run(u, `${u}@x.co`, u, t);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, t + 80 * 86400);
  }
  raw.prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s','own','s','x','x','approved',?)").run(t);
  const need = JSON.stringify([{ id: "g", name: "ขนาด", min: 1, max: 1, choices: [{ id: "c", name: "ธรรมดา", price: 0 }] }]);
  for (const [id, price, on, opts] of [
    ["a", 5000, 1, "[]"],
    ["b", 5000, 1, "[]"],
    ["dear", 6000, 1, "[]"],
    ["off", 5000, 0, "[]"],
    ["must", 5000, 1, need],
  ] as const)
    raw
      .prepare("INSERT INTO menu_items (id, shop_id, name, description, price, sort, options, available) VALUES (?, 's', ?, '', ?, 0, ?, ?)")
      .run(id, `เมนู ${id}`, price, opts, on);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, delivery_fee, total, phone, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES ('o', 'A1', 's', 'cus', 'pickup', 'preparing', 10000, 0, 10000, '0899999999', 'x', ?, ?, ?)`
    )
    .run(t, t, t);
  raw.prepare("INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text) VALUES ('l', 'o', 'a', 'เมนู a', 5000, 2, 'เผ็ด')").run();
});

async function call(who: keyof typeof SITE, method: string, path: string, body?: unknown, want = 200) {
  const res = await worker.fetch(
    new Request(`${SITE[who]}/api/orders/o${path}`, {
      method,
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: SITE[who], "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as never,
    env as never,
    ctx
  );
  await Promise.all(jobs.splice(0));
  const text = await res.text();
  assert.equal(res.status, want, text);
  return JSON.parse(text);
}
const line = () => raw.prepare("SELECT menu_item_id, name, price, qty, options_text FROM order_items WHERE id = 'l'").get() as any;

test("เสนอได้เฉพาะเมนูราคาเท่ากันที่ขายอยู่และไม่บังคับเลือกตัวเลือก", async () => {
  const { lines } = await call("own", "GET", "/swaps");
  assert.deepEqual(lines[0].choices, [{ id: "b", name: "เมนู b" }]);
  for (const id of ["dear", "off", "must", "a"]) await call("own", "POST", "/swaps", { line_id: "l", menu_item_id: id }, 409);
  await call("cus", "GET", "/swaps", undefined, 404);
  await call("cus", "POST", "/swaps", { line_id: "l", menu_item_id: "b" }, 404);
});

test("ลูกค้าตกลง = รายการเปลี่ยน ยอดเท่าเดิม ตอบได้ครั้งเดียว", async () => {
  const { id } = await call("own", "POST", "/swaps", { line_id: "l", menu_item_id: "b" });
  await call("own", "POST", "/swaps", { line_id: "l", menu_item_id: "b" }, 409);
  assert.equal(line().menu_item_id, "a", "ยังไม่ตกลง รายการต้องไม่เปลี่ยน");
  await call("own", "POST", `/swaps/${id}/answer`, { accept: true }, 404);
  await call("oth", "POST", `/swaps/${id}/answer`, { accept: true }, 404);
  const both = await Promise.all(
    [1, 2].map(() =>
      call("cus", "POST", `/swaps/${id}/answer`, { accept: true }).then(
        () => 1,
        () => 0
      )
    )
  );
  assert.equal(
    both.reduce((a: number, b) => a + b, 0),
    1
  );
  assert.deepEqual({ ...line() }, { menu_item_id: "b", name: "เมนู b", price: 5000, qty: 2, options_text: null });
  assert.equal((raw.prepare("SELECT total FROM orders WHERE id = 'o'").get() as any).total, 10000);
  const { messages } = await call("own", "GET", "/messages");
  const of = (kind: string) => messages.find((m: any) => m.kind === kind);
  assert.deepEqual([of("swap").meta.status, of("text").body], ["accepted", "ตกลง เปลี่ยนเป็น เมนู b"]);
  assert.ok(!JSON.stringify(raw.prepare("SELECT body, meta FROM order_messages").all()).includes("เมนู"), "ต้องเข้ารหัสก่อนเก็บ");
});

test("ไม่เปลี่ยน = ของเดิมอยู่ · อาหารพร้อมแล้วเสนอหรือตอบไม่ได้", async () => {
  const { id } = await call("own", "POST", "/swaps", { line_id: "l", menu_item_id: "b" });
  await call("cus", "POST", `/swaps/${id}/answer`, { accept: false });
  assert.equal(line().menu_item_id, "a");
  const again = await call("own", "POST", "/swaps", { line_id: "l", menu_item_id: "b" });
  raw.prepare("UPDATE orders SET status = 'ready'").run();
  await call("cus", "POST", `/swaps/${again.id}/answer`, { accept: true }, 409);
  await call("own", "POST", "/swaps", { line_id: "l", menu_item_id: "b" }, 409);
});

test("ร้านส่งจุดรับของได้ แต่ส่งการ์ด 'ถึงร้านแล้ว' แทนลูกค้าไม่ได้", async () => {
  await call("own", "POST", "/messages", { kind: "pickup", note: "เคาน์เตอร์หน้าร้าน", lat: 13.8, lng: 100.5 });
  await call("own", "POST", "/messages", { kind: "arrived" }, 400);
  const { messages } = await call("cus", "GET", "/messages");
  assert.deepEqual([messages[0].kind, messages[0].mine, messages[0].meta.note], ["pickup", false, "เคาน์เตอร์หน้าร้าน"]);
});
