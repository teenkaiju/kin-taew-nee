/**
 * สำรองข้อมูลทุกคืน (cron ทุก 5 นาที): หลังตี 3 เวลาไทยเริ่มรอบของวันนั้น แล้วทยอยส่งออกทีละ BACKUP_ROWS_PER_RUN แถว
 * เป็นไฟล์ JSON ใน R2 kin-taew-nee-backups (binding BACKUPS) จบแล้วเขียน manifest และลบชุดที่เก่ากว่า BACKUP_KEEP_DAYS วัน
 * ล้มกลางทาง = แจ้งแอดมินคืนละครั้ง แล้วรอบถัดไปทำต่อจากจุดเดิมเอง · ถึง BACKUP_LATE_HOUR แล้วยังไม่เสร็จ = เตือนอีกครั้ง
 */
import type { Env } from "../types.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { notifyAdmins } from "./admin-alerts.ts";
import { onceFor } from "./db-move.ts";
import {
  BACKUP_KEEP_DAYS,
  BACKUP_LATE_HOUR,
  BACKUP_PAGE,
  BACKUP_ROWS_PER_RUN,
  BACKUP_START_HOUR,
  backupTable,
  encodeCell,
  expiredDays,
  manifestKey,
  partKey,
  type BackupManifest,
} from "../../shared/backup.ts";

type Run = {
  day: string;
  status: "running" | "done" | "failed";
  tables: string;
  table_idx: number;
  row_offset: number;
  counts: string;
  rows: number;
  bytes: number;
  started_at: number;
};

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;
const bkkHour = (t: number) => new Date((t + 7 * 3600) * 1000).getUTCHours();

async function tableNames(env: Env) {
  const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all<{ name: string }>();
  return results.map((r) => r.name).filter(backupTable);
}

/** cron ทุก 5 นาที: ทำสำรองต่อ แล้วเช็กว่าเลยเวลาแล้วยังไม่เสร็จไหม */
export async function runBackup(env: Env, t: number) {
  const out = await stepBackup(env, t);
  if (bkkHour(t) >= BACKUP_LATE_HOUR) await warnLate(env, bkkDay(t));
  return out;
}

/** ถึงเวลาแล้วคืนนี้ยังไม่มีชุดสำรองที่เสร็จ (ล้มซ้ำ ค้าง ไม่ได้เริ่ม หรือไม่มีที่เก็บ) → เตือนวันละครั้ง พ้นช่วงไม่รบกวนแล้วจึงได้ Push ด้วย */
async function warnLate(env: Env, day: string) {
  const run = await env.DB.prepare("SELECT status FROM backup_runs WHERE day = ?").bind(day).first<{ status: string }>();
  if (run?.status === "done" || !(await onceFor(env, "backup_late", day))) return;
  await notifyAdmins(env, "quota", {
    title: ["เมื่อคืนสำรองข้อมูลไม่เสร็จ", "Last night's backup did not finish"],
    body: [
      `ถึง ${BACKUP_LATE_HOUR} โมงแล้วยังไม่มีไฟล์สำรองของวันที่ ${day} · เปิดหน้าสถานะระบบเพื่อดูสาเหตุ`,
      `No finished backup for ${day} by ${BACKUP_LATE_HOUR}:00 · open System status for the reason`,
    ],
    url: "/admin/system",
  });
}

