import { test } from "node:test";
import assert from "node:assert/strict";
import { backupTable, encodeCell, expiredDays, partKey, restoreSql, type BackupManifest } from "../../shared/backup.ts";

test("ไม่สำรองตารางรหัสเข้าระบบและตารางระบบ", () => {
  for (const n of [
    "sessions",
    "app_grants",
    "widget_tokens",
    "email_codes",
    "push_subscriptions",
    "fcm_tokens",
    "slip_blobs",
    "d1_migrations",
    "sqlite_sequence",
    "_cf_KV",
  ])
    assert.equal(backupTable(n), false, n);
  for (const n of ["users", "orders", "shops", "token_ledger", "token_topups"]) assert.equal(backupTable(n), true, n);
});

test("ชื่อไฟล์เรียงตามลำดับได้", () => {
  assert.equal(partKey("2026-12-12", "orders", 3), "2026-12-12/orders/00003.json");
});

test("ลบชุดที่เก่ากว่า 30 วัน เก็บ 30 วันล่าสุดรวมวันนี้", () => {
  const days = ["2026-11-12", "2026-11-13", "2026-12-12", "junk"];
  assert.deepEqual(expiredDays(days, "2026-12-12"), ["2026-11-12"]);
});

test("ไฟล์ SQL กู้คืน: ลบก่อนแล้วใส่ใหม่ ใส่เครื่องหมายคำพูดถูก ไบต์เป็น hex", () => {
  const m: BackupManifest = {
    day: "2026-12-12",
    started_at: 1,
    finished_at: 2,
    migration: "0030_backup_runs.sql",
    schema: [],
    tables: [
      { name: "users", rows: 1, parts: [] },
      { name: "empty", rows: 0, parts: [] },
    ],
  };
  const sql = restoreSql(m, (t) => (t === "users" ? [{ id: "u1", name: "ร้าน 'ป้า'", n: 5, x: null, b: encodeCell(new Uint8Array([1, 255])) }] : []));
  assert.match(sql, /PRAGMA defer_foreign_keys = true;/);
  assert.match(sql, /DELETE FROM "empty";/);
  assert.match(sql, /INSERT INTO "users" \("id", "name", "n", "x", "b"\) VALUES \('u1', 'ร้าน ''ป้า''', 5, NULL, X'01ff'\) ON CONFLICT DO NOTHING;/);
  assert.ok(sql.indexOf('DELETE FROM "users"') < sql.indexOf('INSERT INTO "users"'));
});

// --- สำรองจริงบน D1 ปลอม (migration ทั้งหมด) + R2 ปลอม แล้วกู้คืนลงฐานใหม่ ---
import { makeD1 } from "./helpers/d1.ts";
import { runBackup } from "../../worker/services/backup.ts";
import type { Env } from "../../worker/types.ts";
import { planRestore } from "../../scripts/restore-plan.ts";

function fakeR2() {
  const store = new Map<string, string>();
  return {
    store,
    async put(key: string, body: string) {
      store.set(key, body);
    },
    async head(key: string) {
      return store.has(key) ? { key } : null;
    },
    async delete(keys: string | string[]) {
      for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k);
    },
    async list({ prefix = "", delimiter }: { prefix?: string; delimiter?: string; cursor?: string; limit?: number }) {
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
      const delimitedPrefixes = delimiter ? [...new Set(keys.map((k) => k.slice(0, k.indexOf(delimiter, prefix.length) + 1)).filter(Boolean))] : [];
      return { objects: delimiter ? [] : keys.map((key) => ({ key })), delimitedPrefixes, truncated: false };
    },
  };
}

// 2026-12-12 04:00 เวลาไทย
const T = Date.parse("2026-12-11T21:00:00Z") / 1000;

