import type { Env } from "../types.ts";

/** จับคู่ข้อมูลข้ามฐานในโค้ด (แทน JOIN) · ส่ง id เป็น JSON ก้อนเดียว ไม่ติดเพดาน 100 ค่าต่อคำสั่งของ D1 */
export const ids = (list: Iterable<string | null | undefined>) => JSON.stringify([...new Set(list)].filter(Boolean));

/** แถวตาม id → Map · sql ต้องคืนคอลัมน์ id และมี ? ตัวเดียวเป็นรายการ id เช่น "SELECT id, name FROM users WHERE id IN (SELECT value FROM json_each(?))" */
export async function pick<T extends object>(env: Env, sql: string, list: Iterable<string | null | undefined>): Promise<Map<string, T>> {
  const json = ids(list);
  if (json === "[]") return new Map();
  const { results } = await env.DB.prepare(sql).bind(json).all<T & { id: string }>();
  return new Map(results.map((r) => [r.id, r]));
}

export async function names(env: Env, table: "users" | "shops", list: Iterable<string | null | undefined>): Promise<Map<string, string>> {
  const rows = await pick<{ name: string }>(env, `SELECT id, name FROM ${table} WHERE id IN (SELECT value FROM json_each(?))`, list);
  return new Map([...rows].map(([id, r]) => [id, r.name]));
}

/** บันทึกแอดมินพร้อมชื่อคนทำ · where ใช้ชื่อคอลัมน์ของ admin_audit ตรง ๆ */
export async function auditHistory(env: Env, where: string, args: unknown[], limit: number) {
  const { results } = await env.DB.prepare(`SELECT created_at, detail, admin_id FROM admin_audit WHERE ${where} ORDER BY created_at DESC LIMIT ${limit}`)
    .bind(...args)
    .all<{ created_at: number; detail: string | null; admin_id: string }>();
  const who = await names(
    env,
    "users",
    results.map((r) => r.admin_id)
  );
  return results.map(({ admin_id, ...r }) => ({ ...r, admin_name: who.get(admin_id) ?? null }));
}

/** บัญชีที่ไม่นับในสถิติ (มีน้อย จึงส่งไปตัดออกในฐานสถิติแทนการ JOIN) */
export async function skipUsers(env: Env, notCounted: string) {
  const { results } = await env.DB.prepare(`SELECT id FROM users u WHERE NOT (${notCounted})`).all<{ id: string }>();
  return ids(results.map((r) => r.id));
}
export const NOT_SKIPPED = (col: string, arg: string) => `${col} NOT IN (SELECT value FROM json_each(${arg}))`;

export type RoomSeen = { id: string; seen: number | null; cleared: number | null; hideShop?: boolean };
export type RoomChat = { id: string; last: { body: string; sender: string; at: number } | null; unread: number; unread_last: string | null };
/** ข้อความล่าสุดที่ฝั่งนี้เห็น และจำนวนที่ยังไม่อ่าน ของหลายออเดอร์ในคำสั่งเดียว · peer = อีกฝั่ง · hideShop = ลูกค้าบล็อกร้านนี้ */
export async function orderChats(env: Env, rooms: RoomSeen[], peer: "customer" | "shop"): Promise<Map<string, RoomChat>> {
  if (!rooms.length) return new Map();
  // ฐานแชทล่ม: หน้าออเดอร์ของร้านต้องยังเปิดได้ แค่ไม่เห็นตัวอย่างข้อความ
  const list = await readChats(env, rooms, peer).catch((e) => (console.error("chat db failed", e), []));
  return new Map(list.map((r) => [r.id, { ...r, last: r.last ? JSON.parse(r.last) : null }]));
}

async function readChats(env: Env, rooms: RoomSeen[], peer: "customer" | "shop") {
  const { results } = await env.DB.prepare(
    `WITH r AS (SELECT json_extract(value, '$[0]') AS id, json_extract(value, '$[1]') AS seen, json_extract(value, '$[2]') AS cleared, json_extract(value, '$[3]') AS hide FROM json_each(?1))
     SELECT r.id,
       (SELECT json_object('body', m.body, 'sender', m.sender, 'at', m.created_at) FROM order_messages m
         WHERE m.order_id = r.id AND m.created_at > r.cleared AND (r.hide = 0 OR m.sender <> 'shop') ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last,
       (SELECT COUNT(*) FROM order_messages m WHERE m.order_id = r.id AND m.sender = ?2 AND m.created_at > r.seen AND r.hide = 0 AND m.kind <> 'unsent') AS unread,
       (SELECT json_object('body', m.body, 'sender', m.sender, 'at', m.created_at) FROM order_messages m
         WHERE m.order_id = r.id AND m.sender = ?2 AND m.created_at > r.seen AND r.hide = 0 AND m.kind <> 'unsent' ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS unread_last
     FROM r`
  )
    .bind(JSON.stringify(rooms.map((r) => [r.id, r.seen ?? 0, r.cleared ?? 0, r.hideShop ? 1 : 0])), peer)
    .all<{ id: string; last: string | null; unread: number; unread_last: string | null }>();
  return results;
}
