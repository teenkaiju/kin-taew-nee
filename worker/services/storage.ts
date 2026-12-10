import type { Context } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { sha256Hex } from "../lib/slip-qr.ts";
import { now } from "./auth.ts";
import { sealBytes, unsealBytes } from "../lib/vault.ts";

/** รูปสาธารณะ (ร้าน/เมนู/แบนเนอร์) ไม่เข้ารหัส — สลิปและไฟล์อื่นเข้ารหัสทั้งหมด */
const isPublic = (key: string) => key.startsWith("images/");

/** เก็บรูปสลิป: ใช้ R2 ถ้ามี binding SLIPS ไม่งั้นเก็บใน D1 (ตาราง slip_blobs) */
export async function putSlip(env: Env, key: string, plain: ArrayBuffer, contentType: string) {
  const data = isPublic(key) ? plain : await sealBytes(env, plain);
  if (env.SLIPS) {
    await env.SLIPS.put(key, data, { httpMetadata: { contentType } });
    return;
  }
  await env.DB.prepare("INSERT OR REPLACE INTO slip_blobs (key, content_type, data, created_at) VALUES (?, ?, ?, ?)").bind(key, contentType, data, now()).run();
}

export async function getSlip(env: Env, key: string): Promise<{ body: ReadableStream | ArrayBuffer; contentType: string } | null> {
  if (env.SLIPS) {
    const obj = await env.SLIPS.get(key);
    if (obj)
      return {
        body: isPublic(key) ? obj.body : await unsealBytes(env, await obj.arrayBuffer()),
        contentType: obj.httpMetadata?.contentType ?? "image/jpeg",
      };
  }
  const row = await env.DB.prepare("SELECT content_type, data FROM slip_blobs WHERE key = ?")
    .bind(key)
    .first<{ content_type: string; data: number[] | ArrayBuffer }>();
  if (!row) return null;
  const data = row.data instanceof ArrayBuffer ? row.data : new Uint8Array(row.data).buffer;
  return { body: isPublic(key) ? data : await unsealBytes(env, data), contentType: row.content_type };
}

/** ขนาดรูปสูงสุดที่รับ (D1 จำกัดขนาดแถว) */
export const maxSlipBytes = (env: Env) => (env.SLIPS ? 5 : 1.5) * 1024 * 1024;

/** อ่านไฟล์รูปจาก form field "file" (ร้าน/เมนู/แบนเนอร์) */
export async function readImageUpload(
  c: Context<AppEnv>,
  maxBytes = 1.5 * 1024 * 1024
): Promise<{ buf: ArrayBuffer; type: string; hash: string } | { error: string }> {
  const form = await c.req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return { error: "กรุณาเลือกรูป" };
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { error: "รองรับเฉพาะรูป JPG, PNG, WEBP" };
  if (file.size > maxBytes) return { error: "รูปใหญ่เกินไป" };
  const buf = await file.arrayBuffer();
  return { buf, type: file.type, hash: await sha256Hex(buf) };
}
