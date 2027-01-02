import { type ShopNote, notesOfItem, notesOfOrder, openNotes } from "./order-notes.ts";
import { orderChats } from "./pick.ts";
import { openChat } from "../lib/chat-crypt.ts";
import type { Env, Order } from "../types.ts";
import { orderView, unpaidCaseSql } from "./orders.ts";
import { applyStep } from "./order-step.ts";
import { REFUND_CHAT_DAYS, refundKeepsChatSql } from "./refunds.ts";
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
/**
 * ออเดอร์ที่มีแชทแต่ไม่อยู่หน้าออเดอร์ (ไม่ซ้ำกับ shopOrderIds ที่ ?2 = ตอนนี้ − RECENT_SEC) · ใช้ ?1 = shop id, t = ตัวแปรเวลาตอนนี้
 * 1) ยังไม่จ่าย / ยกเลิกก่อนร้านรับ (index เฉพาะกลุ่มนี้ idx_orders_shop_unpaid: เงื่อนไข status ต้องเขียนเหมือนใน migration)
 *    เงื่อนไข "มีข้อความ" ตรวจทีหลังในโค้ด (แชทอยู่คนละฐาน) · ข้อ 3 โชว์แม้ไม่มีข้อความ
 * 2) จบเกิน 6 ชม. แต่แชทยังไม่ถูกลบ  3) ปิดไปนานแล้วแต่ยังมีเรื่องแจ้งปัญหาค้าง (แชทยังเปิดอยู่)  4) ยังคืนเงินไม่จบ (ไม่เกิน 7 วัน)
 */
const chatOnlyIds = (t: string) => `SELECT o.id FROM orders o WHERE o.shop_id = ?1 AND o.status IN ('pending_payment','awaiting_slip','cancelled')
    AND o.updated_at > ${t} - ${UNPAID_CHAT_SEC} AND (o.status <> 'cancelled' OR o.updated_at > ${t} - ${CLOSED_CHAT_SEC})
  UNION SELECT o.id FROM orders o WHERE o.shop_id = ?1 AND o.updated_at > ${t} - ${CLOSED_CHAT_SEC} AND o.updated_at <= ${t} - ${RECENT_SEC}
    AND o.status IN ('completed','rejected')
  UNION SELECT o.id FROM order_problems p JOIN orders o ON o.id = p.order_id WHERE p.shop_id = ?1 AND p.status <> 'closed'
    AND o.updated_at <= ${t} - ${CLOSED_CHAT_SEC} AND o.status IN ('completed','rejected','cancelled')
  UNION SELECT o.id FROM orders o WHERE o.shop_id = ?1 AND o.updated_at <= ${t} - ${CLOSED_CHAT_SEC} AND o.updated_at > ${t} - ${REFUND_CHAT_DAYS * 86400}
    AND o.status IN ('completed','rejected','cancelled') AND ${refundKeepsChatSql("o", t)}`;
/** ทุกแชทที่ร้านเห็นในเมนูแชท (ตัวเลขบนเมนูต้องนับจากชุดเดียวกับรายการ) · ?1 = shop id, ?2 = ตอนนี้ − RECENT_SEC, ?3 = ตอนนี้
 *  ครอบวงเล็บเพราะ D1 ต่อ UNION ได้ไม่เกิน 5 ท่อนต่อชั้น */
export const shopChatIds = `${shopOrderIds}
  UNION SELECT id FROM (${chatOnlyIds("?3")})`;
/** เฉพาะที่จบแล้ว (ใหม่สุดก่อน ไม่เกิน DONE_MAX) */
const doneOrderIds = `SELECT id FROM orders WHERE shop_id = ?1 AND updated_at > ?2 AND status IN ('completed','rejected') ORDER BY updated_at DESC LIMIT ${DONE_MAX}`;

