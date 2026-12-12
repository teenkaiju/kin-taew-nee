import { test } from "node:test";
import assert from "node:assert/strict";
import { backupTable, encodeCell, expiredDays, partKey, restoreSql, type BackupManifest } from "../../shared/backup.ts";

test("ไม่สำรองตารางรหัสเข้าระบบและตารางระบบ", () => {
  for (const n of ["sessions", "app_grants", "push_subscriptions", "slip_blobs", "d1_migrations", "sqlite_sequence", "_cf_KV"])
    assert.equal(backupTable(n), false, n);
  for (const n of ["users", "orders", "shops", "token_ledger", "backup_runs"]) assert.equal(backupTable(n), true, n);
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
  assert.match(sql, /INSERT INTO "users" \("id", "name", "n", "x", "b"\) VALUES \('u1', 'ร้าน ''ป้า''', 5, NULL, X'01ff'\);/);
  assert.ok(sql.indexOf('DELETE FROM "users"') < sql.indexOf('INSERT INTO "users"'));
});

// --- สำรองจริงบน D1 ปลอม (migration ทั้งหมด) + R2 ปลอม แล้วกู้คืนลงฐานใหม่ ---
import { makeD1 } from "./helpers/d1.ts";
import { runBackup } from "../../worker/services/backup.ts";
import type { Env } from "../../worker/types.ts";

function fakeR2() {
  const store = new Map<string, string>();
  return {
    store,
    async put(key: string, body: string) {
      store.set(key, body);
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
