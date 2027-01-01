import { test } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { makeD1 } from "./helpers/d1.ts";
import customer from "../../worker/routes/customer.ts";
import engage from "../../worker/routes/engage.ts";

const now = Math.floor(Date.now() / 1000);

function setup() {
  const { d1, raw } = makeD1();
  for (const id of ["me", "other", "owner"]) raw.prepare("INSERT INTO users (id, email, created_at) VALUES (?, ?, 0)").run(id, `${id}@example.com`);
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', 'owner', 'ร้าน', 'x', 'x', 'approved', 0)")
    .run();
  const order = (id: string, who: string) =>
    raw
      .prepare(
        `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at)
         VALUES (?, ?, 's1', ?, 'pickup', 'completed', 100, 100, '', 0, ?, ?)`
      )
      .run(id, id, who, now, now);
  order("o1", "me");
  order("o2", "me");
  order("o3", "other");
  raw.prepare("INSERT INTO reviews (order_id, shop_id, customer_id, rating, created_at) VALUES ('o1', 's1', 'me', 4, ?)").run(now);
  const app = new Hono<any>();
  app.use("*", async (c, next) => {
    c.set("user", { id: "me" });
    await next();
  });
  app.route("/", customer);
  app.route("/", engage);
  const get = async (path: string) => (await app.request(path, {}, { DB: d1 })).json() as any;
  return { raw, get };
}

test("ออเดอร์ที่ผ่านมาบอกดาวที่เราให้ไว้ · ยังไม่ให้ = null", async () => {
  const { get } = setup();
  const { orders } = await get("/orders");
  assert.deepEqual(Object.fromEntries(orders.map((o: any) => [o.id, o.my_rating])), { o1: 4, o2: null });
});

test("แจ้งเตือนบอกร้านของเรื่องนั้น · ออเดอร์ของคนอื่นและเรื่องที่ไม่เกี่ยวกับร้าน = null", async () => {
  const { raw, get } = setup();
  const add = (id: string, url: string) =>
    raw.prepare("INSERT INTO notifications (id, user_id, kind, title, body, url, created_at) VALUES (?, 'me', 'chat', 't', '', ?, ?)").run(id, url, now);
  add("order", "/o/o1?chat=1");
  add("ask", "/s/s1/ask");
  add("theirs", "/o/o3");
  add("team", "/chat/team");
  const { notifications } = await get("/notifications");
  assert.deepEqual(Object.fromEntries(notifications.map((n: any) => [n.id, n.shop_id])), { order: "s1", ask: "s1", theirs: null, team: null });
});
