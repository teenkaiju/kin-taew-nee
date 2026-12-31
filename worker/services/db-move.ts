import type { Env } from "../types.ts";
import { notifyAdmins } from "./admin-alerts.ts";
import { SIDE_BINDINGS, SIDE_TABLES, splitOn, type SideDb } from "./db-split.ts";

/** แถวต่อหน้า และเพดานต่อรอบ cron (แผนฟรีเขียนได้ 100,000 แถวต่อวัน) */
const PAGE = 200;
const MAX_PER_RUN = 2000;

/** ตารางที่ฝั่งใหม่อาจเริ่มเขียนก่อนย้ายครบ: รวมค่า ไม่ทิ้งของเก่า */
const MERGE: Record<string, (col: string) => string> = {
  support_threads: (c) => `MAX(${c}, excluded.${c})`,
  team_threads: (c) => `MAX(${c}, excluded.${c})`,
  presence: (c) => `MAX(${c}, excluded.${c})`,
  ad_people: (c) => (c === "tapped" || c === "ordered" ? `MAX(${c}, excluded.${c})` : c),
  funnel_daily: (c) => `${c} + excluded.${c}`,
};
const q = (s: string) => `"${s}"`;

/**
 * ย้าย 1 ตารางจากฐาน from ไป to ทีละหน้า: เขียนปลายทางสำเร็จ → อ่านกลับมาเช็กว่าครบทุกแถว → ค่อยลบต้นทาง
 * หยุดกลางทางแล้วทำต่อได้ · ทำซ้ำไม่เกิดแถวซ้ำ · คืนจำนวนแถวที่ย้าย
 */
export async function moveTable(from: D1Database, to: D1Database, table: string, max: number): Promise<number> {
  let moved = 0;
  const { results: info } = await to.prepare(`SELECT name, pk FROM pragma_table_info('${table}')`).all<{ name: string; pk: number }>();
  const cols = info.map((c) => c.name);
  const keys = info.filter((c) => c.pk > 0).map((c) => c.name);
  if (!keys.length) throw new Error(`ไม่พบตาราง ${table} ในฐานปลายทาง`);
  const rest = cols.filter((c) => !keys.includes(c));
  const merge = MERGE[table];
  // DO NOTHING ข้ามเฉพาะแถวที่ซ้ำ · ข้อมูลผิดรูปแบบยังโยน error (ไม่ใช้ OR IGNORE)
  const conflict = merge ? `(${keys.map(q).join(", ")}) DO UPDATE SET ${rest.map((c) => `${q(c)} = ${merge(c)}`).join(", ")}` : "DO NOTHING";
  const insert = `INSERT INTO ${table} (${cols.map(q).join(", ")}) SELECT ${cols.map((c) => `json_extract(value, '$.${c}')`).join(", ")} FROM json_each(?) WHERE true ON CONFLICT ${conflict}`;
  while (moved < max) {
    const { results: rows } = await from.prepare(`SELECT rowid AS _row, * FROM ${table} ORDER BY rowid LIMIT ${PAGE}`).all<Record<string, unknown>>();
    if (!rows.length) break;
    const json = JSON.stringify(rows);
    await to.prepare(insert).bind(json).run();
    // ครบไหม: ทุกแถวต้องอยู่ปลายทาง (หรือชนกับแถวใหม่กว่าที่มี UNIQUE เดียวกัน)
    const match = keys.map((k) => `t.${q(k)} = json_extract(j.value, '$.${k}')`).join(" AND ");
    const there = await to.prepare(`SELECT COUNT(*) AS n FROM json_each(?) j JOIN ${table} t ON ${match}`).bind(json).first<{ n: number }>();
    if ((there?.n ?? 0) < rows.length && !["support_cases", "ask_chats"].includes(table))
      throw new Error(`ย้าย ${table} ไม่ครบ ${there?.n ?? 0}/${rows.length} แถว`);
    await from
      .prepare(`DELETE FROM ${table} WHERE rowid IN (SELECT value FROM json_each(?))`)
      .bind(JSON.stringify(rows.map((r) => r._row)))
      .run();
    moved += rows.length;
    if (rows.length < PAGE) break;
  }
  return moved;
}

