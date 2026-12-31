import type { Quote } from "@/components/ChatReply.tsx";
import type { Extra, OrderInfo } from "@/components/OrderRoomCards.tsx";

/** ใครในร้านเป็นคนพิมพ์ · ลูกค้าไม่เห็นชื่อ เห็นแค่ร้านหรือคนส่ง */
export type Author = { role: "owner" | "front" | "courier"; name: string | null; me: boolean };
export type Msg = {
  id: string;
  body: string;
  created_at: number;
  mine: boolean;
  kind?: string;
  meta?: any;
  by?: Author | null;
  /** รหัสสติกเกอร์ (kind = sticker) */
  sticker?: string;
  /** ตอบกลับข้อความไหน */
  reply?: Quote;
  /** คนที่เปิดอยู่ยกเลิกข้อความนี้ได้ถึงเวลานี้ · ไม่มี = ยกเลิกไม่ได้ */
  unsend_until?: number;
};
/** บรรทัดสถานะออเดอร์ในแชท */
export type ChatEvent = {
  at: number;
  text: string;
  key?: string;
  /** key = note: หมายเหตุที่ร้านใส่ในออเดอร์ */
  note_id?: string;
  note?: string;
};
/** คำตอบของ GET /orders/:id/messages */
export type ChatResp = {
  me: "customer" | "shop";
  /** คนส่งของออเดอร์นี้: ไม่เห็นสลิปและยืนยันเงินไม่ได้ */
  courier?: boolean;
  messages: Msg[];
  open: boolean;
  closes_note: string | null;
  blocked?: boolean;
  extras?: Extra[];
  order?: OrderInfo;
  shop?: { id: string; name: string; lat?: number | null; lng?: number | null };
  /** อีกฝั่งเปิดดูแชทล่าสุดเมื่อไร (ข้อความเราก่อนเวลานี้ = อ่านแล้ว) */
  peer_seen_at?: number;
  peer_typing?: boolean;
  muted?: boolean;
  events?: ChatEvent[];
  /** ร้าน: ข้อความด่วนที่ตั้งเอง */
  quick?: string[] | null;
  /** ข้อความด่วนของคนที่เปิดอยู่ ตามสถานะออเดอร์ตอนนี้ */
  quick_now?: string[];
  /** ร้าน: เก็บเงินเพิ่มด้วย QR ในออเดอร์นี้ได้ */
  can_charge?: boolean;
  /** ออเดอร์จบแล้ว: คุยต่อได้ถึงเวลานี้ แล้วแชทลบเอง */
  deletes_at?: number | null;
};
