import type { Context } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { sha256Hex } from "../lib/slip-qr.ts";
import { now } from "./auth.ts";
import { sealBytes, unsealBytes } from "../lib/vault.ts";

/** รูปสาธารณะ (ร้าน/เมนู/แบนเนอร์) ไม่เข้ารหัส — สลิปและไฟล์อื่นเข้ารหัสทั้งหมด */
const isPublic = (key: string) => key.startsWith("images/");

/** สำเนารูปทุกคืนอยู่ในที่เก็บ BACKUPS ใต้โฟลเดอร์นี้ (photo-backup.ts) */
export const COPY_PREFIX = "photos/";
export const copyKey = (key: string) => COPY_PREFIX + key;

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

/** ลบไฟล์ (สำเนา, R2 และ D1 ที่ยังไม่ได้ย้าย) · ลบสำเนาก่อน: พลาดแล้วต้นฉบับยังอยู่ให้ลบซ้ำ · key ว่าง = ไม่ทำอะไร */
export async function deleteSlip(env: Env, key: string | null | undefined) {
  if (!key) return;
  if (env.SLIPS) {
    await env.BACKUPS?.delete(copyKey(key));
    await env.SLIPS.delete(key);
  }
  await env.DB.prepare("DELETE FROM slip_blobs WHERE key = ?").bind(key).run();
}

/** รูปเล็กสำหรับการ์ด: images/menu/x/abc.webp → images/menu/x/abc-sm.webp (หรือ .jpeg ถ้าเครื่องบีบ WebP ไม่ได้) */
export const thumbKeys = (key: string) => {
  const base = key.replace(/\.(jpeg|png|webp|svg)$/i, "");
  return [`${base}-sm.webp`, `${base}-sm.jpeg`];
};
export const thumbKeyFor = (key: string, type: string) => `${key.replace(/\.(jpeg|png|webp|svg)$/i, "")}-sm.${type === "image/webp" ? "webp" : "jpeg"}`;

/** ลบรูปพร้อมรูปเล็กของมัน */
export async function deleteImage(env: Env, key: string | null | undefined) {
  if (!key) return;
  await deleteSlip(env, key);
  for (const k of thumbKeys(key)) await deleteSlip(env, k);
}

/** ลบไฟล์ทั้งหมดที่ขึ้นต้นด้วย prefix ใน R2 พร้อมสำเนา (เช่นรูปในแชทของออเดอร์) */
export async function deletePrefix(env: Env, prefix: string) {
  if (!env.SLIPS) return 0;
  if (env.BACKUPS) await clearPrefix(env.BACKUPS, copyKey(prefix));
  return clearPrefix(env.SLIPS, prefix);
}

