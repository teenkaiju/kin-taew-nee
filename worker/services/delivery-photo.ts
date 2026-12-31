import type { Env, Order } from "../types.ts";
import { chatInsert } from "../routes/chat-cards.ts";
import { chatSignal } from "../lib/chat-signal.ts";
import { newId } from "./auth.ts";
import { PHOTO_EXT, putChatPhoto } from "./chat-photo.ts";
import { deleteImage, maxSlipBytes } from "./storage.ts";

/**
 * รูปตอนส่งถึง (เจ้าของสั่ง 28 ธ.ค. 2569): คนส่งถ่ายหรือเลือกรูปตอนกด "ส่งถึงแล้ว"
 * เก็บเป็นรูปในแชทออเดอร์ จึงเห็นได้เฉพาะลูกค้ากับทีมร้าน เข้ารหัส และลบพร้อมแชท · orders.delivered_photo ชี้มาที่รูปล่าสุด
 */
export const DELIVERY_PHOTO_TEXT = "รูปตอนส่งถึง";
export const deliveryPhotoBytes = (env: Env) => Math.min(3 * 1024 * 1024, maxSlipBytes(env));

export type DeliveryPhoto = { id: ReturnType<typeof newId>; file: string; key: string; meta: Record<string, unknown> };

/** เก็บไฟล์ก่อน แล้วค่อยบันทึกออเดอร์ (บันทึกไม่สำเร็จ = เรียก dropDeliveryPhoto) */
export async function storeDeliveryPhoto(env: Env, orderId: string, up: Parameters<typeof putChatPhoto>[3]): Promise<DeliveryPhoto> {
  const id = newId();
  const file = `${id}.${PHOTO_EXT[up.type]}`;
  const key = `chat/${orderId}/${file}`;
  const meta = await putChatPhoto(env, `chat/${orderId}`, file, up);
  return { id, file, key, meta };
}
export const dropDeliveryPhoto = (env: Env, p: DeliveryPhoto | null) => deleteImage(env, p?.key);

/** ใส่รูปลงแชทของออเดอร์ */
export async function postDeliveryPhoto(env: Env, order: Order, p: DeliveryPhoto, t: number) {
  // ข้อความใหม่ต้องมาหลังเวลาที่แต่ละฝั่งลบแชทไว้ ไม่งั้นไม่ขึ้น
  const at = Math.max(t, Math.max(order.chat_cleared_customer ?? 0, order.chat_cleared_shop ?? 0) + 1);
  await (await chatInsert(env, order.id, "shop", "image", DELIVERY_PHOTO_TEXT, { ...p.meta, proof: true }, at, p.id, order.courier_id ?? null)).run();
}

export const tellRoom = (env: Env, orderId: string) => chatSignal(env, orderId, { t: "changed" });
