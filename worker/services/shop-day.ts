import { openChat } from "../lib/chat-crypt.ts";
import type { Env, Order } from "../types.ts";
import { orderView } from "./orders.ts";
import { bkkMidnight } from "../../shared/invite.ts";

/** ข้อมูลหน้าออเดอร์และรายงาน "วันนี้" ของร้าน (เวลาไทย) */

/** หน้าออเดอร์ที่โหลดซ้ำทุก 5 วินาที เห็นออเดอร์ที่จบแล้วย้อนหลังเท่านี้ · ทั้งวันใช้ GET /shop/orders/done */
export const RECENT_SEC = 6 * 3600;
/** ออเดอร์ที่จบแล้วต่อวันสูงสุดที่ส่งให้หน้า "เสร็จ" */
export const DONE_MAX = 200;

/** หน้า "เสร็จ" เริ่มนับจากเที่ยงคืน · ร้านที่ขายข้ามเที่ยงคืนยังเห็นอย่างน้อย 6 ชม. ย้อนหลัง */
export const doneSince = (t: number) => Math.min(bkkMidnight(t), t - RECENT_SEC);

/**
 * ออเดอร์ที่หน้าร้านต้องเห็น: ยังไม่จบ (ทุกอายุ) + จบ/ปฏิเสธหลังเวลา ?2 · ใช้ ?1 = shop id
 * UNION 2 ส่วนที่ใช้ index ของตัวเอง (idx_orders_active, idx_orders_shop_updated)
 */
export const shopOrderIds = `SELECT id FROM orders WHERE status IN ('slip_review','preparing','ready','delivering','delivered','served') AND shop_id = ?1
  UNION SELECT id FROM orders WHERE shop_id = ?1 AND updated_at > ?2 AND status IN ('completed','rejected')`;
/** ลูกค้าเขียนมาก่อนจ่าย: อยู่ในเมนูแชทของร้านเท่านี้หลังข้อความล่าสุด (ส่งข้อความใหม่ = นับใหม่) */
export const UNPAID_CHAT_SEC = 3 * 86400;
/** แชทของออเดอร์ที่ปิดแล้วอยู่เท่านี้ แล้วระบบลบ (ตรงกับแท็บแชทของลูกค้า) */
export const CLOSED_CHAT_SEC = 86400;
/** ยังไม่จ่าย: ร้านยังไม่ต้องทำอะไร จึงไม่ขึ้นหน้าออเดอร์ */
export const UNPAID: readonly string[] = ["pending_payment", "awaiting_slip"];
/** มีข้อความที่ร้านยังเห็น (ร้านลบแชทแล้ว = นับเฉพาะข้อความหลังจากนั้น) */
const hasChat = "EXISTS (SELECT 1 FROM order_messages m WHERE m.order_id = o.id AND m.created_at > o.chat_cleared_shop)";
/**
 * ออเดอร์ที่มีแชทแต่ไม่อยู่หน้าออเดอร์ (ไม่ซ้ำกับ shopOrderIds ที่ ?2 = ตอนนี้ − RECENT_SEC) · ใช้ ?1 = shop id, t = ตัวแปรเวลาตอนนี้
 * 1) ยังไม่จ่าย / ยกเลิกก่อนร้านรับ (index เฉพาะกลุ่มนี้ idx_orders_shop_unpaid: เงื่อนไข status ต้องเขียนเหมือนใน migration)
 * 2) จบเกิน 6 ชม. แต่แชทยังไม่ถูกลบ  3) ปิดไปนานแล้วแต่ยังมีเรื่องแจ้งปัญหาค้าง (แชทยังเปิดอยู่)
 */
const chatOnlyIds = (t: string) => `SELECT o.id FROM orders o WHERE o.shop_id = ?1 AND o.status IN ('pending_payment','awaiting_slip','cancelled')
    AND o.updated_at > ${t} - ${UNPAID_CHAT_SEC} AND (o.status <> 'cancelled' OR o.updated_at > ${t} - ${CLOSED_CHAT_SEC}) AND ${hasChat}
  UNION SELECT o.id FROM orders o WHERE o.shop_id = ?1 AND o.updated_at > ${t} - ${CLOSED_CHAT_SEC} AND o.updated_at <= ${t} - ${RECENT_SEC}
    AND o.status IN ('completed','rejected') AND ${hasChat}
  UNION SELECT o.id FROM order_problems p JOIN orders o ON o.id = p.order_id WHERE p.shop_id = ?1 AND p.status <> 'closed'
    AND o.updated_at <= ${t} - ${CLOSED_CHAT_SEC} AND o.status IN ('completed','rejected','cancelled')`;