export type ShopOrderRow = Order & {
  customer_name: string;
  customer_flagged: number;
  chat_unread: number;
  chat_last: string | null;
  courier_name: string | null;
  extras_paid: number;
  not_paid_report: "open" | "closed" | null;
};
export type ShopOrderItem = {
  id: string;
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
       st.from_status AS step_from, st.to_status AS step_to, st.pressed_at AS step_at,
       (SELECT COALESCE(SUM(e.amount), 0) FROM order_extras e WHERE e.order_id = o.id AND e.status IN ('paid_review','paid')) AS extras_paid,
       CASE WHEN ${unpaidCaseSql("o.id")} = 'open' THEN 'open' WHEN ${unpaidCaseSql("o.id")} IS NOT NULL THEN 'closed' END AS not_paid_report
     FROM ids JOIN orders o ON o.id = ids.id JOIN users u ON u.id = o.customer_id LEFT JOIN users cu ON cu.id = o.courier_id
     LEFT JOIN order_steps st ON st.order_id = o.id
     ORDER BY o.created_at`
  ).bind(shopId, since);
  // หาออเดอร์ชุดเดิมใน SQL (ไม่ส่ง id ทีละตัว: D1 รับค่าได้ไม่เกิน 100 ตัวต่อคำสั่ง)
  const items = env.DB.prepare(
    `WITH ids AS (${ids})
     SELECT i.id, i.order_id, i.menu_item_id, i.name, i.qty, i.price, i.options_text, i.note FROM ids JOIN order_items i ON i.order_id = ids.id`
  ).bind(shopId, since);
  // ถามพร้อมกันรอบเดียว (เดิมรอออเดอร์ก่อนแล้วค่อยถามรายการอาหาร)
  // หมายเหตุที่ร้านใส่จากแชท (#213)
  const notes = env.DB.prepare(
    `WITH ids AS (${ids})
     SELECT n.order_id, n.id, n.item_id, n.body, n.created_at FROM ids JOIN order_shop_notes n ON n.order_id = ids.id ORDER BY n.created_at, n.rowid`
  ).bind(shopId, since);
  const [o, i, n] = await env.DB.batch([orders, items, notes]);
  // ร้านกดเลื่อนสถานะไว้ ยังไม่ครบ 10 วินาที: ร้านเห็นสถานะใหม่แล้ว (services/order-step.ts)
  const rows = (o.results as (ShopOrderRow & { step_from: Order["status"] | null; step_to: Order["status"]; step_at: number })[]).map(
    ({ step_from, step_to, step_at, ...r }): ShopOrderRow => applyStep(r, step_from && { from_status: step_from, to_status: step_to, pressed_at: step_at })
  );
  // ข้อความล่าสุดและที่ยังไม่อ่าน มาจากฐานแชท
  const chats = await orderChats(
    env,
    rows.map((r) => ({ id: r.id, seen: r.chat_seen_shop ?? 0, cleared: r.chat_cleared_shop ?? 0 })),
    "customer"
  );
  for (const r of rows) {
    const chat = chats.get(r.id);
    r.chat_unread = chat?.unread ?? 0;
    r.chat_last = chat?.last ? JSON.stringify(chat.last) : null;
  }
  const kept = which === "chats" ? rows.filter((r) => r.chat_last || (r.updated_at <= since - CLOSED_CHAT_SEC && !UNPAID.includes(r.status))) : rows;
  return {
    orders: await openLast(env, kept),
    items: i.results as ShopOrderItem[],
    notes: await openNotes(env, n.results as (ShopNote & { order_id: string })[]),
  };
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
export function chatLast(raw: string | null, seen: number | null): { body: string; mine: boolean; read: boolean; at: number } | null {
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
export function shopOrderViews(
  d: { orders: ShopOrderRow[]; items: ShopOrderItem[]; notes: (ShopNote & { order_id: string })[] },
  opts: { prices: boolean; courierName: (name: string) => string }
) {
  const byOrder = new Map<string, ShopOrderItem[]>();
  for (const i of d.items) byOrder.set(i.order_id, [...(byOrder.get(i.order_id) ?? []), i]);
  return d.orders.map((o) => ({
    ...orderView(o),
    // หมายเหตุทั้งออเดอร์ที่ร้านใส่จากแชท
    shop_notes: notesOfOrder(d.notes.filter((n) => n.order_id === o.id)),
    customer_name: o.customer_name,
    customer_flagged: Boolean(o.customer_flagged),
    // ลูกค้าจ่ายเพิ่มในแชทแล้วเท่านี้: ร้านยกเลิกต้องคืน total + ยอดนี้
    extras_paid: o.extras_paid ?? 0,
    // ร้านแจ้งเงินไม่เข้าแล้ว: open = รอทีมงานตรวจ · closed = ทีมงานปิดเรื่องแล้ว แจ้งซ้ำไม่ได้
    not_paid_report: o.not_paid_report,
    chat_unread: o.chat_unread,
    chat_last: chatLast(o.chat_last, o.chat_seen_customer ?? null),
    // ไม่ขึ้นในรายการแชท (ออเดอร์ยังอยู่ตามปกติ): ร้านลบแชทแล้วยังไม่มีข้อความใหม่ หรือออเดอร์จบไปโดยไม่เคยคุยกัน
    chat_hidden: !o.chat_last && (!!o.chat_cleared_shop || o.status === "completed" || o.status === "rejected"),
    courier_name: o.courier_name ? opts.courierName(o.courier_name) : null,
    items: (byOrder.get(o.id) ?? []).map(({ id, menu_item_id, name, qty, price, options_text, note }) => ({
      menu_item_id,
      name,
      qty,
      ...(opts.prices ? { price } : {}),
      options_text,
      note,
      shop_notes: notesOfItem(d.notes, id),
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
