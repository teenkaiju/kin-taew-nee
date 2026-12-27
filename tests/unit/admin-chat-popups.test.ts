/** การ์ดในแชทแอดมินที่กดได้: ออเดอร์ที่ร้านส่งมา และคำขอสิทธิ์ช่วยตั้งค่า (เจ้าของสั่ง 28 ธ.ค. 2569) */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";

const SHOP = "https://kin-taew-nee-shop.kintaewnee.workers.dev";
const ADMIN = "https://kin-taew-nee-admin.kintaewnee.workers.dev";
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
const T = Math.floor(Date.now() / 1000);

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: "https://x", ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  for (const u of ["own", "own2", "cus", "adm"]) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)").run(u, `${u}@x.co`, u, u === "adm" ? "admin" : "customer", T);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, T + 86400 * 80);
  }
  for (const [s, o] of [
    ["s1", "own"],
    ["s2", "own2"],
  ])
    raw
      .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES (?, ?, ?, 'x', 'x', 'approved', ?)")
      .run(s, o, `ร้าน ${s}`, T);
  raw
    .prepare(
      "INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, queue_no, qr_payload, qr_expires_at, phone, delivery_note, paid_at, created_at, updated_at) VALUES ('o1', 'QCUYT', 's1', 'cus', 'pickup', 'completed', 9999, 9999, 7, 'x', 1, '0899999999', 'หอ 5 ฝากยาม', ?, ?, ?)"
    )
    .run(T - 50, T - 100, T);
  raw
    .prepare(
      "INSERT INTO order_items (id, order_id, menu_item_id, name, price, qty, options_text, note) VALUES ('i1', 'o1', 'm', 'ข้าวมันไก่ทอด', 9999, 1, 'พิเศษ', 'ไม่ใส่ผัก')"
    )
    .run();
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
const card = (r: Record<string, any>, kind: string) => r.messages.filter((m: any) => m.kind === kind).at(-1);

test("ออเดอร์ที่ร้านส่งมา: แอดมินเห็นรายการและสถานะ ไม่เห็นเงินหรือข้อมูลลูกค้า · เปิดได้เฉพาะที่ร้านส่ง", async () => {
  await call(SHOP, "own", "POST", "/shop/support/messages", { kind: "order", order_id: "o1" });
  const m = card(await call(ADMIN, "adm", "GET", "/admin/support/s1"), "order");
  const { order } = await call(ADMIN, "adm", "GET", `/admin/support/s1/orders/${m.id}`);
  assert.equal(order.code, "QCUYT");
  assert.equal(order.queue_no, 7);
  assert.deepEqual(order.items, [{ name: "ข้าวมันไก่ทอด", qty: 1, options: "พิเศษ", note: "ไม่ใส่ผัก" }]);
  assert.doesNotMatch(JSON.stringify(order), /9999|สมชาย|หอ 5|ฝากยาม|total|price|slip_key|customer/);
  await call(ADMIN, "adm", "GET", `/admin/support/s2/orders/${m.id}`, undefined, 404);
  await call(ADMIN, "adm", "GET", "/admin/support/s1/orders/o1", undefined, 404);
  await call(SHOP, "own", "GET", `/admin/support/s1/orders/${m.id}`, undefined, 403);
});

test("ขอช่วยตั้งค่า: เป็นการ์ดในแชท สถานะตรงกันทั้งสองฝั่งทุกขั้น", async () => {
  const see = async () => {
    const shop = card(await call(SHOP, "own", "GET", "/shop/support"), "grant");
    const team = card(await call(ADMIN, "adm", "GET", "/admin/support/s1"), "grant");
    assert.deepEqual(shop.meta, team.meta);
    // แอปรุ่นเดิมโชว์เป็นข้อความระบบบรรทัดเดียว
    assert.deepEqual([shop.sender, shop.mine, team.mine], ["system", false, true]);
    assert.match(shop.body, /ขอสิทธิ์ช่วยตั้งค่าร้าน 1 ชั่วโมง/);
    return shop.meta;
  };
  const ask = () => call(ADMIN, "adm", "POST", "/admin/support/s1/grant-request");
  await ask();
  let g = await see();
  assert.equal(g.status, "requested");
  await call(SHOP, "own2", "POST", `/shop/support/grants/${g.grant}/accept`, undefined, 404);
  await call(SHOP, "own", "POST", `/shop/support/grants/${g.grant}/accept`);
  g = await see();
  assert.equal(g.status, "granted");
  assert.ok(g.expires_at > T + 3500);
  await call(SHOP, "own", "POST", `/shop/support/grants/${g.grant}/decline`, undefined, 404);
  raw.prepare("UPDATE help_grants SET expires_at = ? WHERE id = ?").run(T - 1, g.grant);
  assert.equal((await see()).status, "ended");

  await ask();
  await call(SHOP, "own", "POST", `/shop/support/grants/${(await see()).grant}/decline`);
  assert.equal((await see()).status, "declined");
  await ask();
  await call(ADMIN, "adm", "POST", "/admin/support/s1/grant-end");
  assert.equal((await see()).status, "cancelled");
  await ask();
  await call(SHOP, "own", "POST", `/shop/support/grants/${(await see()).grant}/accept`);
  await call(SHOP, "own", "POST", "/shop/support/grants/revoke");
  assert.equal((await see()).status, "revoked");
  await ask();
  await call(SHOP, "own", "POST", `/shop/support/grants/${(await see()).grant}/accept`);
  await call(ADMIN, "adm", "POST", "/admin/support/s1/close");
  assert.equal((await see()).status, "ended");
});