async function clearPrefix(bucket: R2Bucket, prefix: string) {
  let n = 0;
  let cursor: string | undefined;
  do {
    const list = await bucket.list({ prefix, cursor, limit: 1000 });
    const keys = list.objects.map((o) => o.key);
    if (keys.length) await bucket.delete(keys);
    n += keys.length;
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  return n;
}

/**
 * ย้ายไฟล์เก่าจาก D1 (slip_blobs) ไป R2 ทีละชุด (cron ทุก 5 นาที เรียกซ้ำจนหมด)
 * ย้ายข้อมูลตามที่เก็บอยู่ (เข้ารหัสแล้วก็ยังเข้ารหัส) แล้วลบแถวใน D1 · อ่านไฟล์ระหว่างย้ายได้ตลอด (getSlip ดู R2 ก่อนแล้วค่อย D1)
 */
export async function moveBlobsToR2(env: Env, limit = 20) {
  if (!env.SLIPS) return { skipped: "no R2" };
  const { results } = await env.DB.prepare("SELECT key FROM slip_blobs ORDER BY created_at LIMIT ?").bind(limit).all<{ key: string }>();
  let moved = 0;
  for (const { key } of results) {
    const row = await env.DB.prepare("SELECT content_type, data FROM slip_blobs WHERE key = ?")
      .bind(key)
      .first<{ content_type: string; data: number[] | ArrayBuffer }>();
    if (!row) continue;
    const data = row.data instanceof ArrayBuffer ? row.data : new Uint8Array(row.data).buffer;
    // ไฟล์ใหม่ที่อัปโหลดหลังเปิด R2 อาจมี key เดียวกันอยู่แล้ว (รูปเดิมเป๊ะ) → ไม่ทับ
    if (!(await env.SLIPS.head(key))) await env.SLIPS.put(key, data, { httpMetadata: { contentType: row.content_type } });
    await env.DB.prepare("DELETE FROM slip_blobs WHERE key = ?").bind(key).run();
    moved++;
  }
  const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM slip_blobs").first<{ n: number }>();
  return { moved, left: left?.n ?? 0 };
}

/** ไบต์แรกของไฟล์ตรงกับชนิดรูปที่บอกมา (กันไฟล์อื่นที่ตั้งชื่อเป็นรูป) */
export function isImageBytes(buf: ArrayBuffer, type: string) {
  const b = new Uint8Array(buf.slice(0, 12));
  if (type === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (type === "image/webp") return String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP";
  return false;
}

/** ขนาดรูปสูงสุดที่รับ (D1 จำกัดขนาดแถว) */
export const maxSlipBytes = (env: Env) => (env.SLIPS ? 5 : 1.5) * 1024 * 1024;

/** รูปเล็กไม่เกินนี้ (320–480px ปกติราว 10–40 KB) */
export const MAX_THUMB_BYTES = 200 * 1024;

type Thumb = { buf: ArrayBuffer; type: string };

/** อ่านไฟล์รูปจาก form field "file" (ร้าน/เมนู/แบนเนอร์) และรูปเล็กจาก field "thumb" ถ้ามี */
export async function readImageUpload(
  c: Context<AppEnv>,
  maxBytes = 1.5 * 1024 * 1024
): Promise<{ buf: ArrayBuffer; type: string; hash: string; thumb?: Thumb; size?: { w: number; h: number } } | { error: string }> {
  const form = await c.req.formData();
  const thumb = await readThumb(form.get("thumb"));
  if (thumb && "error" in thumb) return thumb;
  const file = form.get("file");
  if (!(file instanceof File)) return { error: "กรุณาเลือกรูป" };
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { error: "รองรับเฉพาะรูป JPG, PNG, WEBP" };
  if (file.size > maxBytes) return { error: "รูปใหญ่เกินไป" };
  const buf = await file.arrayBuffer();
  if (!isImageBytes(buf, file.type)) return { error: "ไฟล์นี้ไม่ใช่รูป JPG, PNG, WEBP" };
  return { buf, type: file.type, hash: await sha256Hex(buf), thumb: thumb ?? undefined, size: readSize(form) };
}

/** ขนาดรูปที่เครื่องบอกมา (ไม่บังคับ) · ใช้จองที่บนจอเท่านั้น */
function readSize(form: FormData) {
  const [w, h] = ["w", "h"].map((k) => Number(form.get(k)));
  return [w, h].every((n) => Number.isInteger(n) && n > 0 && n <= 10_000) ? { w, h } : undefined;
}

/** รูปเล็ก: ไม่บังคับ (แอปรุ่นเก่าไม่ส่ง) · ส่งมาแล้วต้องเป็น WebP/JPEG จริงและไม่ใหญ่ */
async function readThumb(v: FormDataEntryValue | null): Promise<Thumb | { error: string } | null> {
  if (!(v instanceof File)) return null;
  if (!/^image\/(jpeg|webp)$/.test(v.type) || v.size > MAX_THUMB_BYTES) return { error: "รูปเล็กไม่ถูกต้อง" };
  const buf = await v.arrayBuffer();
  if (!isImageBytes(buf, v.type)) return { error: "รูปเล็กไม่ถูกต้อง" };
  return { buf, type: v.type };
}
