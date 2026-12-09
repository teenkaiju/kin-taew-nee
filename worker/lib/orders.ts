import type { Env, Order } from "../types.ts";
import { now } from "./auth.ts";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function orderCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function pickupCode(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
}

/** สถานะถัดไปเมื่อร้านกด "ไปขั้นต่อไป" แยกตามวิธีรับ */
export const NEXT_STATUS: Record<Order["method"], Partial<Record<Order["status"], Order["status"]>>> = {
  pickup: { preparing: "ready", ready: "completed" },
  delivery: { preparing: "delivering", delivering: "delivered", delivered: "completed" },
  dinein: { preparing: "served", served: "completed" },
};

/** สถานะที่ลูกค้ากด "ได้รับแล้ว" ได้ */
export const CUSTOMER_CAN_COMPLETE: Order["status"][] = ["ready", "delivered", "served"];

/** QR หมดอายุแล้วแต่ยังไม่แนบสลิป → awaiting_slip (ทำแบบ lazy ตอนอ่าน) */
export async function refreshExpiry(env: Env, order: Order): Promise<Order> {
  if (order.status === "pending_payment" && order.qr_expires_at <= now()) {
    await env.DB.prepare("UPDATE orders SET status = 'awaiting_slip', updated_at = ? WHERE id = ? AND status = 'pending_payment'")
      .bind(now(), order.id)
      .run();
    return { ...order, status: "awaiting_slip" };
  }
  return order;
}

export async function loadOrderItems(env: Env, orderId: string) {
  const { results } = await env.DB.prepare("SELECT id, menu_item_id, name, price, qty FROM order_items WHERE order_id = ?")
    .bind(orderId)
    .all();
  return results;
}

/** มุมมองออเดอร์ที่ส่งออก API (ไม่ส่ง slip_key ภายใน) */
export function orderView(o: Order) {
  const { slip_key, qr_payload, slip_check, ...rest } = o;
  return {
    ...rest,
    has_slip: Boolean(slip_key),
    slip_check: slip_check ? JSON.parse(slip_check) : null,
    qr_active: o.status === "pending_payment" && o.qr_expires_at > now(),
  };
}
