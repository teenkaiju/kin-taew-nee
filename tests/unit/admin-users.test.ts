// ผู้ใช้และธง: แอดมินที่สั่งอาหารขึ้นในรายการพร้อมบทบาท แต่ตั้งธงหรือระงับไม่ได้
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
const pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

test("แอดมินที่เคยสั่งขึ้นในรายการลูกค้า · ที่ไม่เคยสั่งไม่ขึ้น · จัดการไม่ได้", async () => {
  const { raw, d1 } = makeD1();
  const env = { DB: d1, APP_URL: ORIGIN, DEV_LOGIN: "true", DATA_KEY: btoa("k".repeat(32)), ASSETS: { fetch: async () => new Response("asset") } };
  const call = async (method: string, path: string, key?: string, body?: unknown) => {
    const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": "10.14.0.2", "X-Client": "app" };
    if (key) headers.Authorization = `Bearer ${key}`;
    const res = await worker.fetch(
      new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }) as never,
      env as never,
      ctx
    );
    while (pending.length) await Promise.all(pending.splice(0));
    return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, any> };
  };
  const login = async (email: string) => {
    const r = await call("POST", "/api/auth/dev", undefined, { email, name: email.split("@")[0], platform: "ios", device_name: "t" });
    return { key: String(r.json.access_token), id: String((await call("GET", "/api/me", r.json.access_token)).json.user.id) };
  };
  const boss = await login("boss@example.com");
  const eats = await login("eats@example.com");
  const cust = await login("cust@example.com");
  raw.prepare("UPDATE users SET role = 'admin' WHERE id IN (?, ?)").run(boss.id, eats.id);
  raw.prepare("UPDATE users SET is_demo = 1 WHERE id = ?").run(cust.id);
  raw
    .prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', ?, 'ร้าน', '1', 'ก', 'approved', 1)")
    .run(boss.id);
  raw
    .prepare(
      `INSERT INTO orders (id, code, shop_id, customer_id, method, status, subtotal, total, qr_payload, qr_expires_at, created_at, updated_at)
       VALUES ('o1', 'O1', 's1', ?, 'pickup', 'completed', 100, 100, 'x', 1, 1, 1)`
    )
    .run(eats.id);
  const r = (await call("GET", "/api/admin/users", boss.key)).json;
  const rows = r.users.map((u: any) => [u.id, u.role, u.is_demo]).sort();
  assert.deepEqual(
    rows,
    [
      [eats.id, "admin", 0],
      [cust.id, "customer", 1],
    ].sort()
  );
  assert.equal(r.counts.all_count, 2);
  assert.equal((await call("GET", `/api/admin/users/${eats.id}`, boss.key)).json.user.orders, 1);
  assert.equal((await call("GET", `/api/admin/users/${boss.id}`, boss.key)).status, 404);
  assert.equal((await call("POST", `/api/admin/users/${eats.id}/action`, boss.key, { action: "suspend", note: "x" })).status, 404);
});
