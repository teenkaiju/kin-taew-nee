import { ids } from "./pick.ts";
import { ASK_KEEP_SEC, deleteAsk } from "./ask.ts";
import { clearClosedShops, clearPayoutHistory } from "./shop-close.ts";
import type { Env } from "../types.ts";
import { now } from "./auth.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { AD_PEOPLE_KEEP_DAYS } from "./ads.ts";
import { PRESENCE_KEEP_DAYS } from "./presence.ts";
import { INBOX_DAYS } from "./notify.ts";
import { CHAT_NOTES } from "../lib/chat-crypt.ts";
import { inboxSql } from "../../shared/inbox.ts";
import { SHOP_INBOX_DAYS } from "../../shared/shop-notes.ts";
import { expiredGrantStatements } from "./app-tokens.ts";
import { isSealed, isSealedBytes, seal, sealBytes } from "../lib/vault.ts";
import { deleteImage, deletePrefix, deleteSlip } from "./storage.ts";
import { problemKeepsChatSql } from "./problems.ts";
import { refundKeepsChatSql } from "./refunds.ts";
import { teamCleanupStatements } from "./team-chat.ts";
import { caseCleanupStatements } from "./cases.ts";
import { purgeClosedChats, retentionStatements } from "./retention.ts";
import { openMeta } from "../lib/chat-crypt.ts";

/** เก็บรูปสลิปไว้กี่วัน (เจ้าของตัดสิน 28 ธ.ค. 2569: 60 วัน เดิม 30) · สลิปค่า Token และค่าบริการที่อนุมัติแล้วเก็บตลอด */
export const SLIP_KEEP_DAYS = 60;
/** แบนเนอร์: ลบรูปหลังแคมเปญจบ 30 วัน (ดูย้อนช่วง 10 วันเผื่อ cron ข้ามวัน) */
export const BANNER_KEEP_DAYS = 30;
/** เบอร์โทร พิกัดส่ง และโน้ตส่งของออเดอร์: ลบเมื่อออเดอร์ไม่มีความเคลื่อนไหว 7 วัน (เจ้าของตัดสิน 12 ธ.ค.) */
export const CONTACT_KEEP_DAYS = 7;

/**
 * ล้างข้อมูลติดต่อของออเดอร์ที่จบแล้ว (ไม่ขยับเกิน CONTACT_KEEP_DAYS วัน ทุกสถานะ เพราะไม่มีออเดอร์ไหนค้างนานขนาดนั้น)
 * ระยะทาง (distance_m) และรายการอาหารยังเก็บไว้สำหรับสถิติ
 */
export const clearOrderContactStatement = (env: Pick<Env, "DB">, t: number) =>
  env.DB.prepare(
    `UPDATE orders SET phone = NULL, delivery_lat = NULL, delivery_lng = NULL, delivery_note = NULL
     WHERE updated_at < ? AND (phone IS NOT NULL OR delivery_lat IS NOT NULL OR delivery_lng IS NOT NULL OR delivery_note IS NOT NULL)`
  ).bind(t - CONTACT_KEEP_DAYS * 86400);