async function stepBackup(env: Env, t: number) {
  const bucket = env.BACKUPS;
  if (!bucket) return { skipped: "no R2" };
  const day = bkkDay(t);

  // คืนนี้ล้มไปแล้ว: ทำต่อจากจุดที่บันทึกไว้
  await env.DB.prepare("UPDATE backup_runs SET status = 'running' WHERE day = ? AND status = 'failed'").bind(day).run();
  let run = await env.DB.prepare("SELECT * FROM backup_runs WHERE status = 'running' ORDER BY day LIMIT 1").first<Run>();
  if (!run) {
    if (bkkHour(t) < BACKUP_START_HOUR) return { skipped: "before start hour" };
    // เพิ่งกู้คืนลงฐานใหม่: ชุดของวันนี้มีอยู่แล้วแต่ฐานใหม่ไม่รู้ ห้ามเขียนทับไฟล์ที่ใช้กู้คืน
    const known = await env.DB.prepare("SELECT 1 FROM backup_runs WHERE day = ?").bind(day).first();
    if (!known && (await bucket.head(manifestKey(day)))) {
      await env.DB.prepare("INSERT OR IGNORE INTO backup_runs (day, status, tables, started_at, finished_at) VALUES (?, 'done', '[]', ?, ?)")
        .bind(day, t, t)
        .run();
      return { skipped: "already in R2" };
    }
    const tables = await tableNames(env);
    const ins = await env.DB.prepare("INSERT OR IGNORE INTO backup_runs (day, status, tables, started_at) VALUES (?, 'running', ?, ?)")
      .bind(day, JSON.stringify(tables), t)
      .run();
    if (!ins.meta.changes) return { skipped: "already ran today" };
    run = await env.DB.prepare("SELECT * FROM backup_runs WHERE day = ?").bind(day).first<Run>();
    if (!run) return { skipped: "no run" };
  }

  // กันรอบ cron ที่ซ้อนกันทำงานชุดเดียวกัน
  const lock = await env.DB.prepare("UPDATE backup_runs SET lock_until = ? WHERE day = ? AND status = 'running' AND (lock_until IS NULL OR lock_until < ?)")
    .bind(t + 240, run.day, t)
    .run();
  if (!lock.meta.changes) return { skipped: "locked" };

  const tables: string[] = JSON.parse(run.tables);
  const counts: Record<string, number> = JSON.parse(run.counts);
  // row_offset = rowid สุดท้ายที่เขียนแล้ว: มีคนสั่งหรือลบระหว่างสำรองก็ไม่ซ้ำและไม่ข้ามแถว
  let { table_idx: idx, row_offset: after, rows, bytes } = run;
  let done = 0;
  try {
    while (idx < tables.length && done < BACKUP_ROWS_PER_RUN) {
      const table = tables[idx];
      const exists = await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").bind(table).first();
      const page = exists
        ? (
            await env.DB.prepare(`SELECT rowid AS _row, * FROM ${ident(table)} WHERE rowid > ? ORDER BY rowid LIMIT ?`)
              .bind(after, BACKUP_PAGE)
              .all<Record<string, unknown> & { _row: number }>()
          ).results
        : [];
      if (page.length) {
        const body = JSON.stringify(page.map(({ _row, ...r }) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, encodeCell(v)]))));
        // ทุกไฟล์ก่อนหน้าเต็ม BACKUP_PAGE แถวเสมอ จึงคำนวณลำดับไฟล์จากจำนวนแถวได้
        const part = Math.floor((counts[table] ?? 0) / BACKUP_PAGE);
        await bucket.put(partKey(run.day, table, part), body, { httpMetadata: { contentType: "application/json" } });
        bytes += new TextEncoder().encode(body).byteLength;
        rows += page.length;
        done += page.length;
        counts[table] = (counts[table] ?? 0) + page.length;
      } else counts[table] ??= 0;
      if (page.length < BACKUP_PAGE) {
        idx++;
        after = 0;
      } else after = page[page.length - 1]._row;
    }
    await env.DB.prepare("UPDATE backup_runs SET table_idx = ?, row_offset = ?, counts = ?, rows = ?, bytes = ?, error = NULL, lock_until = NULL WHERE day = ?")
      .bind(idx, after, JSON.stringify(counts), rows, bytes, run.day)
      .run();
    if (idx < tables.length) return { day: run.day, rows, progress: `${idx}/${tables.length}` };
    return await finish(env, bucket, run, tables, counts, rows, bytes, t);
  } catch (e) {
    const error = e instanceof Error ? e.message.slice(0, 300) : "ผิดพลาด";
    await env.DB.prepare("UPDATE backup_runs SET status = 'failed', error = ?, finished_at = ?, lock_until = NULL WHERE day = ?").bind(error, t, run.day).run();
    const at = `${Math.min(idx + 1, tables.length)}/${tables.length}`;
    if (await onceFor(env, "backup_failed", run.day))
      await notifyAdmins(env, "quota", {
        title: ["สำรองข้อมูลคืนนี้ติดขัด", "Tonight's backup hit a problem"],
        body: [
          `หยุดที่ตาราง ${at}: ${error} · ระบบลองต่อเองทุก 5 นาที ข้อมูลจริงไม่กระทบ`,
          `Stopped at table ${at}: ${error} · it retries every 5 minutes, live data is not affected`,
        ],
        url: "/admin/system",
      });
    return { day: run.day, failed: error };
  }
}