/** ทุกแชทที่ร้านเห็นในเมนูแชท (ตัวเลขบนเมนูต้องนับจากชุดเดียวกับรายการ) · ?1 = shop id, ?2 = ตอนนี้ − RECENT_SEC, ?3 = ตอนนี้ */
export const shopChatIds = `${shopOrderIds}
  UNION ${chatOnlyIds("?3")}`;
/** เฉพาะที่จบแล้ว (ใหม่สุดก่อน ไม่เกิน DONE_MAX) */
const doneOrderIds = `SELECT id FROM orders WHERE shop_id = ?1 AND updated_at > ?2 AND status IN ('completed','rejected') ORDER BY updated_at DESC LIMIT ${DONE_MAX}`;

export type ShopOrderRow = Order & {
  customer_name: string;
  customer_flagged: number;
  chat_unread: number;
  chat_last: string | null;
  courier_name: string | null;
};
export type ShopOrderItem = {
  order_id: string;
  menu_item_id: string;
  name: string;
  qty: number;
  price: number;
  options_text: string | null;
  note: string | null;
};

/**
 * โหลดออเดอร์พร้อมรายการอาหาร · which: board = หน้าออเดอร์ (ยังไม่จบ + เพิ่งจบ) · done = จบแล้วตั้งแต่ since
 * chats = มีแชทแต่ไม่อยู่หน้าออเดอร์ (since = เวลาตอนนี้)
 */
export async function loadShopOrders(env: Env, shopId: string, which: "board" | "done" | "chats", since: number) {
  const ids = which === "done" ? doneOrderIds : which === "chats" ? chatOnlyIds("?2") : shopOrderIds;
  // แยก 2 ส่วนให้ใช้ index ได้ (OR ในก้อนเดียวทำให้ D1 ไล่ออเดอร์ทั้งประวัติร้านทุกครั้งที่เช็ก)
  const orders = env.DB.prepare(
    `WITH ids AS (${ids})
     SELECT o.*, u.name AS customer_name, u.verify_mode AS customer_flagged, cu.name AS courier_name,
       (SELECT COUNT(*) FROM order_messages m WHERE m.order_id = o.id AND m.sender = 'customer' AND m.created_at > o.chat_seen_shop) AS chat_unread,
       -- ข้อความล่าสุดของแชท (แสดงในรายการแชทของร้าน) · ใช้ index (order_id, created_at)
       (SELECT json_object('body', m.body, 'sender', m.sender, 'at', m.created_at) FROM order_messages m
         WHERE m.order_id = o.id AND m.created_at > o.chat_cleared_shop ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS chat_last
     FROM ids JOIN orders o ON o.id = ids.id JOIN users u ON u.id = o.customer_id LEFT JOIN users cu ON cu.id = o.courier_id
     ORDER BY o.created_at`
  ).bind(shopId, since);
  // หาออเดอร์ชุดเดิมใน SQL (ไม่ส่ง id ทีละตัว: D1 รับค่าได้ไม่เกิน 100 ตัวต่อคำสั่ง)
  const items = env.DB.prepare(
    `WITH ids AS (${ids})
     SELECT i.order_id, i.menu_item_id, i.name, i.qty, i.price, i.options_text, i.note FROM ids JOIN order_items i ON i.order_id = ids.id`
  ).bind(shopId, since);
  // ถามพร้อมกันรอบเดียว (เดิมรอออเดอร์ก่อนแล้วค่อยถามรายการอาหาร)
  const [o, i] = await env.DB.batch([orders, items]);
  return { orders: await openLast(env, o.results as ShopOrderRow[]), items: i.results as ShopOrderItem[] };
}

/** ข้อความล่าสุดเก็บแบบเข้ารหัส → ถอดไว้ก่อนส่งให้หน้าออเดอร์และหน้าแชท */
const openLast = (env: Env, rows: ShopOrderRow[]) =>
  Promise.all(
    rows.map(async (r) => {
      if (!r.chat_last) return r;
      const m = JSON.parse(r.chat_last) as { body: string };
      return { ...r, chat_last: JSON.stringify({ ...m, body: await openChat(env, m.body) }) };
    })
  );

