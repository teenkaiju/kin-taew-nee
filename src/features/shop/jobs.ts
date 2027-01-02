import type { LastMsg } from "@/components/ChatBits.tsx";

/** งานส่งของคนส่ง (GET /shop/deliveries) · ใช้ทั้งหน้างานส่ง หน้าแชท และตัวเลขบนแท็บ */
export const JOBS_PATH = "/shop/deliveries";

export type Job = {
  id: string;
  code: string;
  status: string;
  total: number;
  paid: boolean;
  customer_name: string;
  /** มีเฉพาะตอนกำลังไปส่ง */
  phone?: string | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  delivery_note: string | null;
  distance_m: number | null;
  /** เรียกลูกค้ามารับแล้วเมื่อไหร่ */
  arrived_at?: number | null;
  updated_at: number;
  chat_unread: number;
  chat_last: (LastMsg & { at: number }) | null;
  /** รูปตอนส่งถึง (รหัสข้อความรูปในแชท) */
  photo: string | null;
  items: { name: string; qty: number; options_text: string | null }[];
};
export type Jobs = { jobs: Job[]; on_duty: boolean; shop?: { lat: number | null; lng: number | null } };

export const jobPhoto = (orderId: string, id: string) => `/api/orders/${orderId}/messages/${id}/photo`;
