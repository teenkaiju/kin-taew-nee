/**
 * ของเสริมในแชท (ข้อความด่วนของร้าน · บรรทัดสถานะ) — แยกไว้ให้ทดสอบได้
 */
import type { Order } from "../types.ts";

/** ข้อความด่วนเริ่มต้นของร้าน (ร้านตั้งเองได้ที่ ตั้งค่า · แชท) */
export const SHOP_QUICK_DEFAULT = ["รอสักครู่นะ", "อาหารพร้อมแล้ว", "ของหมด ขอเปลี่ยนได้ไหม", "ขอบคุณ"];
export const QUICK_MAX = 8;

/** ข้อความด่วนที่ร้านตั้งเอง (อ่านจาก JSON) · พังหรือยังไม่ตั้ง = ว่าง */
export function ownQuickReplies(raw: string | null | undefined): string[] {
  try {
    const a = raw ? JSON.parse(raw) : null;
    if (Array.isArray(a)) return a.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, QUICK_MAX);
  } catch {
    // อ่านไม่ได้ = ยังไม่ตั้ง
  }
  return [];
}
/** ข้อความด่วนของร้าน · ยังไม่ตั้ง = ชุดเริ่มต้น */
export function shopQuickReplies(raw: string | null | undefined): string[] {
  const own = ownQuickReplies(raw);
  return own.length ? own : SHOP_QUICK_DEFAULT;
}

/** บรรทัดสถานะในห้องแชท (เวลา + ข้อความ) จากเวลาที่บันทึกในออเดอร์ */
export type StatusEvent = {
  at: number;
  text: string;
  key: "accepted" | "ready" | "out" | "served" | "arrived" | "delivered" | "completed" | "cancelled" | "rejected";
};
export function statusEvents(o: Order): StatusEvent[] {
  const ev: StatusEvent[] = [];
  if (o.paid_at) ev.push({ key: "accepted", at: o.paid_at, text: "ร้านรับออเดอร์แล้ว เริ่มทำอาหาร" });
  if (o.ready_at) {
    const text = o.method === "delivery" ? "ร้านออกไปส่งแล้ว" : o.method === "dinein" ? "เสิร์ฟอาหารแล้ว" : "อาหารพร้อมรับแล้ว";
    ev.push({ key: o.method === "delivery" ? "out" : o.method === "dinein" ? "served" : "ready", at: o.ready_at, text });
  }
  if (o.arrived_at) ev.push({ key: "arrived", at: o.arrived_at, text: "คนส่งมาถึงแล้ว" });
  const end: Record<string, string> = {
    delivered: "ส่งถึงแล้ว",
    completed: "รับอาหารแล้ว ออเดอร์จบ",
    cancelled: "ออเดอร์ถูกยกเลิก",
    rejected: "ร้านไม่รับออเดอร์นี้",
  };
  if (end[o.status]) ev.push({ key: o.status as StatusEvent["key"], at: o.updated_at, text: end[o.status] });
  return ev;
}

/** การ์ดออเดอร์ที่ขึ้นเองในห้องแชท (เจ้าของสั่ง 30 ธ.ค. 2569): เวลาที่ลูกค้าจ่าย · null = ยังไม่จ่าย ไม่มีการ์ด
 * ไม่ใช่ข้อความในฐานข้อมูล: ไม่นับเป็นข้อความค้าง ไม่ทำให้รายการแชทของร้านเต็ม และการ์ดเปลี่ยนตามสถานะเอง */
export function placedAt(o: Order): number | null {
  if (["pending_payment", "awaiting_slip"].includes(o.status)) return null;
  return o.slip_uploaded_at ?? o.paid_claimed_at ?? o.paid_at ?? (o.total === 0 ? o.created_at : null);
}