/** ข้อความล่าสุดของแชทออเดอร์ (JSON จาก SQL) → { body ตัดที่ 80 ตัวอักษร, mine = ร้านส่งเอง, read = ลูกค้าอ่านแล้ว, at } */
function chatLast(raw: string | null, seen: number | null): { body: string; mine: boolean; read: boolean; at: number } | null {
  if (!raw) return null;
  const m = JSON.parse(raw) as { body: string; sender: string; at: number };
  return {
    body: m.body.length > 80 ? m.body.slice(0, 79) + "…" : m.body,
    mine: m.sender === "shop",
    read: m.sender === "shop" && (seen ?? 0) > m.at,
    at: m.at,
  };
}

/**
 * ออเดอร์แบบที่ร้านเห็น · prices = ส่งราคาต่อหน่วยของแต่ละรายการ (รวมตัวเลือกแล้ว เป็นสตางค์)
 * พนักงานไม่ได้ราคา: ไม่มีช่อง price เลย (แอปไม่มีข้อมูล = ไม่แสดง)
 */
export function shopOrderViews(d: { orders: ShopOrderRow[]; items: ShopOrderItem[] }, opts: { prices: boolean; courierName: (name: string) => string }) {
  const byOrder = new Map<string, ShopOrderItem[]>();
  for (const i of d.items) byOrder.set(i.order_id, [...(byOrder.get(i.order_id) ?? []), i]);
  return d.orders.map((o) => ({
    ...orderView(o),
    customer_name: o.customer_name,
    customer_flagged: Boolean(o.customer_flagged),
    chat_unread: o.chat_unread,
    chat_last: chatLast(o.chat_last, o.chat_seen_customer ?? null),
    // ไม่ขึ้นในรายการแชท (ออเดอร์ยังอยู่ตามปกติ): ร้านลบแชทแล้วยังไม่มีข้อความใหม่ หรือออเดอร์จบไปโดยไม่เคยคุยกัน
    chat_hidden: !o.chat_last && (!!o.chat_cleared_shop || o.status === "completed" || o.status === "rejected"),
    courier_name: o.courier_name ? opts.courierName(o.courier_name) : null,
    items: (byOrder.get(o.id) ?? []).map(({ menu_item_id, name, qty, price, options_text, note }) => ({
      menu_item_id,
      name,
      qty,
      ...(opts.prices ? { price } : {}),
      options_text,
      note,
    })),
  }));
}

/**
 * ออเดอร์ที่ร้านเห็นเฉพาะในเมนูแชท · ลูกค้ายังไม่จ่าย (หรือยกเลิกไปแล้ว) = ร้านคุยได้ แต่ยังไม่ได้เบอร์โทรและจุดส่ง
 */
export function chatOnlyViews(...a: Parameters<typeof shopOrderViews>) {
  return shopOrderViews(...a).map((o) =>
    UNPAID.includes(o.status) || o.status === "cancelled" ? { ...o, phone: null, delivery_note: null, delivery_lat: null, delivery_lng: null } : o
  );
}

/**
 * รายงานของวันนี้: ยอดรายชั่วโมง เมนูขายดี และที่ร้านปฏิเสธ
 * นับแบบเดียวกับยอดรายวัน (ออเดอร์สำเร็จ ตามเวลาที่สั่ง) → รวมทุกชั่วโมง = ยอดของวันนี้พอดี
 */
export async function todayReport(env: Env, shopId: string, t: number) {
  const from = bkkMidnight(t);
  const [hours, top, lost] = await Promise.all([
    env.DB.prepare(
      `SELECT CAST(strftime('%H', created_at + 25200, 'unixepoch') AS INTEGER) AS h, COUNT(*) AS orders, SUM(total) AS revenue
       FROM orders WHERE shop_id = ? AND created_at >= ? AND status = 'completed' GROUP BY h ORDER BY h`
    )
      .bind(shopId, from)
      .all<{ h: number; orders: number; revenue: number }>(),
    env.DB.prepare(
      `SELECT i.name, SUM(i.qty) AS qty, SUM(i.qty * i.price) AS revenue FROM orders o JOIN order_items i ON i.order_id = o.id
       WHERE o.shop_id = ? AND o.created_at >= ? AND o.status = 'completed' GROUP BY i.name ORDER BY qty DESC, revenue DESC LIMIT 10`
    )
      .bind(shopId, from)
      .all<{ name: string; qty: number; revenue: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE shop_id = ? AND created_at >= ? AND status = 'rejected'").bind(shopId, from).first<{ n: number }>(),
  ]);
  return { hours_today: hours.results, top_today: top.results, rejected_today: lost?.n ?? 0 };
}
