import type { Env } from "../types.ts";
import { deleteImage } from "./storage.ts";

/**
 * ลบรูปเก่าที่ไม่มีใครใช้แล้ว (เจ้าของสั่ง 2 ม.ค. 2570) · งานประจำวัน
 * เทียบรูปสาธารณะในที่เก็บ (images/ เท่านั้น) กับทุกช่องข้อความของทุกตาราง ไม่ใช้รายชื่อที่เขียนไว้ จึงไม่มีตารางไหนตกหล่น
 * ไม่มีใครใช้ครบ 7 วันติดกันจึงลบ (เผื่ออัปแล้วยังไม่กดบันทึก) · สลิป บิล ใบเสร็จ รูปในแชท ไม่ได้อยู่ใต้ images/ จึงไม่ถูกแตะ
 * ลบแล้วสำเนารายคืนของรูปนั้นหายด้วยตามกติกาเดิม (photo-backup.ts) · ไฟล์สำรองของฐานข้อมูลไม่เกี่ยว
 * อ่านที่เก็บหรือฐานข้อมูลไม่ครบ = โยน error ออกไปก่อนถึงขั้นลบ
 */
export const STALE_DAYS = 7;
/** ต่อวัน กันงานยาวเกิน ที่เหลือลบวันถัดไป */
const MAX_DELETE = 100;
const STATE = "image_sweep";
const KEY = /images\/[A-Za-z0-9_\-/]+\.(?:jpeg|jpg|png|webp|svg)/g;
const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
/** รูปเล็กเป็นของรูปหลัก */
const mainOf = (key: string) => key.replace(/-sm\.(webp|jpeg)$/, "");
const baseOf = (key: string) => key.replace(/\.(jpeg|jpg|png|webp|svg)$/i, "");

export type SweepState = { at: number; deleted: number; waiting: number; total: number; all: number };

async function storedKeys(env: Env): Promise<string[]> {
  const keys: string[] = [];
  if (env.SLIPS) {
    let cursor: string | undefined;
    do {
      const list = await env.SLIPS.list({ prefix: "images/", cursor, limit: 1000 });
      keys.push(...list.objects.map((o) => o.key));
      cursor = list.truncated ? list.cursor : undefined;
      if (list.truncated && !cursor) throw new Error("อ่านที่เก็บรูปไม่ครบ");
    } while (cursor);
  }
  const { results } = await env.DB.prepare("SELECT key FROM slip_blobs WHERE key LIKE 'images/%'").all<{ key: string }>();
  return [...keys, ...results.map((r) => r.key)];
}

/** รูปทุกใบที่ฐานข้อมูลหลักพูดถึง (ตัดนามสกุลออก) */
async function usedBases(env: Env): Promise<Set<string>> {
  const used = new Set<string>();
  const { results: tables } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' AND name NOT IN ('slip_blobs', 'stale_images')"
  ).all<{ name: string }>();
  for (const { name } of tables) {
    const { results: cols } = await env.DB.prepare("SELECT name FROM pragma_table_info(?) WHERE type LIKE '%TEXT%'").bind(name).all<{ name: string }>();
    if (!cols.length) continue;
    // ตารางที่ไม่มีชื่อ images/ เลยอ่านรอบเดียวแล้วจบ
    const { results } = await env.DB.prepare(
      `SELECT ${cols.map((c) => q(c.name)).join(", ")} FROM ${q(name)} WHERE ${cols.map((c) => `instr(${q(c.name)}, 'images/') > 0`).join(" OR ")}`
    ).all<Record<string, string | null>>();
    for (const r of results) for (const v of Object.values(r)) for (const k of (typeof v === "string" && v.match(KEY)) || []) used.add(baseOf(mainOf(k)));
  }
  return used;
}

export async function sweepImages(env: Env, t: number): Promise<SweepState> {
  const keys = await storedKeys(env);
  const used = await usedBases(env);
  // มีรูปแต่ไม่พบว่าใครใช้เลย = น่าจะอ่านผิดพลาด ไม่ใช่รูปเก่าทั้งหมด
  if (keys.length && !used.size) throw new Error("ไม่พบรูปที่ใช้อยู่เลย ไม่ลบอะไร");
  const free = [...new Set(keys.filter((k) => !used.has(baseOf(mainOf(k)))))];
  const { results: old } = await env.DB.prepare("SELECT key, since FROM stale_images").all<{ key: string; since: number }>();
  const since = new Map(old.map((r) => [r.key, r.since]));
  const due = free.filter((k) => (since.get(k) ?? t) <= t - STALE_DAYS * 86400).slice(0, MAX_DELETE);
  for (const k of due) await deleteImage(env, k);
  const gone = new Set(due);
  const left = free.filter((k) => !gone.has(k));
  const prev = await readSweep(env);
  const state: SweepState = { at: t, deleted: due.length, waiting: left.length, total: keys.length - due.length, all: (prev?.all ?? 0) + due.length };
  await env.DB.batch([
    // กลับมามีคนใช้ หรือลบแล้ว = เริ่มนับใหม่
    env.DB.prepare("DELETE FROM stale_images WHERE key NOT IN (SELECT value FROM json_each(?))").bind(JSON.stringify(left)),
    env.DB.prepare("INSERT OR IGNORE INTO stale_images (key, since) SELECT value, ? FROM json_each(?)").bind(t, JSON.stringify(left)),
    env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(
      STATE,
      JSON.stringify(state)
    ),
  ]);
  return state;
}

export async function readSweep(env: Env): Promise<SweepState | null> {
  const r = await env.DB.prepare("SELECT value FROM platform_settings WHERE key = ?").bind(STATE).first<{ value: string }>();
  return r ? (JSON.parse(r.value) as SweepState) : null;
}
