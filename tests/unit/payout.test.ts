// เปลี่ยนบัญชีรับเงินของร้าน: เปลี่ยนได้ทันที แต่เก็บประวัติและแจ้งเจ้าของเสมอ
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";

const ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev";
const pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

test("พร้อมเพย์ร้านเปลี่ยน: เก็บประวัติแบบเข้ารหัส แจ้งเจ้าของ เห็นแค่เลขท้าย · ไม่เปลี่ยน = ไม่เก็บ · พนักงานและโหมดช่วยแก้ดูไม่ได้", async () => {
  const { raw, d1 } = makeD1();
  const env = {
    DB: d1,
    APP_URL: ORIGIN,
    DEV_LOGIN: "true",
    DEMO_LOGIN: "true",
    DATA_KEY: btoa("k".repeat(32)),
    ASSETS: { fetch: async () => new Response("asset") },
  };
  const call = async (method: string, path: string, key?: string, body?: unknown) => {
    const headers: Record<string, string> = { "Content-Type": "application/json", "CF-Connecting-IP": "10.14.0.1", "X-Client": "app" };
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
    const r = await call("POST", "/api/auth/dev", undefined, { email, name: "ทดสอบ", platform: "ios", device_name: "iPhone ของแดง" });
    return { key: String(r.json.access_token), id: String((await call("GET", "/api/me", r.json.access_token)).json.user.id) };
  };
  const owner = await login("owner@example.com");
  const staff = await login("staff@example.com");
  raw
    .prepare(
      "INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1', ?, 'ร้าน', '0811111111', 'แดง ใจดี', 'approved', 1)"
    )
    .run(owner.id);
  raw.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, created_at) VALUES ('st', 's1', ?, 'front', 1)").run(staff.id);
  // ปิดแจ้งเตือนหมวดการเงินไว้ ก็ยังต้องได้
  raw.prepare(`UPDATE users SET notify_prefs = '{"shop":{"money":false}}' WHERE id = ?`).run(owner.id);
  const notes = () => raw.prepare("SELECT body FROM notifications WHERE kind = 'payout_changed'").all() as { body: string }[];

  // ปิดครบทุกวิธีรับไม่ได้ ทั้งส่งมาพร้อมกันและปิดทีละแบบ
  assert.equal((await call("PATCH", "/api/shop", owner.key, { accept_pickup: false, accept_delivery: false, accept_dinein: false })).status, 400);
  assert.equal((await call("PATCH", "/api/shop", owner.key, { accept_pickup: true, accept_delivery: false, accept_dinein: false })).status, 200);
  assert.equal((await call("PATCH", "/api/shop", owner.key, { accept_pickup: false })).status, 400);
  assert.equal((await call("PATCH", "/api/shop", owner.key, { accept_dinein: true, accept_pickup: false })).status, 200);

  // บันทึกหน้าตั้งค่าทั้งหน้าโดยไม่ได้แก้เลข
  await call("PATCH", "/api/shop", owner.key, { phone: "02", promptpay_id: "081-111-1111", promptpay_name: "แดง ใจดี" });
  assert.equal(notes().length, 0);

  assert.equal((await call("PATCH", "/api/shop", owner.key, { promptpay_id: "0899994321", promptpay_name: "คนอื่น" })).status, 200);
  assert.equal(notes().length, 1);
  assert.match(notes()[0].body, /คนอื่น ลงท้าย 4321 จากiPhone ของแดง/);
  const row = raw.prepare("SELECT * FROM payout_changes").get() as Record<string, any>;
  assert.equal(row.user_id, owner.id);
  assert.match(row.new_id, /^enc1:/);

  const h = (await call("GET", "/api/shop/payout-history", owner.key)).json.changes;
  assert.deepEqual([h.length, h[0].old_tail, h[0].new_tail, h[0].device], [1, "1111", "4321", "iPhone ของแดง"]);
  assert.doesNotMatch(JSON.stringify(h), /0899994321|0811111111/);
  assert.equal((await call("GET", "/api/shop/payout-history", staff.key)).status, 403);
});
