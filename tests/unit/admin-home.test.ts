import { test } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { makeD1 } from "./helpers/d1.ts";
import type { AppEnv } from "../../worker/types.ts";
import homeRoutes from "../../worker/routes/admin-home.ts";

const T = Math.floor(Date.now() / 1000);

function setup() {
  const db = makeD1();
  const run = (sql: string) => db.raw.exec(sql);
  run(`INSERT INTO users (id, email, name, role, created_at) VALUES ('a', 'a@x.co', 'แอดมิน', 'admin', 1), ('o', 'o@x.co', 'ป้านิด', 'customer', 1), ('c', 'c@x.co', 'มะลิ', 'customer', 1);
    INSERT INTO shops (id, owner_id, name, phone, promptpay_id, promptpay_name, status, created_at, approved_at) VALUES
      ('s1', 'o', 'ข้าวมันไก่ 100%', '0811111111', '0899999999', 'นิด ลับ', 'approved', 1, ${T - 100}), ('s2', 'o', 'ร้านใหม่', '', '', '', 'pending', ${T - 50}, NULL);
    INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at, demo_only) VALUES ('demo', 'o', 'ร้านทดลอง', '', '', 'pending', 1, 1);
    INSERT INTO token_topups (id, shop_id, amount, qr_payload, status, created_at) VALUES ('t1', 's1', 300, '', 'pending', ${T - 900});
    INSERT INTO help_grants (id, shop_id, requested_by, status, requested_at, expires_at) VALUES ('g1', 's1', 'a', 'granted', ${T - 10}, ${T + 3000}), ('g2', 's2', 'a', 'granted', 1, ${T - 5});`);
  const app = new Hono<AppEnv>();
  let who = "a";
  app.use("*", async (c, next) => {
    c.set("user", db.raw.prepare("SELECT * FROM users WHERE id = ?").get(who) as never);
    await next();
  });
  app.route("/", homeRoutes);
  return { run, get: async (path: string, as = "a") => ((who = as), app.request(path, {}, { DB: db.d1 } as never)) };
}

test("งานที่รอ: เรื่องด่วนก่อน แล้วตามที่รอมานาน · ไม่มีร้านทดลองและสิทธิ์หมดเวลา", async () => {
  const { get } = setup();
  const { tasks } = (await (await get("/tasks")).json()) as { tasks: { kind: string; id: string; urgent: boolean }[] };
  assert.deepEqual(
    tasks.map((x) => `${x.kind}:${x.id}`),
    ["help:s1", "topup:t1", "shop:s2"]
  );
  assert.deepEqual(
    tasks.map((x) => x.urgent),
    [true, false, false]
  );
});

test("รายละเอียดร้านและค้นหา: ไม่มีเลขหรือชื่อพร้อมเพย์ · คนอื่นเรียกไม่ได้", async () => {
  const { get } = setup();
  const text = await (await get("/shop/s1")).text();
  assert.match(text, /ข้าวมันไก่/);
  assert.doesNotMatch(text, /0899999999|นิด ลับ|promptpay/);
  assert.equal((await get("/shop/none")).status, 404);
  assert.equal((await get("/shop/s1", "c")).status, 403);
  assert.equal((await get("/tasks", "c")).status, 403);
  const find = async (q: string) => (await (await get(`/search?q=${encodeURIComponent(q)}`)).json()) as { shops: unknown[]; users: unknown[] };
  assert.equal((await find("มะลิ")).users.length, 1);
  assert.equal((await find("100%")).shops.length, 1);
  assert.equal((await find("%%")).shops.length, 0, "เครื่องหมาย % ไม่ใช่คำค้นกว้าง");
});

test("จบแล้ว: บิลที่จ่ายแล้วขึ้นด้วย · บิลช่วงใช้ฟรีไม่ขึ้น", async () => {
  const { get, run } = setup();
  run(`INSERT INTO platform_fees (id, shop_id, month, completed_orders, tier, fee, status, due_at, paid_at, created_at, free) VALUES
    ('f1', 's1', '2026-11', 40, 1, 500, 'paid', 1, ${T - 60}, 1, 0), ('f2', 's1', '2026-10', 40, 1, 0, 'paid', 1, ${T - 60}, 1, 1)`);
  const { done } = (await (await get("/tasks/done")).json()) as { done: { kind: string; id: string; result: string }[] };
  assert.deepEqual(
    done.map((x) => `${x.kind}:${x.id}:${x.result}`),
    ["bill:f1:paid", "shop:s1:approved"]
  );
});
