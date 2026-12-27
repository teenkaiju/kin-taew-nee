import type { Env } from "../types.ts";
import { openChat, openChatRows, sealChat } from "../lib/chat-crypt.ts";
import { chatSignal } from "../lib/chat-signal.ts";
import { newId } from "./auth.ts";
import { askRoom } from "./live-room.ts";

/** ลูกค้าทักร้านก่อนสั่ง: ห้องละ 1 คู่ ลูกค้า–ร้าน ไม่ผูกกับออเดอร์ (docs/PRODUCT-RULES.md) */
export const ASK_KEEP_SEC = 3 * 86400;
export const ASK_MAX = 200;
const AUTO_GAP_SEC = 3600;

export type AskSender = "customer" | "shop";
export type AskChat = {
  id: string;
  shop_id: string;
  customer_id: string;
  created_at: number;
  last_at: number;
  seen_customer: number;
  seen_shop: number;
  auto_at: number;
  cleared_customer: number;
  cleared_shop: number;
};
type Msg = { id: string; sender: AskSender; body: string; auto: number; created_at: number };

const short = (b: string) => (b.length > 80 ? b.slice(0, 79) + "…" : b);

/** ห้องที่ยังไม่หมดอายุ (cron ลบจริงทุกคืน) */
export const askOf = (env: Env, shopId: string, customerId: string, t: number) =>
  env.DB.prepare("SELECT * FROM ask_chats WHERE shop_id = ? AND customer_id = ? AND last_at > ?")
    .bind(shopId, customerId, t - ASK_KEEP_SEC)
    .first<AskChat>();

export const shopAsk = (env: Env, shopId: string, id: string, t: number) =>
  env.DB.prepare("SELECT * FROM ask_chats WHERE id = ? AND shop_id = ? AND last_at > ?")
    .bind(id, shopId, t - ASK_KEEP_SEC)
    .first<AskChat>();

/** ข้อความที่ฝั่งนี้ยังเห็น (ลบแชทแล้ว = เฉพาะหลังจากนั้น) */
export async function askMessages(env: Env, chat: AskChat, me: AskSender) {
  const { results } = await env.DB.prepare(
    "SELECT id, sender, body, auto, created_at FROM ask_messages WHERE chat_id = ? AND created_at > ? ORDER BY created_at, rowid LIMIT ?"
  )
    .bind(chat.id, chat[`cleared_${me}`], ASK_MAX + 5)
    .all<Msg>();
  return (await openChatRows(env, results, "body")).map((m) => ({ ...m, auto: Boolean(m.auto), mine: m.sender === me }));
}

/** เปิดห้อง = อ่านแล้วถึงข้อความล่าสุด */
export async function markAskSeen(env: Env, chat: AskChat, who: AskSender) {
  await env.DB.prepare(`UPDATE ask_chats SET seen_${who} = MAX(seen_${who}, last_at) WHERE id = ?`).bind(chat.id).run();
  await chatSignal(env, askRoom(chat.shop_id, chat.customer_id), { t: "seen", role: who }, who);
}

/** ลบแชทฝั่งตัวเอง: อีกฝั่งยังเห็น · ทักใหม่ = ห้องกลับมาเฉพาะข้อความใหม่ */
export const clearAsk = (env: Env, chat: AskChat, who: AskSender) =>
  env.DB.prepare(`UPDATE ask_chats SET cleared_${who} = last_at, seen_${who} = last_at WHERE id = ?`).bind(chat.id).run();

