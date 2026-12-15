/**
 * ของเสริมในแชท (ข้อความด่วนของร้าน · บรรทัดสถานะ) — แยกไว้ให้ทดสอบได้
 */
import type { Order } from "../types.ts";

/** ข้อความด่วนเริ่มต้นของร้าน (ร้านตั้งเองได้ที่ ตั้งค่า · แชท) */
export const SHOP_QUICK_DEFAULT = ["รอสักครู่นะ", "อาหารพร้อมแล้ว", "ของหมด ขอเปลี่ยนได้ไหม", "ขอบคุณ"];
export const QUICK_MAX = 8;

/** ข้อความด่วนของร้าน (อ่านจาก JSON · พังหรือว่าง = ชุดเริ่มต้น) */
export function shopQuickReplies(raw: string | null | undefined): string[] {
  try {
    const a = raw ? JSON.parse(raw) : null;
    if (Array.isArray(a)) {
      const list = a.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, QUICK_MAX);
      if (list.length) return list;
    }
  } catch {
    // ใช้ชุดเริ่มต้น
  }
  return SHOP_QUICK_DEFAULT;
}

/** บรรทัดสถานะในห้องแชท (เวลา + ข้อความ) จากเวลาที่บันทึกในออเดอร์ */
export function statusEvents(o: Order): { at: number; text: string }[] {
  const ev: { at: number; text: string }[] = [];
  if (o.paid_at) ev.push({ at: o.paid_at, text: "ร้านรับออเดอร์แล้ว เริ่มทำอาหาร" });
  if (o.ready_at) {
    const text = o.method === "delivery" ? "ร้านออกไปส่งแล้ว" : o.method === "dinein" ? "เสิร์ฟอาหารแล้ว" : "อาหารพร้อมรับแล้ว";
    ev.push({ at: o.ready_at, text });
  }
  const end: Record<string, string> = {
    delivered: "ส่งถึงแล้ว",
    completed: "รับอาหารแล้ว ออเดอร์จบ",
    cancelled: "ออเดอร์ถูกยกเลิก",
    rejected: "ร้านไม่รับออเดอร์นี้",
  };
  if (end[o.status]) ev.push({ at: o.updated_at, text: end[o.status] });
  return ev;
}
