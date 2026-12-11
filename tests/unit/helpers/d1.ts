/**
 * D1 ปลอมบน node:sqlite (ในหน่วยความจำ) สำหรับเทสต์ที่ต้องใช้ฐานข้อมูลจริง
 * ใช้ migration ทั้งหมดใน migrations/ จึงตรงกับโครงสร้างจริง
 */
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Value = string | number | null | bigint | Uint8Array;
const norm = (v: unknown): Value => (typeof v === "boolean" ? (v ? 1 : 0) : v === undefined ? null : (v as Value));

class Stmt {
  private db: DatabaseSync;
  readonly sql: string;
  private args: Value[];
  constructor(db: DatabaseSync, sql: string, args: Value[] = []) {
    this.db = db;
    this.sql = sql;
    this.args = args;
  }
  bind(...args: unknown[]) {
    return new Stmt(this.db, this.sql, args.map(norm));
  }
  private returnsRows() {
    return /^\s*(SELECT|WITH)\b/i.test(this.sql) || /\bRETURNING\b/i.test(this.sql);
  }
  async first<T>(col?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.args) as Record<string, unknown> | undefined;
    if (!row) return null;
    return (col ? row[col] : { ...row }) as T;
  }
  async all<T>() {
    return {
      results: this.db
        .prepare(this.sql)
        .all(...this.args)
        .map((r) => ({ ...r })) as T[],
      success: true,
      meta: {},
    };
  }
  async run() {
    return this.exec();
  }
  exec() {
    if (this.returnsRows()) {
      const results = this.db
        .prepare(this.sql)
        .all(...this.args)
        .map((r) => ({ ...r }));
      return { results, success: true, meta: { changes: results.length } };
    }
    const r = this.db.prepare(this.sql).run(...this.args);
    return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
}

export function makeD1() {
  const db = new DatabaseSync(":memory:");
  const dir = join(import.meta.dirname, "../../../migrations");
  for (const f of readdirSync(dir)
    .filter((x) => x.endsWith(".sql"))
    .sort())
    db.exec(readFileSync(join(dir, f), "utf8"));
  const d1 = {
    prepare: (sql: string) => new Stmt(db, sql),
    async batch(stmts: Stmt[]) {
      db.exec("BEGIN");
      try {
        const out = stmts.map((s) => s.exec());
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    async exec(sql: string) {
      db.exec(sql);
      return { count: 0, duration: 0 };
    },
  };
  return { d1: d1 as unknown as D1Database, raw: db };
}
