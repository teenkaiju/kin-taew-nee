/**
 * แผนกู้คืนจากไฟล์สำรอง: แยกเป็นไฟล์ SQL ต่อฐาน แล้วลองกู้ลงฐานในหน่วยความจำก่อน (ไม่แตะฐานข้อมูลจริง)
 * ใช้โดย scripts/backup-to-sql.mjs และเทสต์
 */
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { backupTable, restoreSql, RESTORE_CLEAR, type BackupManifest, type Cell } from "../shared/backup.ts";
import { SIDE_TABLES, type SideDb } from "../worker/services/db-split.ts";

export type Row = Record<string, Cell>;
export type RestoreDb = SideDb | "main";
export type RestoreStep = { db: RestoreDb; database: string; tables: string[]; sql: string };
export type RestorePlan = {
  steps: RestoreStep[];
  /** จำนวนแถวต่อตารางหลังลองกู้ (ใช้เทียบกับฐานที่กู้จริง) */
  counts: Record<string, number>;
  /** แถวที่ตัดออก: ซ้ำ หรืออ้างถึงแถวที่ไม่มีในชุดสำรอง (มีคนใช้ระบบระหว่างสำรอง) */
  dropped: Record<string, number>;
};

const SIDES = Object.keys(SIDE_TABLES) as SideDb[];
const root = join(import.meta.dirname, "..");
const q = (s: string) => `"${s}"`;

function emptyDb(db: RestoreDb) {
  const mem = new DatabaseSync(":memory:");
  const dir = join(root, db === "main" ? "migrations" : `migrations-side/${db}`);
  for (const f of readdirSync(dir)
    .filter((x) => x.endsWith(".sql"))
    .sort())
    mem.exec(readFileSync(join(dir, f), "utf8"));
  return mem;
}

/** ฐานเสริมก่อน ฐานหลักท้ายสุด: ฐานหลักเก็บสวิตช์ปิดปรับปรุง กู้แล้วร้านเปิดรับออเดอร์ทันที ข้อมูลอื่นต้องครบก่อน */
export function restoreSteps(manifest: BackupManifest, rowsOf: (table: string) => Row[]): RestoreStep[] {
  const saved = manifest.tables.map((t) => t.name).filter(backupTable);
  const inSides = SIDES.flatMap((n) => SIDE_TABLES[n]);
  const step = (db: RestoreDb, tables: string[], clear: string[]): RestoreStep => ({
    db,
    database: db === "main" ? "kin-taew-nee" : `kin-taew-nee-${db}`,
    tables,
    sql: restoreSql(manifest, rowsOf, tables, clear),
  });
  // ตารางที่ชุดสำรองเก่ายังไม่มี ไม่แตะเลย
  return [
    ...SIDES.map((n) =>
      step(
        n,
        SIDE_TABLES[n].filter((t) => saved.includes(t)),
        []
      )
    ).filter((s) => s.tables.length),
    // ล้างตารางของฐานเสริมที่ค้างในฐานหลักด้วย ไม่งั้น cron ย้ายของค้างไปปนกับที่กู้
    step(
      "main",
      saved.filter((t) => !inSides.includes(t)),
      [...RESTORE_CLEAR, ...inSides.filter((t) => saved.includes(t))]
    ),
  ];
}

/** ลองกู้ลงฐานในหน่วยความจำ ตัดแถวกำพร้า แล้วรันซ้ำแบบเปิดกฎครบเหมือน D1 · ผ่านแล้วจึงคืนไฟล์ SQL */
export function planRestore(manifest: BackupManifest, rowsOf: (table: string) => Row[]): RestorePlan {
  const rows = new Map(manifest.tables.map((t) => [t.name, rowsOf(t.name)]));
  for (const t of manifest.tables) {
    const n = rows.get(t.name)!.length;
    if (n !== t.rows) throw new Error(`ไฟล์สำรองไม่ครบ: ${t.name} มี ${n} แถว manifest บอก ${t.rows}`);
  }
  const read = (name: string) => rows.get(name) ?? [];

  const main = emptyDb("main");
  main.exec("PRAGMA foreign_keys = OFF");
  for (let round = 0; ; round++) {
    main.exec(restoreSteps(manifest, read).at(-1)!.sql);
    const lost = main.prepare('SELECT DISTINCT "table" AS name, rowid AS id FROM pragma_foreign_key_check').all() as { name: string; id: number }[];
    if (!lost.length) break;
    if (round > 9) throw new Error("ตัดแถวกำพร้าไม่หมด");
    for (const name of new Set(lost.map((l) => l.name))) {
      const keys = (main.prepare("SELECT name FROM pragma_table_info(?) WHERE pk > 0 ORDER BY pk").all(name) as { name: string }[]).map((k) => k.name);
      const idOf = (r: Record<string, unknown>) => JSON.stringify(keys.map((k) => r[k]));
      const get = main.prepare(`SELECT ${keys.map(q).join(", ")} FROM ${q(name)} WHERE rowid = ?`);
      const bad = new Set(lost.filter((l) => l.name === name).map((l) => idOf(get.get(l.id) as Record<string, unknown>)));
      rows.set(
        name,
        read(name).filter((r) => !bad.has(idOf(r)))
      );
    }
  }
  main.close();

  const steps = restoreSteps(manifest, read);
  const counts: Record<string, number> = {};
  const dropped: Record<string, number> = {};
  for (const s of steps) {
    const mem = emptyDb(s.db);
    mem.exec(`BEGIN;\n${s.sql}COMMIT;`);
    for (const t of s.tables) {
      counts[t] = (mem.prepare(`SELECT COUNT(*) AS n FROM ${q(t)}`).get() as { n: number }).n;
      const was = manifest.tables.find((x) => x.name === t)!.rows;
      if (counts[t] !== was) dropped[t] = was - counts[t];
    }
    mem.close();
  }
  return { steps, counts, dropped };
}

/** คำสั่งนับแถวทุกตารางของฐานนี้ในครั้งเดียว */
export const countSql = (tables: string[]) => `SELECT ${tables.map((t) => `(SELECT COUNT(*) FROM ${q(t)}) AS ${q(t)}`).join(", ")}`;
