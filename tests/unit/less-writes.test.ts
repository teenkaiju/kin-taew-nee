/** ลดการเขียนและเตือนซ้ำ: สลิปค้าง นาทีต่อคิว เปิดอ่านแชท และตัววัดโควตา */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { refreshAutoQueueMinutes, remindStaleSlips } from "../../worker/services/queue.ts";
import { quotaUse, warnQuota } from "../../worker/services/quota.ts";
import { QUOTA_MAX, quotaLevel } from "../../shared/quota.ts";

const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const HOUR = 3600;
/** ต้นชั่วโมงพอดี */
const T = Math.floor(Date.now() / 1000 / HOUR) * HOUR;
const jobs: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => jobs.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: any;

const order = (id: string, over: Record<string, unknown> = {}) => {
  const row = {
    id,
    code: id.toUpperCase(),
    shop_id: "s1",
    customer_id: "cus",
    status: "slip_review",
    method: "pickup",
    total: 5000,
    subtotal: 5000,
    created_at: T,
    updated_at: T,
    qr_payload: "",
    qr_expires_at: T,
    ...over,
  };
  const cols = (raw.prepare("PRAGMA table_info(orders)").all() as { name: string }[]).map((c) => c.name);
  const use = Object.entries(row).filter(([k]) => cols.includes(k));
  raw.prepare(`INSERT INTO orders (${use.map(([k]) => k).join(",")}) VALUES (${use.map(() => "?").join(",")})`).run(...(use.map(([, v]) => v) as string[]));
};
const notes = (kind: string) => (raw.prepare("SELECT COUNT(*) n FROM notifications WHERE kind = ?").get(kind) as { n: number }).n;

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: CUS, ADMIN_EMAILS: "", DEV_LOGIN: "false", DATA_KEY: Buffer.alloc(32, 7).toString("base64") };
  for (const u of ["own", "cus", "adm"]) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)").run(u, `${u}@x.co`, u, u === "adm" ? "admin" : "customer", T);
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, T + 89 * 86400);
  }
  raw.prepare("INSERT INTO shops (id, owner_id, name, promptpay_id, promptpay_name, status, created_at) VALUES ('s1','own','ร้าน','x','x','approved',?)").run(T);
});

test("สลิปค้าง: ชั่วโมงแรกทุก 10 นาที จากนั้นชั่วโมงละครั้ง ครบ 24 ชม. หยุด", async () => {
  order("o1", { slip_uploaded_at: T });
  const at: number[] = [];
  // cron ทุก 5 นาที คลาดได้ไม่กี่วินาที
  for (let i = 1; i <= (3 * 86400) / 300; i++) {
    const t = T + i * 300 + (i % 3);
    if ((await remindStaleSlips(env, t)).orders) at.push(Math.round((t - T) / 60));
  }
  assert.deepEqual(
    at.slice(0, 6),
    [10, 20, 30, 40, 50, 60].map((m, i) => at[i] ?? m)
  );
  assert.ok(at.filter((m) => m <= 60).length >= 5, "ชั่วโมงแรกยังถี่เท่าเดิม");
  const later = at.filter((m) => m > 60);
  assert.ok(
    later.every((m, i) => i === 0 || m - later[i - 1] === 60),
    `ห่างชั่วโมงละครั้ง: ${later}`
  );
  assert.ok(at.at(-1)! <= 24 * 60, "หยุดเมื่อครบ 24 ชม.");
  assert.equal(notes("slip_stale"), at.length);
  assert.ok(at.length < 32, `ทั้งหมด ${at.length} ครั้ง`);
});

test("นาทีต่อคิว: เขียนเฉพาะตอนค่าเปลี่ยน และทำรอบแรกของชั่วโมง", async () => {
  for (let i = 0; i < 25; i++) order(`r${i}`, { status: "completed", ready_at: T - 5 * HOUR + i * 300 });
  assert.deepEqual(await refreshAutoQueueMinutes(env, T + 600), { shops: 0 });
  assert.deepEqual(await refreshAutoQueueMinutes(env, T + 5), { shops: 1 });
  assert.equal((raw.prepare("SELECT queue_minutes_auto m FROM shops").get() as { m: number }).m, 5);
  assert.deepEqual(await refreshAutoQueueMinutes(env, T + HOUR + 5), { shops: 0 }, "ค่าเดิมไม่เขียนซ้ำ");
});

