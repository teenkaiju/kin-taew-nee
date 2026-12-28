import type { Env } from "../types.ts";
import { blindIndex, blindIndexSeed, newKeyState, oldHashSeed, unseal } from "../lib/vault.ts";

/** ตัวคำนวณแฮชของกุญแจเก่า (services/rekey.ts เก็บไว้ให้ก่อนลบกุญแจเก่า) */
export const OLD_HASH_KEY = "slip_hash_seed_1";
async function oldSeed(env: Env): Promise<string | null> {
  if ((await newKeyState(env)) !== "ok") return null;
  if (env.DATA_KEY) return oldHashSeed(env);
  const r = await env.DB.prepare("SELECT value FROM platform_settings WHERE key = ?").bind(OLD_HASH_KEY).first<{ value: string }>();
  return r ? unseal(env, r.value) : null;
}

/**
 * กันสลิปใช้ซ้ำ โดยไม่เก็บเลขอ้างอิงสลิป/แฮชรูปแบบอ่านออก (เก็บเป็น HMAC)
 * ค้นทั้งแบบใหม่ แบบกุญแจเก่า และแบบก่อนเปิดการเข้ารหัส
 */
export async function slipRefKeys(env: Env, transRef: string | null, imageHash: string) {
  const refPlain = transRef ?? `img:${imageHash}`;
  const seed = await oldSeed(env);
  const [ref, img, refOld, imgOld] = await Promise.all([
    blindIndex(env, refPlain),
    blindIndex(env, imageHash),
    seed ? blindIndexSeed(seed, refPlain) : refPlain,
    seed ? blindIndexSeed(seed, imageHash) : imageHash,
  ]);
  return { ref, img, refPlain, imgPlain: imageHash, refOld, imgOld };
}

/** คืน owner (order_id หรือ topup:…) ที่ใช้สลิปนี้ไปแล้ว */
export async function findSlipOwner(env: Env, k: Awaited<ReturnType<typeof slipRefKeys>>): Promise<string | null> {
  const row = await env.DB.prepare(
    "SELECT order_id FROM slip_refs WHERE (trans_ref IN (?, ?, ?) OR image_hash IN (?, ?, ?)) AND order_id NOT LIKE 'refused:%' LIMIT 1"
  )
    .bind(k.ref, k.refOld, k.refPlain, k.img, k.imgOld, k.imgPlain)
    .first<{ order_id: string }>();
  return row?.order_id ?? null;
}

/**
 * จองสลิปให้รายการนี้ในคำสั่งเดียว · false = รายการอื่นจองไปก่อนแล้ว
 * ตรวจด้วย findSlipOwner อย่างเดียวไม่พอ: แนบสลิปใบเดียวกันสองรายการพร้อมกันจะผ่านทั้งคู่
 */
export async function claimSlipRef(env: Env, k: Awaited<ReturnType<typeof slipRefKeys>>, owner: string, t: number): Promise<boolean> {
  const r = await env.DB.prepare(
    `INSERT INTO slip_refs (trans_ref, order_id, image_hash, created_at)
     SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM slip_refs WHERE image_hash = ? AND order_id <> ? AND order_id NOT LIKE 'refused:%')
     ON CONFLICT(trans_ref) DO UPDATE SET order_id = excluded.order_id, image_hash = excluded.image_hash, created_at = excluded.created_at
       WHERE slip_refs.order_id = excluded.order_id OR slip_refs.order_id LIKE 'refused:%'`
  )
    .bind(k.ref, owner, k.img, t, k.img, owner)
    .run();
  return r.meta.changes > 0;
}

/** สลิปที่ตีกลับ (เงินไม่ได้เข้าร้านนี้ หรือสลิปเก่า): ปล่อยให้รายการอื่นใช้ได้ แต่จำไว้ว่าออเดอร์นี้เคยถูกตีกลับ
 * แนบใบเดิมอีกครั้ง = ลูกค้ายืนยันว่าโอนให้ร้านแล้ว ส่งให้ร้านตรวจ (ธนาคารปิดเลขหรือร้านตั้งชื่อผิดได้ ลูกค้าที่จ่ายจริงต้องไม่ติดอยู่) */
export const refuseSlipRef = (env: Env, k: Awaited<ReturnType<typeof slipRefKeys>>, owner: string) =>
  env.DB.prepare("UPDATE slip_refs SET order_id = ? WHERE trans_ref = ? AND order_id = ?").bind(`refused:${owner}`, k.ref, owner).run();

export async function wasRefused(env: Env, k: Awaited<ReturnType<typeof slipRefKeys>>, owner: string): Promise<boolean> {
  return !!(await env.DB.prepare("SELECT 1 FROM slip_refs WHERE trans_ref = ? AND order_id = ?").bind(k.ref, `refused:${owner}`).first());
}