test("สำรองทีละรอบจนจบ เขียน manifest ลบชุดเก่า แล้วกู้คืนได้ข้อมูลเท่าเดิม", async () => {
  const { d1, raw } = makeD1();
  const r2 = fakeR2();
  const env = { DB: d1, BACKUPS: r2 } as unknown as Env;
  const ins = raw.prepare("INSERT INTO funnel_daily (day, step, n) VALUES (?, ?, ?)");
  for (let i = 0; i < 1300; i++) for (const step of ["view_shop", "add_cart"]) ins.run(`d${String(i).padStart(4, "0")}`, step, i);
  raw.exec("INSERT INTO platform_settings (key, value) VALUES ('backup_test', 'it''s ok') ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  r2.store.set("2026-11-01/users/00000.json", "[]"); // ชุดเก่ากว่า 30 วัน

  assert.deepEqual(await runBackup(env, T - 2 * 3600), { skipped: "before start hour" });
  let r: Record<string, unknown> = {};
  for (let i = 0; i < 20 && !r.done; i++) r = await runBackup(env, T + i * 300);
  assert.equal(r.done, true);
  assert.equal(r.pruned, 1);
  assert.ok(!r2.store.has("2026-11-01/users/00000.json"));
  assert.deepEqual(await runBackup(env, T + 9000), { skipped: "already ran today" });

  const manifest = JSON.parse(r2.store.get("2026-12-12/manifest.json")!) as BackupManifest;
  const funnel = manifest.tables.find((t) => t.name === "funnel_daily")!;
  assert.equal(funnel.rows, 2600);
  assert.equal(funnel.parts.length, 6);
  assert.ok(!manifest.tables.some((t) => t.name === "sessions"));
  const run = raw.prepare("SELECT status, rows FROM backup_runs WHERE day = '2026-12-12'").get() as { status: string; rows: number };
  assert.equal(run.status, "done");

  const sql = restoreSql(manifest, (name) => manifest.tables.find((t) => t.name === name)!.parts.flatMap((k) => JSON.parse(r2.store.get(k)!)));
  const fresh = makeD1().raw;
  fresh.exec(
    "INSERT INTO users (id, email, created_at) VALUES ('u-old', 'old@example.com', 1); INSERT INTO sessions (id, user_id, expires_at) VALUES ('s1', 'u-old', 9)"
  );
  fresh.exec(sql);
  assert.equal((fresh.prepare("SELECT COUNT(*) AS n FROM sessions").get() as { n: number }).n, 0);
  assert.equal((fresh.prepare("SELECT COUNT(*) AS n FROM funnel_daily").get() as { n: number }).n, 2600);
  assert.equal((fresh.prepare("SELECT value FROM platform_settings WHERE key = 'backup_test'").get() as { value: string }).value, "it's ok");
});

test("ไม่มีที่เก็บ R2 = ไม่สำรอง", async () => {
  const { d1 } = makeD1();
  assert.deepEqual(await runBackup({ DB: d1 } as unknown as Env, T), { skipped: "no R2" });
});

const jsonRows = (store: Map<string, string>, m: BackupManifest) => (name: string) =>
  m.tables.find((t) => t.name === name)!.parts.flatMap((k) => JSON.parse(store.get(k)!));
const finishBackup = async (env: Env, t = T) => {
  let r: Record<string, unknown> = {};
  for (let i = 0; i < 20 && !r.done; i++) r = await runBackup(env, t + i * 300);
  assert.equal(r.done, true, JSON.stringify(r));
};
const admins = (raw: ReturnType<typeof makeD1>["raw"]) => {
  for (const [id, role] of [
    ["adm1", "admin"],
    ["adm2", "admin"],
    ["cus", "customer"],
  ])
    raw.prepare("INSERT INTO users (id, email, role, created_at) VALUES (?, ?, ?, 1)").run(id, `${id}@example.com`, role);
};
const alerts = (raw: ReturnType<typeof makeD1>["raw"]) =>
  (raw.prepare("SELECT user_id, title FROM notifications ORDER BY user_id, title").all() as { user_id: string; title: string }[]).map(
    (n) => `${n.user_id} ${n.title}`
  );

test("ที่เก็บล้มทั้งคืน: แอดมินทุกคนได้แจ้งครั้งเดียว แล้วเตือนอีกครั้งตอน 9 โมง · กลับมาใช้ได้แล้วสำรองต่อจนเสร็จเอง", async () => {
  const { d1, raw } = makeD1();
  admins(raw);
  const r2 = fakeR2();
  const put = r2.put;
  r2.put = async () => {
    throw new Error("R2 down");
  };
  const env = { DB: d1, BACKUPS: r2 } as unknown as Env;
  const night = ["adm1 สำรองข้อมูลคืนนี้ติดขัด", "adm2 สำรองข้อมูลคืนนี้ติดขัด"];
  // 04:00 ถึง 08:55 ข้าม 07:00 ซึ่งเป็นวันใหม่ตามเวลา UTC ด้วย
  for (let i = 0; i < 60; i++) assert.equal(((await runBackup(env, T + i * 300)) as { failed?: string }).failed, "R2 down");
  assert.deepEqual(alerts(raw), night);
  for (let i = 60; i < 65; i++) await runBackup(env, T + i * 300);
  assert.deepEqual(alerts(raw), [night[0], "adm1 เมื่อคืนสำรองข้อมูลไม่เสร็จ", night[1], "adm2 เมื่อคืนสำรองข้อมูลไม่เสร็จ"]);

  r2.put = put;
  await finishBackup(env, T + 65 * 300);
  assert.deepEqual({ ...(raw.prepare("SELECT status, error FROM backup_runs").get() as object) }, { status: "done", error: null });
  assert.equal(alerts(raw).length, 4);
});

test("สำรองเสร็จตามปกติ: ไม่แจ้งใคร", async () => {
  const { d1, raw } = makeD1();
  admins(raw);
  const env = { DB: d1, BACKUPS: fakeR2() } as unknown as Env;
  await finishBackup(env);
  await runBackup(env, T + 6 * 3600);
  assert.deepEqual(alerts(raw), []);
});

test("ไม่มีที่เก็บเลย: 9 โมงแอดมินได้แจ้ง", async () => {
  const { d1, raw } = makeD1();
  admins(raw);
  for (const h of [0, 5, 6]) await runBackup({ DB: d1 } as unknown as Env, T + h * 3600);
  assert.equal(alerts(raw).length, 2);
});

test("ลบแถวระหว่างสำรอง: แถวที่เหลือไม่หายจากไฟล์", async () => {
  const { d1, raw } = makeD1();
  const r2 = fakeR2();
  const env = { DB: d1, BACKUPS: r2 } as unknown as Env;
  const ins = raw.prepare("INSERT INTO funnel_daily (day, step, n) VALUES (?, 'view_shop', 1)");
  for (let i = 0; i < 2400; i++) ins.run(`d${String(i).padStart(4, "0")}`);
  let cut = false;
  let r: Record<string, unknown> = {};
  for (let i = 0; i < 20 && !r.done; i++) {
    r = await runBackup(env, T + i * 300);
    if (cut || ![...r2.store.keys()].some((k) => k.includes("/funnel_daily/"))) continue;
    raw.exec("DELETE FROM funnel_daily WHERE day < 'd0300'");
    cut = true;
  }
  const m = JSON.parse(r2.store.get("2026-12-12/manifest.json")!) as BackupManifest;
  const days = new Set(jsonRows(r2.store, m)("funnel_daily").map((x: { day: string }) => x.day));
  for (let i = 300; i < 2400; i++) assert.ok(days.has(`d${String(i).padStart(4, "0")}`), String(i));
});

test("แผนกู้คืน: แยกไฟล์ตามฐาน ฐานหลักท้ายสุด ไม่กู้สถานะการสำรอง ตัดแถวซ้ำและแถวที่อ้างถึงของที่ไม่มี", async () => {
  const { d1, raw } = makeD1();
  admins(raw);
  const r2 = fakeR2();
  await finishBackup({ DB: d1, BACKUPS: r2 } as unknown as Env);
  const m = JSON.parse(r2.store.get("2026-12-12/manifest.json")!) as BackupManifest;
  assert.ok(!m.tables.some((t) => t.name === "backup_runs"));
  m.tables.push({ name: "backup_runs", rows: 0, parts: [] }); // ชุดสำรองเก่ายังมีตารางนี้
  const extra: Record<string, Record<string, string | number>[]> = {
    users: [{ id: "cus", email: "cus@example.com", created_at: 1 }],
    favorites: [{ user_id: "gone", shop_id: "gone", created_at: 1 }],
    notifications: [{ id: "n1", user_id: "cus", kind: "x", title: "a", body: "b", url: "/", created_at: 1 }],
  };
  for (const [name, rows] of Object.entries(extra)) m.tables.find((t) => t.name === name)!.rows += rows.length;
  const plan = planRestore(m, (name) => [...jsonRows(r2.store, m)(name), ...(extra[name] ?? [])]);

  assert.deepEqual(
    plan.steps.map((s) => s.database),
    ["kin-taew-nee-notices", "kin-taew-nee-stats", "kin-taew-nee-chat", "kin-taew-nee-archive", "kin-taew-nee-places", "kin-taew-nee"]
  );
  assert.deepEqual(plan.dropped, { users: 1, favorites: 1 });
  assert.deepEqual([plan.counts.users, plan.counts.favorites, plan.counts.notifications], [3, 0, 1]);
  const main = plan.steps.at(-1)!.sql;
  assert.doesNotMatch(main, /backup_runs/);
  assert.match(main, /DELETE FROM "notifications";/);
  assert.doesNotMatch(main, /INSERT INTO "notifications"/);
  assert.throws(() => planRestore(m, () => []), /ไฟล์สำรองไม่ครบ/);
});

test("กู้ลงฐานใหม่ในวันเดียวกัน: cron ไม่เขียนทับไฟล์สำรองที่ใช้กู้", async () => {
  const r2 = fakeR2();
  r2.store.set("2026-12-12/manifest.json", "ของเดิม");
  const { d1, raw } = makeD1();
  const env = { DB: d1, BACKUPS: r2 } as unknown as Env;
  assert.deepEqual(await runBackup(env, T), { skipped: "already in R2" });
  assert.deepEqual(await runBackup(env, T + 300), { skipped: "already ran today" });
  assert.deepEqual([...r2.store], [["2026-12-12/manifest.json", "ของเดิม"]]);
  assert.equal((raw.prepare("SELECT status FROM backup_runs").get() as { status: string }).status, "done");
});

test("ลบชุดเก่าไม่สำเร็จ: ชุดใหม่ยังนับว่าเสร็จ และไม่แจ้งใคร", async () => {
  const { d1, raw } = makeD1();
  admins(raw);
  const r2 = fakeR2();
  r2.list = async () => {
    throw new Error("list down");
  };
  const quiet = console.error;
  console.error = () => {};
  try {
    await finishBackup({ DB: d1, BACKUPS: r2 } as unknown as Env);
  } finally {
    console.error = quiet;
  }
  assert.equal((raw.prepare("SELECT status FROM backup_runs").get() as { status: string }).status, "done");
  assert.deepEqual(alerts(raw), []);
});
