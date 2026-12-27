import type { Env } from "../types.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { isOldBytes, newKeyState, oldHashSeed, seal, sealBytes, unseal, unsealBytes } from "../lib/vault.ts";
import { BACKUP_KEEP_DAYS } from "../../shared/backup.ts";
import { notifyAdmins } from "./admin-alerts.ts";
import { firstToday } from "./db-move.ts";
import { OLD_HASH_KEY } from "./slip-refs.ts";

/**
 * เปลี่ยนข้อมูลที่เข้ารหัสด้วยกุญแจเก่า (DATA_KEY) มาใช้กุญแจใหม่ (DATA_KEY_2) · cron ทุก 5 นาที ทำต่อจากที่ค้าง
 * ถอดด้วยกุญแจเก่า → เข้ารหัสใหม่ → ลองถอดกลับให้ตรงก่อน → จึงเขียนทับ · แถวที่เพิ่งมีคนแก้จะข้ามไปรอบหน้า
 * ไล่ทุกคอลัมน์ของทุกตาราง ไม่ใช้รายชื่อที่เขียนไว้ จึงไม่มีตารางไหนตกหล่น
 */
const STATE = "rekey_state";
/** ต่อรอบ cron: พอดีกับเพดานคำสั่งและเวลาประมวลผลของแผนฟรี */
const ROWS = 100;
const TABLES = 8;
const FILES = 20;
const FILE_BYTES = 4_000_000;
/** ค่าที่เข้ารหัสด้วยกุญแจเก่า ทั้งแบบเต็มช่องและแบบฝังอยู่ใน JSON (iv + ตัวตรวจ = อย่างน้อย 28 ไบต์) */
const OLD = /enc1:[A-Za-z0-9+/]{37,}={0,2}/g;
/** ข้อมูลเก่าที่ยังอยู่ในไฟล์สำรอง ต้องใช้กุญแจเก่าเปิด จึงรอให้ไฟล์พวกนั้นหมดอายุก่อน */
const WAIT_DAYS = BACKUP_KEEP_DAYS + 1;

type State = { table: number; row: number; file: string; rows: number; files: number; broken: number; changed: boolean; done_at: number | null };
const START: State = { table: 0, row: 0, file: "", rows: 0, files: 0, broken: 0, changed: false, done_at: null };
const q = (s: string) => `"${s.replace(/"/g, '""')}"`;

const save = (env: Env, key: string, value: string) =>
  env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, value).run();

export async function rekeyState(env: Env): Promise<State | null> {
  const r = await env.DB.prepare("SELECT value FROM platform_settings WHERE key = ?").bind(STATE).first<{ value: string }>();
  return r ? (JSON.parse(r.value) as State) : null;
}

/** 1 ช่วงของตาราง · next = แถวสุดท้ายที่ดูแล้ว (null = หมดตาราง) · broken = กุญแจเก่าเปิดไม่ได้ เก็บไว้ตามเดิม */
async function rekeyTable(env: Env, table: string, after: number, max: number) {
  const { results: cols } = await env.DB.prepare("SELECT name FROM pragma_table_info(?) WHERE type LIKE '%TEXT%'").bind(table).all<{ name: string }>();
  if (!cols.length) return { changed: 0, broken: 0, next: null };
  const { results: rows } = await env.DB.prepare(
    `SELECT rowid AS _row, ${cols.map((c) => q(c.name)).join(", ")} FROM ${q(table)}
     WHERE rowid > ? AND (${cols.map((c) => `instr(${q(c.name)}, 'enc1:') > 0`).join(" OR ")}) ORDER BY rowid LIMIT ?`
  )
    .bind(after, max)
    .all<Record<string, string | null> & { _row: number }>();
  const stmts: D1PreparedStatement[] = [];
  let broken = 0;
  for (const r of rows)
    for (const { name } of cols) {
      const v = r[name];
      if (typeof v !== "string") continue;
      let next = v;
      for (const old of new Set(v.match(OLD) ?? [])) {
        try {
          const plain = await unseal(env, old);
          const sealed = await seal(env, plain);
          if (!sealed?.startsWith("enc2:") || (await unseal(env, sealed)) !== plain) throw new Error("ถอดกลับไม่ตรง");
          next = next.replaceAll(old, sealed);
        } catch (e) {
          broken++;
          console.error("rekey", table, name, String(e));
        }
      }
      if (next !== v) stmts.push(env.DB.prepare(`UPDATE ${q(table)} SET ${q(name)} = ? WHERE rowid = ? AND ${q(name)} = ?`).bind(next, r._row, v));
    }
  if (stmts.length) await env.DB.batch(stmts);
  return { changed: stmts.length, broken, next: rows.length === max ? rows[rows.length - 1]._row : null };
}

