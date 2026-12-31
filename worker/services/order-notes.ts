/**
 * หมายเหตุที่ร้านใส่ในออเดอร์จากแชท (#213) · แยกจากหมายเหตุที่ลูกค้าเขียนตอนสั่ง (order_items.note) ซึ่งไม่ถูกแก้
 * ใส่ แก้ และลบได้จนกว่าอาหารจะเสร็จ · ไม่เปลี่ยนราคา · ยกเลิกข้อความต้นทางแล้วหมายเหตุยังอยู่
 * ข้อความมาจากแชท จึงเข้ารหัสก่อนจัดเก็บเหมือนแชท (คลังออเดอร์เก่าเก็บแบบเข้ารหัสต่อ)
 */
import { openChatRows, sealChat } from "../lib/chat-crypt.ts";
import type { Env, Order } from "../types.ts";
import { archivedDetail } from "./archive.ts";
import { orderStillIn } from "./orders.ts";
import { newId } from "./auth.ts";

export type ShopNote = { id: string; item_id: string | null; body: string; created_at: number };
export const NOTE_MAX = 140;
/** ต่อออเดอร์: กันบัตรครัวยาวจนอ่านไม่ได้ */
export const NOTES_PER_ORDER = 20;
/** ก่อนอาหารเสร็จเท่านั้น: หลังจากนี้ครัวไม่เห็นแล้ว */
export const NOTE_OK: Order["status"][] = ["pending_payment", "awaiting_slip", "slip_review", "preparing"];

export const openNotes = <T extends ShopNote>(env: Env, rows: T[]) => openChatRows(env, rows, "body");

export async function shopNotes(env: Env, order: Pick<Order, "id" | "archived_at">): Promise<ShopNote[]> {
  if (order.archived_at) return openNotes(env, (await archivedDetail(env, order.id))?.shop_notes ?? []);
  const { results } = await env.DB.prepare("SELECT id, item_id, body, created_at FROM order_shop_notes WHERE order_id = ? ORDER BY created_at, rowid")
    .bind(order.id)
    .all<ShopNote>();
  return openNotes(env, results);
}

/** ส่งให้แอป: รหัสกับข้อความ */
const brief = ({ id, body }: ShopNote) => ({ id, body });
export const notesOfItem = (notes: ShopNote[], itemId: string) => notes.filter((n) => n.item_id === itemId).map(brief);
export const notesOfOrder = (notes: ShopNote[]) => notes.filter((n) => !n.item_id).map(brief);
export const withItemNotes = <T extends { id: string }>(items: T[], notes: ShopNote[]) => items.map((i) => ({ ...i, shop_notes: notesOfItem(notes, i.id) }));

/** บรรทัดในแชท: ร้านใส่อะไรไว้ในออเดอร์ · แตะแล้วแก้หรือลบได้ (ฝั่งร้าน) */
export const noteEvents = (notes: ShopNote[], shop: boolean) =>
  notes.map((n) => ({
    key: "note" as const,
    at: n.created_at,
    text: `${shop ? "ใส่ในออเดอร์แล้ว" : "ร้านใส่ในออเดอร์แล้ว"}: ${n.body}`,
    note_id: n.id,
    note: n.body,
  }));

const STILL = orderStillIn(...NOTE_OK);

/** เทียบสถานะในคำสั่งเดียวกับที่เขียน: ครัวกด "เสร็จแล้ว" พร้อมกัน หมายเหตุจะไม่ค้างในออเดอร์ที่ทำเสร็จไปแล้ว */
export async function addNote(env: Env, orderId: string, n: { item: string | null; body: string; by: string; at: number }) {
  const id = newId();
  const r = await env.DB.prepare(
    `INSERT INTO order_shop_notes (id, order_id, item_id, body, author_id, created_at)
     SELECT ?, ?, ?, ?, ?, ? WHERE ${STILL} AND (SELECT COUNT(*) FROM order_shop_notes WHERE order_id = ?) < ${NOTES_PER_ORDER}`
  )
    .bind(id, orderId, n.item, await sealChat(env, n.body), n.by, n.at, orderId, orderId)
    .run();
  return r.meta.changes ? id : null;
}
export async function editNote(env: Env, orderId: string, id: string, body: string) {
  const r = await env.DB.prepare(`UPDATE order_shop_notes SET body = ? WHERE id = ? AND order_id = ? AND ${STILL}`)
    .bind(await sealChat(env, body), id, orderId, orderId)
    .run();
  return r.meta.changes > 0;
}
export const dropNote = (env: Env, orderId: string, id: string) =>
  env.DB.prepare(`DELETE FROM order_shop_notes WHERE id = ? AND order_id = ? AND ${STILL}`)
    .bind(id, orderId, orderId)
    .run()
    .then((r) => r.meta.changes > 0);
