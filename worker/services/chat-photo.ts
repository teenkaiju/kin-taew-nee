/**
 * รูปในแชททุกห้อง (เจ้าของสั่ง 30 ธ.ค. 2569: ในแชทใช้รูปเล็ก แตะแล้วเห็นรูปเต็ม)
 * เก็บ 2 ไฟล์ข้างกัน: รูปเต็ม 1280 และรูปเล็ก 320 (ไม่บังคับ แอปรุ่นเก่าไม่ส่ง) · เข้ารหัสและลบพร้อมกัน
 */
import type { Context } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { getSlip, putSlip, readImageUpload, thumbKeyFor, thumbKeys } from "./storage.ts";

export const PHOTO_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
type Upload = Exclude<Awaited<ReturnType<typeof readImageUpload>>, { error: string }>;

/** เก็บรูปเต็มกับรูปเล็ก แล้วคืนข้อมูลที่ใส่ในข้อความ · w h ให้ห้องแชทจองที่ไว้ก่อนรูปโหลดเสร็จ */
export async function putChatPhoto(env: Env, dir: string, file: string, up: Pick<Upload, "buf" | "type" | "thumb" | "size">) {
  const key = `${dir}/${file}`;
  await Promise.all([putSlip(env, key, up.buf, up.type), up.thumb ? putSlip(env, thumbKeyFor(key, up.thumb.type), up.thumb.buf, up.thumb.type) : null]);
  return { photo: file, ...(up.thumb ? { sm: true } : {}), ...up.size };
}

/** ส่งรูปออกไป · ?s=1 = รูปเล็ก (ไม่มีรูปเล็กก็ส่งรูปเต็ม) */
export async function sendChatPhoto(c: Context<AppEnv>, key: string) {
  let obj: Awaited<ReturnType<typeof getSlip>> = null;
  if (c.req.query("s") === "1") for (const k of thumbKeys(key)) if ((obj = await getSlip(c.env, k))) break;
  obj ??= await getSlip(c.env, key);
  if (!obj) return c.text("not found", 404);
  return c.body(obj.body as ArrayBuffer, 200, { "Content-Type": obj.contentType, "Cache-Control": "private, max-age=3600" });
}

/** ชื่อไฟล์ในข้อความต้องเป็นชื่อที่เราตั้งเองเท่านั้น */
export const photoFile = (meta: unknown) => {
  const f = (meta as { photo?: unknown } | null)?.photo;
  return typeof f === "string" && /^[\w-]+\.(jpg|png|webp)$/.test(f) ? f : null;
};