/** ส่งข้อความ (สร้างห้องให้เมื่อลูกค้าทักครั้งแรก) · first = อีกฝั่งไม่มีข้อความค้างอ่าน แจ้งเตือนครั้งเดียวต่อรอบ */
export async function postAsk(env: Env, shopId: string, customerId: string, sender: AskSender, body: string, at: number, auto?: string | null) {
  const old = await env.DB.prepare("SELECT * FROM ask_chats WHERE shop_id = ? AND customer_id = ?").bind(shopId, customerId).first<AskChat>();
  // หมดอายุแล้วแต่ cron ยังไม่ลบ: เริ่มห้องใหม่ ข้อความเก่าต้องไม่กลับมา
  const live = old && old.last_at > at - ASK_KEEP_SEC ? old : null;
  if (live) {
    const n = await env.DB.prepare("SELECT COUNT(*) n FROM ask_messages WHERE chat_id = ?").bind(live.id).first<{ n: number }>();
    if ((n?.n ?? 0) >= ASK_MAX) return { error: "ข้อความในแชทนี้เต็มแล้ว สั่งอาหารแล้วคุยต่อในแชทของออเดอร์ได้" } as const;
  }
  const id = live?.id ?? newId();
  // เวลาเก็บเป็นวินาที: ให้เวลาในห้องเดินหน้าเสมอ ข้อความในวินาทีเดียวกันจึงไม่ถูกนับว่าอ่านแล้ว
  const t = Math.max(at, (live?.last_at ?? 0) + 1);
  const reply = sender === "customer" && auto && t - (live?.auto_at ?? 0) >= AUTO_GAP_SEC ? auto : null;
  const mid = newId();
  const insert = "INSERT INTO ask_messages (id, chat_id, sender, body, auto, created_at) VALUES (?, ?, ?, ?, ?, ?)";
  await env.DB.batch([
    ...(old && !live ? deleteAsk(env.DB, "id = ?", old.id) : []),
    ...(live
      ? []
      : [
          env.DB.prepare("INSERT INTO ask_chats (id, shop_id, customer_id, created_at, last_at, seen_customer) VALUES (?, ?, ?, ?, ?, ?)").bind(
            id,
            shopId,
            customerId,
            t,
            t,
            t
          ),
        ]),
    env.DB.prepare(insert).bind(mid, id, sender, await sealChat(env, body), 0, t),
    ...(reply ? [env.DB.prepare(insert).bind(newId(), id, "shop", await sealChat(env, reply), 1, t + 1)] : []),
    // ข้อความอัตโนมัติไม่นับว่าร้านอ่านแล้ว
    env.DB.prepare(`UPDATE ask_chats SET last_at = ?, seen_${sender} = ?${reply ? ", auto_at = ?" : ""} WHERE id = ?`).bind(
      ...(reply ? [t + 1, t, t, id] : [t, t, id])
    ),
  ]);
  await chatSignal(env, askRoom(shopId, customerId), { t: "changed" });
  const peer = sender === "customer" ? "shop" : "customer";
  const waiting = live
    ? await env.DB.prepare("SELECT 1 AS x FROM ask_messages WHERE chat_id = ? AND sender = ? AND created_at > ? AND id <> ? LIMIT 1")
        .bind(id, sender, live[`seen_${peer}`], mid)
        .first()
    : null;
  return { id: mid, chat_id: id, created_at: t, first: !waiting } as const;
}

const lastSql =
  "(SELECT json_object('body', m.body, 'sender', m.sender, 'at', m.created_at) FROM ask_messages m WHERE m.chat_id = a.id ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1)";
async function lastOf(env: Env, raw: string | null, me: AskSender, peerSeen: number) {
  if (!raw) return null;
  const m = JSON.parse(raw) as { body: string; sender: AskSender; at: number };
  return { body: short(await openChat(env, m.body)), mine: m.sender === me, read: m.sender === me && peerSeen >= m.at, at: m.at };
}

/** รายการของร้าน: เห็นชื่อเล่นหรือชื่อแบบย่อเท่านั้น ไม่มีเบอร์และที่อยู่ */
export async function shopAsks(env: Env, shopId: string, t: number, nameOf: (name: string) => string) {
  const { results } = await env.DB.prepare(
    `SELECT a.id, a.created_at, a.seen_customer, u.name, u.nickname, ${lastSql} AS last,
       (SELECT COUNT(*) FROM ask_messages m WHERE m.chat_id = a.id AND m.sender = 'customer' AND m.created_at > a.seen_shop) AS unread
     FROM ask_chats a JOIN users u ON u.id = a.customer_id
     WHERE a.shop_id = ? AND a.last_at > ? AND a.last_at > a.cleared_shop AND NOT EXISTS (SELECT 1 FROM customer_blocks b WHERE b.shop_id = a.shop_id AND b.user_id = a.customer_id)
     ORDER BY a.last_at DESC LIMIT 50`
  )
    .bind(shopId, t - ASK_KEEP_SEC)
    .all<{ id: string; created_at: number; seen_customer: number; name: string; nickname: string | null; last: string | null; unread: number }>();
  return Promise.all(
    results.map(async (r) => ({
      id: r.id,
      created_at: r.created_at,
      customer_name: r.nickname?.trim() || nameOf(r.name),
      last: await lastOf(env, r.last, "shop", r.seen_customer),
      unread: r.unread,
    }))
  );
}