/** เลขเคสต้องเดินต่อจากฐานหลัก ไม่เริ่มที่ 1 ใหม่ */
async function continueCaseNo(from: D1Database, to: D1Database) {
  const last = async (db: D1Database) =>
    (await db.prepare("SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'support_cases'), 0) AS n").first<{ n: number }>())?.n ?? 0;
  const [a, b] = [await last(from), await last(to)];
  if (a <= b) return;
  // AUTOINCREMENT จำเลขสูงสุดที่เคยใช้ แม้แถวถูกลบไปแล้ว
  await to.batch([
    to.prepare("INSERT INTO support_cases (no, side, ref_id, opened_at, closed_at) VALUES (?, 'shop', '_seq', 0, 0)").bind(a),
    to.prepare("DELETE FROM support_cases WHERE ref_id = '_seq'"),
  ]);
}

/**
 * cron ทุก 5 นาที: ข้อมูลต้องอยู่ฐานที่ระบบอ่านอยู่จริง
 * - ฐานที่เปิดใช้ (อยู่ใน DB_SPLIT): ย้ายของค้างจากฐานหลักไปฐานเสริม
 * - ฐานที่ผูกแต่ไม่เปิด (เพิ่งสร้าง หรือสั่งถอยกลับ): ย้ายกลับฐานหลัก และเตรียมเลขเคสไว้
 */
export async function moveSideData(env: Env, max = MAX_PER_RUN) {
  const main = env.DB_MAIN ?? env.DB;
  const on = splitOn(env);
  const out: Record<string, number> = {};
  for (const name of Object.keys(SIDE_BINDINGS) as SideDb[]) {
    const side = env[SIDE_BINDINGS[name]];
    if (!side) continue;
    const forward = on.has(name);
    try {
      if (name === "chat") await (forward ? continueCaseNo(main, side) : Promise.all([continueCaseNo(side, main), continueCaseNo(main, side)]));
      // ไปฐานเสริม: ตารางลูกก่อน (ฐานหลักมี FOREIGN KEY ลบแม่ก่อนไม่ได้) · กลับฐานหลัก: ตารางแม่ก่อน
      const tables = forward ? [...SIDE_TABLES[name]].reverse() : SIDE_TABLES[name];
      let left = max;
      for (const table of tables) {
        if (left <= 0) break;
        const n = await (forward ? moveTable(main, side, table, left) : moveTable(side, main, table, left));
        if (n) out[table] = n;
        left -= n;
      }
    } catch (e) {
      const why = e instanceof Error ? e.message.slice(0, 200) : "ผิดพลาด";
      console.error(`move ${name} failed`, e);
      out[`${name}_failed`] = 1;
      // เตือนวันละครั้ง ไม่ใช่ทุก 5 นาที
      if (await firstToday(env, `move_failed_${name}`))
        await notifyAdmins(env, "quota", {
          title: ["ย้ายข้อมูลระหว่างฐานไม่สำเร็จ", "Moving data between databases failed"],
          body: [`${name}: ${why} · ข้อมูลเดิมยังอยู่ครบ ระบบลองใหม่เองทุก 5 นาที`, `${name}: ${why} · no data was deleted, it retries every 5 minutes`],
          url: "/admin/system",
        });
    }
  }
  return out;
}

/** true ครั้งแรกของวันสำหรับเรื่องนี้ */
export const firstToday = (env: Env, key: string) => onceFor(env, key, String(Math.floor(Date.now() / 86400_000)));

/** true ครั้งแรกของรอบนี้ (round เช่นวันที่) สำหรับเรื่องนี้ */
export async function onceFor(env: Env, key: string, round: string) {
  const r = await env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2 WHERE value != ?2")
    .bind(key, round)
    .run();
  return (r.meta.changes ?? 0) > 0;
}