async function finish(env: Env, bucket: R2Bucket, run: Run, tables: string[], counts: Record<string, number>, rows: number, bytes: number, t: number) {
  const [schema, migration] = await Promise.all([
    env.DB.prepare("SELECT name, sql FROM sqlite_master WHERE type IN ('table', 'index') AND sql IS NOT NULL ORDER BY type DESC, name").all<{
      name: string;
      sql: string;
    }>(),
    env.DB.prepare("SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1")
      .first<{ name: string }>()
      .catch(() => null),
  ]);
  const manifest: BackupManifest = {
    day: run.day,
    started_at: run.started_at,
    finished_at: t,
    migration: migration?.name ?? null,
    schema: schema.results.filter((s) => !s.name.startsWith("sqlite_") && !s.name.startsWith("_cf_")),
    tables: tables.map((name) => {
      const n = counts[name] ?? 0;
      return { name, rows: n, parts: Array.from({ length: Math.ceil(n / BACKUP_PAGE) }, (_, i) => partKey(run.day, name, i)) };
    }),
  };
  await bucket.put(manifestKey(run.day), JSON.stringify(manifest), { httpMetadata: { contentType: "application/json" } });
  await env.DB.prepare("UPDATE backup_runs SET status = 'done', finished_at = ? WHERE day = ?").bind(t, run.day).run();
  // ลบชุดเก่าพลาดไม่ทำให้ชุดใหม่นับว่าล้ม · คืนถัดไปลบซ้ำเอง
  const pruned = await prune(env, bucket, bkkDay(t)).catch((e) => {
    console.error("backup prune failed", e);
    return -1;
  });
  return { day: run.day, done: true, rows, bytes, pruned };
}

/** ลบชุดสำรองที่เก่ากว่า BACKUP_KEEP_DAYS วัน (ไฟล์ใน R2 + แถวใน backup_runs) */
async function prune(env: Env, bucket: R2Bucket, today: string) {
  const days: string[] = [];
  let cursor: string | undefined;
  do {
    const list = await bucket.list({ delimiter: "/", cursor });
    days.push(...list.delimitedPrefixes.map((p) => p.replace(/\/$/, "")));
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  const old = expiredDays(days, today);
  for (const day of old) {
    let c: string | undefined;
    do {
      const list = await bucket.list({ prefix: `${day}/`, cursor: c, limit: 1000 });
      const keys = list.objects.map((o) => o.key);
      if (keys.length) await bucket.delete(keys);
      c = list.truncated ? list.cursor : undefined;
    } while (c);
  }
  await env.DB.prepare("DELETE FROM backup_runs WHERE day < date(?, ?)")
    .bind(today, `-${BACKUP_KEEP_DAYS - 1} days`)
    .run();
  return old.length;
}

export type BackupRunView = {
  day: string;
  status: Run["status"];
  rows: number;
  bytes: number;
  started_at: number;
  finished_at: number | null;
  error: string | null;
};

export async function backupRuns(env: Env) {
  const { results } = await env.DB.prepare("SELECT day, status, rows, bytes, started_at, finished_at, error FROM backup_runs ORDER BY day DESC LIMIT ?")
    .bind(BACKUP_KEEP_DAYS)
    .all<BackupRunView>();
  return results;
}