export async function shopAskUnread(env: Env, shopId: string, t: number) {
  const r = await env.DB.prepare(
    `SELECT COUNT(*) n FROM ask_chats a JOIN ask_messages m ON m.chat_id = a.id AND m.sender = 'customer' AND m.created_at > a.seen_shop
     WHERE a.shop_id = ? AND a.last_at > ? AND NOT EXISTS (SELECT 1 FROM customer_blocks b WHERE b.shop_id = a.shop_id AND b.user_id = a.customer_id)`
  )
    .bind(shopId, t - ASK_KEEP_SEC)
    .first<{ n: number }>();
  return r?.n ?? 0;
}

const notBlocked = "NOT EXISTS (SELECT 1 FROM shop_blocks b WHERE b.user_id = a.customer_id AND b.shop_id = a.shop_id)";
export async function customerAsks(env: Env, userId: string, t: number) {
  const { results } = await env.DB.prepare(
    `SELECT a.shop_id, s.name AS shop_name, a.last_at, a.seen_shop, ${lastSql} AS last,
       (SELECT COUNT(*) FROM ask_messages m WHERE m.chat_id = a.id AND m.sender = 'shop' AND m.created_at > a.seen_customer) AS unread
     FROM ask_chats a JOIN shops s ON s.id = a.shop_id WHERE a.customer_id = ? AND a.last_at > ? AND a.last_at > a.cleared_customer AND ${notBlocked} ORDER BY a.last_at DESC LIMIT 30`
  )
    .bind(userId, t - ASK_KEEP_SEC)
    .all<{ shop_id: string; shop_name: string; last_at: number; seen_shop: number; last: string | null; unread: number }>();
  return Promise.all(
    results.map(async ({ seen_shop, ...r }) => ({ ...r, last: await lastOf(env, r.last, "customer", seen_shop), deletes_at: r.last_at + ASK_KEEP_SEC }))
  );
}

/** จำนวนห้องที่ร้านตอบแล้วยังไม่อ่าน และข้อความล่าสุด (แถบแจ้งในแอป) */
export async function customerAskUnread(env: Env, userId: string, t: number) {
  const { results } = await env.DB.prepare(
    `SELECT a.shop_id, s.name AS shop_name, m.body, m.created_at AS at FROM ask_chats a JOIN shops s ON s.id = a.shop_id
     JOIN ask_messages m ON m.chat_id = a.id AND m.sender = 'shop' AND m.created_at > a.seen_customer
     WHERE a.customer_id = ? AND a.last_at > ? AND ${notBlocked} ORDER BY m.created_at DESC LIMIT 30`
  )
    .bind(userId, t - ASK_KEEP_SEC)
    .all<{ shop_id: string; shop_name: string; body: string; at: number }>();
  const top = results[0];
  return { count: new Set(results.map((r) => r.shop_id)).size, latest: top ? { ...top, body: short(await openChat(env, top.body)) } : null };
}

/** ลบทั้งห้องตามเงื่อนไข (คอลัมน์ของ ask_chats) */
export const deleteAsk = (db: D1Database, where: string, value: string | number) => [
  db.prepare(`DELETE FROM ask_messages WHERE chat_id IN (SELECT id FROM ask_chats WHERE ${where})`).bind(value),
  db.prepare(`DELETE FROM ask_chats WHERE ${where}`).bind(value),
];