/** ลบข้อมูลชั่วคราวที่หมดอายุ: แชทของออเดอร์ที่ปิดเกิน 24 ชม., เบอร์/พิกัดส่งของออเดอร์เกิน 7 วัน, แจ้งเตือนเกิน 7 วัน (เรื่องของร้าน 30 วัน), ตัวนับ rate limit เก่า */
export async function runDailyCleanup(env: Env) {
  const t = now();
  const closed = await closedChatOrders(env, t);
  const chatFiles = await deleteChatFiles(env, closed);
  const supportFiles = await deleteSupportPhotos(env, t);
  await purgeClosedChats(env, t);
  const [chat, notes, limits, contacts] = await env.DB.batch([
    env.DB.prepare("DELETE FROM order_messages WHERE order_id IN (SELECT value FROM json_each(?))").bind(closed),
    // เรื่องของร้านเก็บ 30 วัน · แชทและฝั่งลูกค้าเก็บ 7 วัน
    env.DB.prepare(
      `DELETE FROM notifications WHERE created_at < ?1 OR (created_at < ?2 AND NOT (1${inboxSql("shop")} AND kind NOT IN (${CHAT_NOTES.map((k) => `'${k}'`).join(",")})))`
    ).bind(t - SHOP_INBOX_DAYS * 86400, t - INBOX_DAYS * 86400),
    env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?").bind(t - 86400),
    clearOrderContactStatement(env, t),
    // ข้อความซัพพอร์ตเก็บ 90 วัน (บันทึกการแก้โดยแอดมินเก็บไว้ ไม่ลบ)
    env.DB.prepare("DELETE FROM support_messages WHERE created_at < ?").bind(t - 90 * 86400),
    // แชทลูกค้ากับทีมงานเก็บ 90 วันเท่ากัน
    ...teamCleanupStatements(env, t),
    ...caseCleanupStatements(env, t),
    ...retentionStatements(env, t),
    // ตัวกันนับยอดแสดงแบนเนอร์ซ้ำ ใช้แค่ช่วง 30 นาที — เก็บไว้ 1 วันพอ
    env.DB.prepare("DELETE FROM ad_people WHERE day < ?").bind(bkkDay(t - AD_PEOPLE_KEEP_DAYS * 86400)),
    env.DB.prepare("DELETE FROM presence_hours WHERE day < ?").bind(bkkDay(t - PRESENCE_KEEP_DAYS * 86400)),
    env.DB.prepare("DELETE FROM chat_notes WHERE pinned = 0 AND created_at < ?").bind(t - 90 * 86400),
    env.DB.prepare("DELETE FROM ad_banner_viewers WHERE slot < ?").bind(Math.floor(t / 1800) - 48),
    // รหัสยืนยันอีเมล (สมัคร/ลืมรหัสผ่าน) ที่หมดอายุ
    env.DB.prepare("DELETE FROM email_codes WHERE expires_at < ?").bind(t),
    // แอปมือถือ: เครื่องที่ไม่ได้ใช้จน refresh token หมดอายุ
    ...expiredGrantStatements(env, t),
    // ร้านที่ปิดถาวร: โอนคืนส่วนลดครบแล้วจึงลบพร้อมเพย์
    clearClosedShops(env),
    clearPayoutHistory(env, t),
    // รูปตอนส่งถึงลบไปพร้อมแชทแล้ว
    env.DB.prepare("UPDATE orders SET delivered_photo = NULL WHERE delivered_photo IS NOT NULL AND id IN (SELECT value FROM json_each(?))").bind(closed),
    // ทักร้านก่อนสั่ง: เงียบครบ 3 วัน
    ...deleteAsk(env.DB, "last_at < ?", t - ASK_KEEP_SEC),
    env.DB.prepare("DELETE FROM ask_messages WHERE chat_id NOT IN (SELECT id FROM ask_chats)"),
  ]);
  const encrypted = await encryptLegacy(env);
  const files = await deleteOldFiles(env, t);
  return {
    chat_files: chatFiles,
    support_files: supportFiles,
    files,
    chat: chat.meta.changes,
    order_contacts: contacts.meta.changes,
    notifications: notes.meta.changes,
    rate_limits: limits.meta.changes,
    encrypted,
  };
}

/**
 * ทยอยเข้ารหัสข้อมูลเงินและแชทที่บันทึกไว้ก่อนเปิดการเข้ารหัส (ทำซ้ำได้ ไม่เข้ารหัสซ้ำ)
 * จำกัดจำนวนต่อรอบ กันงาน cron ยาวเกิน
 */
