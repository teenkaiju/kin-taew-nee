/**
 * D1 ปลอมบน node:sqlite (ในหน่วยความจำ) สำหรับเทสต์ที่ต้องใช้ฐานข้อมูลจริง
 * ใช้ migration ทั้งหมดใน migrations/ จึงตรงกับโครงสร้างจริง
 */
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SIDE_TABLES, homeOf, splitD1, type SideDb } from "../../../worker/services/db-split.ts";

type Value = string | number | null | bigint | Uint8Array;
const norm = (v: unknown): Value => (typeof v === "boolean" ? (v ? 1 : 0) : v === undefined ? null : (v as Value));

/** D1 จริงต่อ SELECT ด้วย UNION / INTERSECT / EXCEPT ได้ไม่เกินเท่านี้ต่อชั้นวงเล็บ (node:sqlite ยอมถึง 500 จึงต้องตรวจเอง) */
const MAX_COMPOUND = 5;
export function compoundTerms(sql: string): number {
  const stack = [1];
  let max = 1;
  for (const [w] of sql.replace(/--[^\n]*/g, " ").matchAll(/'(?:[^']|'')*'|[()]|\b(?:UNION|INTERSECT|EXCEPT)\b/gi)) {
    if (w === "(") stack.push(1);
    else if (w === ")") stack.pop();
    else if (!w.startsWith("'")) max = Math.max(max, ++stack[stack.length - 1]!);
  }
  return max;
}

class Stmt {
  private db: DatabaseSync;
  readonly sql: string;
  private args: Value[];
  constructor(db: DatabaseSync, sql: string, args: Value[] = []) {
    if (compoundTerms(sql) > MAX_COMPOUND) throw new Error("D1_ERROR: too many terms in compound SELECT");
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

type Raw = Pick<DatabaseSync, "prepare" | "exec">;

const open = (dir: string) => {
  const db = new DatabaseSync(":memory:");
  const path = join(import.meta.dirname, "../../..", dir);
  for (const f of readdirSync(path)
    .filter((x) => x.endsWith(".sql"))
    .sort())
    db.exec(readFileSync(join(path, f), "utf8"));
  return db;
};

export function d1Of(db: DatabaseSync) {
  return {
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
  } as unknown as D1Database;
}

/** ฐานหลัก + ฐานเสริมครบ 4 ฐาน · raw เลือกฐานจากชื่อตารางเหมือน env.DB */
export function makeSplitD1() {
  const main = open("migrations");
  const sides = Object.fromEntries((Object.keys(SIDE_TABLES) as SideDb[]).map((n) => [n, open(`migrations-side/${n}`)])) as Record<SideDb, DatabaseSync>;
  const of = (sql: string) => {
    const home = homeOf(sql);
    return home === "main" ? main : sides[home];
  };
  const raw: Raw = {
    prepare: (sql: string) => of(sql).prepare(sql),
    exec: (sql: string) => {
      for (const one of sql.split(/;\s*(?=$|[A-Z\n])/).filter((x) => x.trim())) of(one).exec(one);
    },
  };
  const side = Object.fromEntries(Object.entries(sides).map(([n, db]) => [n, d1Of(db)])) as Record<SideDb, D1Database>;
  return { d1: splitD1(d1Of(main), side), raw, main, sides, mainD1: d1Of(main), sideD1: side };
}

/** SPLIT_DB=1 (npm run test:split) = เทสต์ทุกข้อรันบนฐานที่แยกแล้ว */
export function makeD1(): { d1: D1Database; raw: Raw } {
  if (process.env.SPLIT_DB) return makeSplitD1();
  const db = open("migrations");
  return { d1: d1Of(db), raw: db };
}
