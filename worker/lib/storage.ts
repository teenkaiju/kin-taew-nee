import type { Env } from "../types.ts";
import { now } from "./auth.ts";

/** เก็บรูปสลิป: ใช้ R2 ถ้ามี binding SLIPS ไม่งั้นเก็บใน D1 (ตาราง slip_blobs) */
export async function putSlip(env: Env, key: string, data: ArrayBuffer, contentType: string) {
  if (env.SLIPS) {
    await env.SLIPS.put(key, data, { httpMetadata: { contentType } });
    return;
  }
  await env.DB.prepare("INSERT OR REPLACE INTO slip_blobs (key, content_type, data, created_at) VALUES (?, ?, ?, ?)")
    .bind(key, contentType, data, now())
    .run();
}

export async function getSlip(env: Env, key: string): Promise<{ body: ReadableStream | ArrayBuffer; contentType: string } | null> {
  if (env.SLIPS) {
    const obj = await env.SLIPS.get(key);
    if (obj) return { body: obj.body, contentType: obj.httpMetadata?.contentType ?? "image/jpeg" };
  }
  const row = await env.DB.prepare("SELECT content_type, data FROM slip_blobs WHERE key = ?")
    .bind(key)
    .first<{ content_type: string; data: number[] | ArrayBuffer }>();
  if (!row) return null;
  const data = row.data instanceof ArrayBuffer ? row.data : new Uint8Array(row.data).buffer;
  return { body: data, contentType: row.content_type };
}

/** ขนาดรูปสูงสุดที่รับ (D1 จำกัดขนาดแถว) */
export const maxSlipBytes = (env: Env) => (env.SLIPS ? 5 : 1.5) * 1024 * 1024;