export async function encryptLegacy(env: Env, limit = 200) {
  if (!env.DATA_KEY && !env.DATA_KEY_2) return { skipped: "no DATA_KEY" };
  const out: Record<string, number> = {};
  const cols: [table: string, idCol: string, col: string][] = [
    ["shops", "id", "promptpay_id"],
    ["shops", "id", "bank_account"],
    ["payout_changes", "id", "old_id"],
    ["payout_changes", "id", "new_id"],
    ["orders", "id", "qr_payload"],
    ["orders", "id", "slip_trans_ref"],
    ["orders", "id", "rest_trans_ref"],
    ["token_topups", "id", "slip_trans_ref"],
    ["platform_fees", "id", "slip_trans_ref"],
    ["refunds", "id", "account_no"],
    ["refunds", "id", "account_name"],
    ["refunds", "id", "bank"],
    ["saved_refund_accounts", "user_id", "account_no"],
    ["saved_refund_accounts", "user_id", "account_name"],
    ["saved_refund_accounts", "user_id", "bank"],
    // แชททุกห้อง (เจ้าของสั่ง 23 ธ.ค. 2569)
    ["order_messages", "id", "body"],
    ["order_messages", "id", "meta"],
    ["ask_messages", "id", "body"],
    ["ask_messages", "id", "meta"],
    ["support_messages", "id", "body"],
    ["support_messages", "id", "meta"],
    ["team_messages", "id", "body"],
    ["team_messages", "id", "meta"],
    ["chat_reports", "id", "excerpt"],
    // แฮชรหัสผ่านที่ตั้งก่อนเพิ่มชั้นกุญแจ
    ["users", "id", "password_hash"],
  ];
  for (const [table, idCol, col] of cols) {
    const { results } = await env.DB.prepare(
      `SELECT ${idCol} AS id, ${col} AS v FROM ${table} WHERE ${col} IS NOT NULL AND ${col} != '' AND ${col} NOT LIKE 'enc_:%' LIMIT ?`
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

/** ออเดอร์ที่ปิดเกิน 24 ชม. และยังมีข้อความค้างอยู่ (JSON ของ id) · ข้อความกับออเดอร์อยู่คนละฐาน จึงถามทีละฝั่ง */
async function closedChatOrders(env: Env, t: number) {
  const { results: rooms } = await env.DB.prepare("SELECT DISTINCT order_id AS id FROM order_messages").all<{ id: string }>();
  if (!rooms.length) return "[]";
  const { results } = await env.DB.prepare(
    `SELECT id FROM orders WHERE id IN (SELECT value FROM json_each(?)) AND status IN ('completed','cancelled','rejected') AND updated_at < ? AND NOT ${problemKeepsChatSql("orders.id")} AND NOT ${refundKeepsChatSql("orders", String(t))}`
  )
    .bind(ids(rooms.map((r) => r.id)), t - 24 * 3600, t - 24 * 3600)
    .all<{ id: string }>();
  return ids(results.map((r) => r.id));
}

/** รูปในแชท (key chat/{orderId}/...) ลบพร้อมข้อความแชท: ออเดอร์ที่ปิดเกิน 24 ชม. */
async function deleteChatFiles(env: Env, closed: string) {
  if (!env.SLIPS) return 0;
  const { results } = await env.DB.prepare("SELECT DISTINCT order_id AS id FROM order_messages WHERE order_id IN (SELECT value FROM json_each(?)) LIMIT 500")
    .bind(closed)
    .all<{ id: string }>();
  let n = 0;
  for (const { id } of results) n += await deletePrefix(env, `chat/${id}/`);
  return n;
}

/** รูปในห้องแอดมินของร้าน: ลบไฟล์ก่อน แล้วค่อยลบแถวข้อความที่ครบ 90 วัน */
async function deleteSupportPhotos(env: Env, t: number) {
  const { results } = await env.DB.prepare("SELECT shop_id, meta FROM support_messages WHERE kind = 'image' AND created_at < ?")
    .bind(t - 90 * 86400)
    .all<{ shop_id: string; meta: string | null }>();
  for (const m of results) {
    const file = ((await openMeta(env, m.meta)) as { photo?: string } | null)?.photo;
    if (file) await deleteImage(env, `support/${m.shop_id}/${file}`);
  }
  // รูปที่ทีมงานส่งให้ลูกค้า
  const { results: team } = await env.DB.prepare("SELECT id, user_id FROM team_messages WHERE kind = 'image' AND created_at < ?")
    .bind(t - 90 * 86400)
    .all<{ id: string; user_id: string }>();
  for (const m of team) await deleteImage(env, `team/${m.user_id}/${m.id}`);
  return results.length + team.length;
}

/**
 * ลบรูปสลิปที่เก็บครบกำหนด (ออเดอร์ ส่วนเพิ่ม คืนเงิน และสลิป Token ที่ไม่ผ่าน) แล้วล้าง slip_key
 * ไม่ลบถ้ายังมีเรื่องค้าง: ข้อพิพาทที่เปิดอยู่ หรือคืนเงินที่ยังไม่จบ · เลขอ้างอิงกันสลิปซ้ำ (slip_refs) เก็บต่อ
 */
export async function deleteOldFiles(env: Env, t: number, limit = 300) {
  const cut = t - SLIP_KEEP_DAYS * 86400;
  const jobs: [table: string, sql: string][] = [
    [
      "orders",
      `SELECT id, slip_key FROM orders o WHERE slip_key IS NOT NULL AND COALESCE(slip_uploaded_at, created_at) < ?1
         AND status IN ('completed','cancelled','rejected')
         AND NOT EXISTS (SELECT 1 FROM disputes d WHERE d.order_id = o.id AND d.status = 'open')
         AND NOT EXISTS (SELECT 1 FROM refunds r WHERE r.order_id = o.id AND r.status != 'done')
       LIMIT ?2`,
    ],
    ["orders:rest", `SELECT id, rest_slip_key AS slip_key FROM orders o WHERE rest_slip_key IS NOT NULL AND slip_key IS NULL LIMIT ?2 + 0 * ?1`],
    [
      "order_extras",
      `SELECT id, slip_key FROM order_extras WHERE slip_key IS NOT NULL AND updated_at < ?1 AND (status IN ('paid','rejected','cancelled')
         OR (status = 'accepted' AND EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND o.status IN ('completed','cancelled','rejected')))) LIMIT ?2`,
    ],
    ["refunds", `SELECT id, slip_key FROM refunds WHERE slip_key IS NOT NULL AND updated_at < ?1 AND status = 'done' LIMIT ?2`],
    ["token_topups", `SELECT id, slip_key FROM token_topups WHERE slip_key IS NOT NULL AND created_at < ?1 AND status IN ('rejected','cancelled') LIMIT ?2`],
    // สลิปบิลที่จ่ายแล้วและ Token ที่เติมสำเร็จไม่ลบ: เจ้าของเป็นคนลบเอง
  ];
  const out: Record<string, number> = {};
  for (const [table, sql] of jobs) {
    const { results } = await env.DB.prepare(sql).bind(cut, limit).all<{ id: string; slip_key: string }>();
    for (const r of results) {
      await deleteSlip(env, r.slip_key);
      const sql = table === "orders:rest" ? "UPDATE orders SET rest_slip_key = NULL WHERE id = ?" : `UPDATE ${table} SET slip_key = NULL WHERE id = ?`;
      await env.DB.prepare(sql).bind(r.id).run();
    }
    out[table] = results.length;
  }
  // แบนเนอร์ที่จบเกิน 30 วัน (แถวเก็บไว้เป็นประวัติ ลบแค่ไฟล์รูป)
  const { results: banners } = await env.DB.prepare(
    `SELECT b.image_key FROM ad_banners b WHERE b.ends_at < ?1 AND b.ends_at >= ?2
       AND NOT EXISTS (SELECT 1 FROM ad_banners x WHERE x.image_key = b.image_key AND x.ends_at >= ?1)`
  )
    .bind(t - BANNER_KEEP_DAYS * 86400, t - (BANNER_KEEP_DAYS + 10) * 86400)
    .all<{ image_key: string }>();
  for (const b of banners) await deleteSlip(env, b.image_key);
  out.banners = banners.length;
  return out;
}
