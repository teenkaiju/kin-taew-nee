import type { Env } from "../types.ts";
import { blindIndex } from "../lib/vault.ts";

/**
 * กันสลิปใช้ซ้ำ โดยไม่เก็บเลขอ้างอิงสลิป/แฮชรูปแบบอ่านออก (เก็บเป็น HMAC)
 * ค้นทั้งแบบใหม่และแบบเก่า (ข้อมูลก่อนเปิดการเข้ารหัส)
 */
export async function slipRefKeys(env: Env, transRef: string | null, imageHash: string) {
  const refPlain = transRef ?? `img:${imageHash}`;
  return {
    ref: await blindIndex(env, refPlain),
    img: await blindIndex(env, imageHash),
    refPlain,
    imgPlain: imageHash,
  };
}

/** คืน owner (order_id หรือ topup:…) ที่ใช้สลิปนี้ไปแล้ว */
export async function findSlipOwner(env: Env, k: Awaited<ReturnType<typeof slipRefKeys>>): Promise<string | null> {
  const row = await env.DB.prepare("SELECT order_id FROM slip_refs WHERE trans_ref IN (?, ?) OR image_hash IN (?, ?) LIMIT 1")
    .bind(k.ref, k.refPlain, k.img, k.imgPlain)
    .first<{ order_id: string }>();
  return row?.order_id ?? null;
}

export function saveSlipRef(env: Env, k: Awaited<ReturnType<typeof slipRefKeys>>, owner: string, t: number) {
  return env.DB.prepare("INSERT OR REPLACE INTO slip_refs (trans_ref, order_id, image_hash, created_at) VALUES (?, ?, ?, ?)").bind(k.ref, owner, k.img, t);
}