async function rekeyFiles(env: Env, after: string) {
  let [changed, broken] = [0, 0];
  if (!env.SLIPS) return { changed, broken, next: null as string | null };
  const list = await env.SLIPS.list({ startAfter: after || undefined, limit: FILES });
  let [bytes, last] = [0, after];
  for (const { key } of list.objects) {
    if (bytes > FILE_BYTES) return { changed, broken, next: last };
    last = key;
    if (key.startsWith("images/")) continue; // รูปสาธารณะไม่ได้เข้ารหัส
    const obj = await env.SLIPS.get(key);
    if (!obj) continue;
    const data = await obj.arrayBuffer();
    bytes += data.byteLength;
    if (!isOldBytes(data)) continue;
    try {
      const plain = await unsealBytes(env, data);
      const next = await sealBytes(env, plain);
      const back = new Uint8Array(await unsealBytes(env, next));
      const a = new Uint8Array(plain);
      if (isOldBytes(next) || back.length !== a.length || back.some((b, i) => b !== a[i])) throw new Error("ถอดกลับไม่ตรง");
      // ไฟล์ถูกเปลี่ยนหรือลบระหว่างนี้ = ไม่เขียนทับ
      const put = await env.SLIPS.put(key, next, { httpMetadata: obj.httpMetadata, onlyIf: { etagMatches: obj.etag } });
      if (put) changed++;
    } catch (e) {
      broken++;
      console.error("rekey file", String(e));
    }
  }
  return { changed, broken, next: list.truncated ? (list.objects.at(-1)?.key ?? null) : null };
}

export async function runRekey(env: Env, t: number) {
  const key = await newKeyState(env);
  if (key === "none") return null;
  if (key === "bad") {
    if (await firstToday(env, "rekey_bad"))
      await notifyAdmins(env, "quota", {
        title: ["กุญแจใหม่ใช้ไม่ได้", "The new data key is not valid"],
        body: [
          "DATA_KEY_2 ผิดรูปแบบ หรือเหมือนกุญแจเดิม ระบบยังใช้กุญแจเดิมตามปกติ",
          "DATA_KEY_2 has the wrong format or equals the old key. The old key is still in use",
        ],
        url: "/admin/system",
      });
    return { bad: true };
  }
  // ลบกุญแจเก่าแล้ว = จบงาน
  if (!env.DATA_KEY) return null;
  const s = (await rekeyState(env)) ?? { ...START };
  if (s.done_at) return null;
  // ค้นสลิปซ้ำของเก่าได้แม้ลบกุญแจเก่าแล้ว
  if (!s.table && !s.row) await save(env, OLD_HASH_KEY, (await seal(env, await oldHashSeed(env)))!);

  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name"
  ).all<{ name: string }>();
  let left = ROWS;
  for (let n = 0; n < TABLES && s.table < results.length && left > 0; n++) {
    const r = await rekeyTable(env, results[s.table].name, s.row, left);
    s.rows += r.changed;
    s.broken += r.broken;
    s.changed ||= r.changed > 0;
    left -= r.changed;
    s.row = r.next ?? 0;
    if (r.next == null) s.table++;
  }
  if (s.table >= results.length) {
    const f = await rekeyFiles(env, s.file);
    s.files += f.changed;
    s.broken += f.broken;
    s.changed ||= f.changed > 0;
    if (f.next) s.file = f.next;
    // ครบ 1 รอบ: ยังมีของเปลี่ยนในรอบนี้ = ไล่ซ้ำอีกรอบ จนไม่เจอของเก่าเลย
    else if (s.changed) Object.assign(s, { table: 0, row: 0, file: "", changed: false, broken: 0 });
    else s.done_at = t;
  }
  await save(env, STATE, JSON.stringify(s));
  if (s.done_at) {
    const day = bkkDay(t + WAIT_DAYS * 86400);
    await notifyAdmins(env, "quota", {
      title: ["เปลี่ยนกุญแจเข้ารหัสครบแล้ว", "All data now uses the new key"],
      body: s.broken
        ? [`มี ${s.broken} รายการที่กุญแจเก่าเปิดไม่ได้ อย่าเพิ่งลบ DATA_KEY`, `${s.broken} items could not be opened with the old key. Do not delete DATA_KEY yet`]
        : [`อย่าลบ DATA_KEY ก่อน ${day} เพราะไฟล์สำรองเก่ายังต้องใช้`, `Keep DATA_KEY until ${day}, older backups still need it`],
      url: "/admin/system",
    });
  }
  return s;
}