test("เปิดห้องแชทออเดอร์ซ้ำ: เขียนว่าอ่านแล้วเฉพาะตอนมีข้อความใหม่ของอีกฝั่ง", async () => {
  order("o1", { status: "preparing", chat_seen_customer: 0 });
  const seen = () => (raw.prepare("SELECT chat_seen_customer s FROM orders").get() as { s: number }).s;
  const open = async () => {
    const r = await worker.fetch(new Request(`${CUS}/api/orders/o1/messages`, { headers: { Cookie: "ktn_sid=t-cus", Origin: CUS } }) as never, env, ctx);
    assert.equal(r.status, 200);
  };
  await open();
  assert.equal(seen(), 0, "ไม่มีข้อความ ไม่ต้องเขียน");
  raw.prepare("INSERT INTO order_messages (id, order_id, sender, body, created_at) VALUES ('m1','o1','shop','สวัสดี',?)").run(Math.floor(Date.now() / 1000) - 5);
  await open();
  const first = seen();
  assert.ok(first > 0, "ข้อความใหม่ของร้าน = อ่านแล้ว");
  raw.prepare("UPDATE orders SET chat_seen_customer = chat_seen_customer - 2").run();
  await open();
  assert.equal(seen(), first - 2, "อ่านไปแล้วไม่เขียนซ้ำ");
  const r = await worker.fetch(new Request(`${CUS}/api/orders/o1`, { headers: { Cookie: "ktn_sid=t-cus", Origin: CUS } }) as never, env, ctx);
  const d = (await r.json()) as any;
  assert.deepEqual([d.order.id, d.shop.id, d.chat_unread, d.extras_total, d.refund, d.rounds.length], ["o1", "s1", 0, 0, null, 0]);
});

test("โควตา: ไม่ผูกกุญแจเห็นแค่พื้นที่ · ถึง 60% และ 90% เตือนระดับละครั้งต่อวัน", async () => {
  assert.equal(quotaLevel("writes", 59_999), 0);
  assert.equal(quotaLevel("writes", 60_000), 60);
  assert.equal(quotaLevel("size", QUOTA_MAX.size), 90);
  const none = await quotaUse(env, T);
  assert.deepEqual([none.linked, Object.keys(none.use)], [false, ["size"]]);
  Object.assign(env, { CF_ANALYTICS_TOKEN: "x", CF_ACCOUNT_ID: "y" });
  let requests = 65_000;
  const ask = (async () =>
    Response.json({
      data: {
        viewer: {
          accounts: [
            {
              d1AnalyticsAdaptiveGroups: [{ sum: { rowsRead: 10, rowsWritten: 20 } }],
              workersInvocationsAdaptive: [
                { sum: { requests }, dimensions: { scriptName: "kin-taew-nee" } },
                { sum: { requests: 90_000 }, dimensions: { scriptName: "kin-taew-nee-admin" } },
              ],
            },
          ],
        },
      },
    })) as unknown as typeof fetch;
  assert.deepEqual((await quotaUse(env, T, ask)).use, { size: 0, requests: 65_000, reads: 10, writes: 20 });
  const day = Math.floor(T / 86400) * 86400;
  assert.deepEqual(await warnQuota(env, day, ask), { warned: 1 });
  assert.deepEqual(await warnQuota(env, day + HOUR, ask), { warned: 0 });
  requests = 95_000;
  assert.deepEqual(await warnQuota(env, day + 2 * HOUR, ask), { warned: 1 });
  assert.deepEqual(await warnQuota(env, day + 86400, ask), { warned: 1 }, "วันใหม่เตือนใหม่");
  assert.equal(notes("admin_quota"), 3);
  const broken = (async () => {
    throw new Error("offline");
  }) as unknown as typeof fetch;
  assert.deepEqual(await quotaUse(env, T, broken), { linked: true, use: { size: 0 } });
});
