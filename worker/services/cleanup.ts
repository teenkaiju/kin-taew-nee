import type { Env } from "../types.ts";
import { now } from "./auth.ts";
import { INBOX_DAYS } from "./notify.ts";
import { expiredGrantStatements } from "./app-tokens.ts";
import { isSealed, isSealedBytes, seal, sealBytes } from "../lib/vault.ts";

/** ลบข้อมูลชั่วคราวที่หมดอายุ: แชทของออเดอร์ที่ปิดเกิน 24 ชม., แจ้งเตือนเกิน 7 วัน, ตัวนับ rate limit เก่า */
export async function runDailyCleanup(env: Env) {
  const t = now();
  const [chat, notes, limits] = await env.DB.batch([
    env.DB.prepare(
      `DELETE FROM order_messages WHERE order_id IN (
         SELECT id FROM orders WHERE status IN ('completed','cancelled','rejected') AND updated_at < ?)`
    ).bind(t - 24 * 3600),
    env.DB.prepare("DELETE FROM notifications WHERE created_at < ?").bind(t - INBOX_DAYS * 86400),
    env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?").bind(t - 86400),
    // ข้อความซัพพอร์ตเก็บ 90 วัน (บันทึกการแก้โดยแอดมินเก็บไว้ ไม่ลบ)
    env.DB.prepare("DELETE FROM support_messages WHERE created_at < ?").bind(t - 90 * 86400),
    // แอปมือถือ: เครื่องที่ไม่ได้ใช้จน refresh token หมดอายุ
    ...expiredGrantStatements(env, t),
  ]);
  const encrypted = await encryptLegacy(env);
  return { chat: chat.meta.changes, notifications: notes.meta.changes, rate_limits: limits.meta.changes, encrypted };
}

/**
 * ทยอยเข้ารหัสข้อมูลเงินที่บันทึกไว้ก่อนเปิดการเข้ารหัส (ทำซ้ำได้ ไม่เข้ารหัสซ้ำ)
 * จำกัดจำนวนต่อรอบ กันงาน cron ยาวเกิน
 */
export async function encryptLegacy(env: Env, limit = 200) {
  if (!env.DATA_KEY) return { skipped: "no DATA_KEY" };
  const out: Record<string, number> = {};
  const cols: [table: string, idCol: string, col: string][] = [
    ["shops", "id", "promptpay_id"],
    ["orders", "id", "qr_payload"],
    ["orders", "id", "slip_trans_ref"],
    ["token_topups", "id", "slip_trans_ref"],
    ["refunds", "id", "account_no"],
    ["refunds", "id", "account_name"],
    ["refunds", "id", "bank"],
    ["saved_refund_accounts", "user_id", "account_no"],
    ["saved_refund_accounts", "user_id", "account_name"],
    ["saved_refund_accounts", "user_id", "bank"],
  ];
  for (const [table, idCol, col] of cols) {
    const { results } = await env.DB.prepare(
      `SELECT ${idCol} AS id, ${col} AS v FROM ${table} WHERE ${col} IS NOT NULL AND ${col} != '' AND ${col} NOT LIKE 'enc1:%' LIMIT ?`
    )
      .bind(limit)
      .all<{ id: string; v: string }>();
    const stmts = [];
    for (const r of results)
      if (!isSealed(r.v)) stmts.push(env.DB.prepare(`UPDATE ${table} SET ${col} = ? WHERE ${idCol} = ?`).bind(await seal(env, r.v), r.id));
    if (stmts.length) await env.DB.batch(stmts);
    out[`${table}.${col}`] = stmts.length;
  }
  // ไฟล์สลิป/สลิปคืนเงินที่เก็บใน D1 (รูปร้าน/เมนูเป็นข้อมูลสาธารณะ ไม่ต้องเข้ารหัส)
  const { results: blobs } = await env.DB.prepare("SELECT key FROM slip_blobs WHERE key NOT LIKE 'images/%' ORDER BY created_at LIMIT ?")
    .bind(limit * 5)
    .all<{ key: string }>();
  let files = 0;
  for (const { key } of blobs) {
    if (files >= 50) break;
    const row = await env.DB.prepare("SELECT data FROM slip_blobs WHERE key = ?").bind(key).first<{ data: number[] | ArrayBuffer }>();
    if (!row) continue;
    const data = row.data instanceof ArrayBuffer ? row.data : new Uint8Array(row.data).buffer;
    if (isSealedBytes(data)) continue;
    await env.DB.prepare("UPDATE slip_blobs SET data = ? WHERE key = ?")
      .bind(await sealBytes(env, data), key)
      .run();
    files++;
  }
  out.files = files;
  return out;
}
