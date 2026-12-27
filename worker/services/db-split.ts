import type { Env } from "../types.ts";

/**
 * แยกฐานข้อมูล (เจ้าของสั่ง 28 ธ.ค. 2569 · docs/SCALING.md)
 * โค้ดทุกจุดยังเรียก env.DB ตัวเดิม ตัวนี้ดูชื่อตารางในคำสั่งแล้วส่งไปฐานที่ถูก · ฐานเสริมที่ยังไม่เปิดใช้ = อยู่ฐานหลักเหมือนเดิม
 * กติกา: คำสั่งเดียวใช้ตารางข้ามฐานไม่ได้ (โยน error ทันที) ต้องถามทีละฐานแล้วจับคู่ในโค้ด
 */
export type SideDb = "notices" | "stats" | "chat" | "archive" | "places";
export const SIDE_BINDINGS = { notices: "DB_NOTICES", stats: "DB_STATS", chat: "DB_CHAT", archive: "DB_ARCHIVE", places: "DB_PLACES" } as const;

/** ลำดับในรายการ = ลำดับที่ย้าย (ตารางแม่ก่อนตารางลูก) */
export const SIDE_TABLES: Record<SideDb, string[]> = {
  notices: ["notifications"],
  stats: ["presence", "presence_hours", "usage_days", "stats_daily", "ad_people", "admin_audit", "funnel_daily"],
  chat: ["support_threads", "support_messages", "support_cases", "team_threads", "team_messages", "chat_notes", "ask_chats", "ask_messages", "order_messages"],
  archive: ["order_archive"],
  places: ["places", "place_candidates", "place_pins"],
};
const HOME = new Map(Object.entries(SIDE_TABLES).flatMap(([db, tables]) => tables.map((t) => [t, db as SideDb] as const)));
/** ไม่ใช่ตารางของเรา: ฟังก์ชันของ SQLite และคำหลังคำสั่ง (ON CONFLICT DO UPDATE SET) */
const NOT_TABLES = new Set(["json_each", "pragma_table_info", "set"]);

const known = new Map<string, SideDb | "main">();
/** คำสั่งนี้เป็นของฐานไหน */
export function homeOf(sql: string): SideDb | "main" {
  const hit = known.get(sql);
  if (hit) return hit;
  const homes = new Set<SideDb | "main">();
  for (const [, name] of sql.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+"?([a-z_][a-z0-9_]*)/gi)) {
    const t = name.toLowerCase();
    if (NOT_TABLES.has(t) || new RegExp(`\\b${t}\\s*(\\([^)]*\\)\\s*)?AS\\s*\\(`, "i").test(sql)) continue;
    homes.add(HOME.get(t) ?? "main");
  }
  if (homes.size > 1) throw new Error(`คำสั่งใช้ตารางข้ามฐาน (${[...homes].join("+")}): ${sql.replace(/\s+/g, " ").slice(0, 200)}`);
  const home = [...homes][0] ?? "main";
  if (known.size > 2000) known.clear();
  known.set(sql, home);
  return home;
}

type Routed = { home: SideDb | "main"; stmt: D1PreparedStatement; sql: string };
const EMPTY = { results: [], success: false, meta: { changes: 0 } } as unknown as D1Result;

/** D1 ตัวเดียวที่ข้างในมีหลายฐาน · ใช้เฉพาะ prepare / batch / exec (ที่โค้ดเราใช้จริง) */
export function splitD1(main: D1Database, sides: Partial<Record<SideDb, D1Database>>): D1Database {
  const dbOf = (home: SideDb | "main") => (home === "main" ? main : (sides[home] ?? main));
  const inner = new WeakMap<object, Routed>();
  const wrap = (r: Routed): D1PreparedStatement => {
    const s = {
      bind: (...args: unknown[]) => wrap({ ...r, stmt: r.stmt.bind(...args) }),
      first: (col?: string) => (col === undefined ? r.stmt.first() : r.stmt.first(col)),
      all: () => r.stmt.all(),
      run: () => r.stmt.run(),
      raw: (o?: never) => r.stmt.raw(o),
    };
    inner.set(s, r);
    return s as unknown as D1PreparedStatement;
  };
  return {
    prepare: (sql: string) => {
      const home = homeOf(sql);
      return wrap({ home: sides[home as SideDb] ? home : "main", stmt: dbOf(home).prepare(sql), sql });
    },
    /**
     * แยกเป็นชุดต่อฐาน แต่ละชุดสำเร็จหรือล้มทั้งชุดเหมือนเดิม
     * มีฐานหลักอยู่ด้วย: เขียนฐานหลักก่อน · ฐานเสริมล่ม = จดใน log แล้วไปต่อ (อ่าน = ได้ค่าว่าง เช่นเลขแจ้งเตือนเป็น 0) ออเดอร์และเงินไม่กระทบ
     * มีแต่ฐานเสริม = พลาดแล้วโยน error ตามปกติ
     */
    async batch(list: D1PreparedStatement[]) {
      const rows = list.map((s) => inner.get(s as object) as Routed);
      const homes = [...new Set(rows.map((r) => r.home))];
      const out: D1Result[] = new Array(rows.length).fill(EMPTY);
      const runOn = async (home: SideDb | "main") => {
        const at = rows.flatMap((r, i) => (r.home === home ? [i] : []));
        const res = await dbOf(home).batch(at.map((i) => rows[i].stmt));
        at.forEach((i, k) => (out[i] = res[k]));
      };
      const quiet = (h: SideDb | "main") => runOn(h).catch((e) => console.error(`side db ${h} failed`, e));
      const sidesOnly = homes.filter((h) => h !== "main");
      const reads = rows.every((r) => /^\s*(SELECT|WITH)\b/i.test(r.sql));
      if (!homes.includes("main")) await Promise.all(homes.map(runOn));
      else if (reads) await Promise.all([runOn("main"), ...sidesOnly.map(quiet)]);
      else {
        await runOn("main");
        await Promise.all(sidesOnly.map(quiet));
      }
      return out;
    },
    exec: (sql: string) => dbOf(homeOf(sql)).exec(sql),
  } as unknown as D1Database;
}

/**
 * ฐานเสริมที่เปิดใช้: ต้องทั้งผูกไว้และอยู่ในตัวแปร DB_SPLIT เช่น "notices,stats"
 * เอาชื่อออก = กลับไปใช้ฐานหลัก แล้ว cron ย้ายข้อมูลกลับให้ (services/db-move.ts)
 */
export function splitOn(env: Env): Set<SideDb> {
  const want = new Set((env.DB_SPLIT ?? "").split(",").map((s) => s.trim()));
  return new Set((Object.keys(SIDE_BINDINGS) as SideDb[]).filter((n) => want.has(n) && env[SIDE_BINDINGS[n]]));
}

const wrapped = new WeakMap<object, Env>();
/** เรียกที่ทางเข้า worker ครั้งเดียว · ไม่มีฐานเสริม = คืน env เดิม */
export function withSplit(env: Env): Env {
  const hit = wrapped.get(env);
  if (hit) return hit;
  const on = Object.fromEntries([...splitOn(env)].map((n) => [n, env[SIDE_BINDINGS[n]]]));
  const out = Object.keys(on).length ? { ...env, DB: splitD1(env.DB, on), DB_MAIN: env.DB } : env;
  wrapped.set(env, out);
  return out;
}
