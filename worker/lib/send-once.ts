import type { Context, Next } from "hono";
import type { AppEnv } from "../types.ts";
import { SEND_KEY, sendIdOf } from "../../shared/send-id.ts";

/**
 * ส่งข้อความซ้ำได้โดยไม่ขึ้นสองครั้ง (เน็ตหลุดหลังเซิร์ฟเวอร์รับไปแล้ว แต่คำตอบมาไม่ถึงเครื่อง)
 * - แอปตั้งรหัสให้แต่ละข้อความเอง ส่งมาในหัว `X-Send-Id` และใช้รหัสเดิมทุกครั้งที่ลองใหม่ · `X-Send-Try` = ครั้งที่เท่าไร (เริ่มที่ 1)
 * - รหัสข้อความในฐานข้อมูลคิดจาก บัญชี + ห้อง + รหัสของแอป จึงเดาหรือทับข้อความของคนอื่นไม่ได้
 * - ครั้งที่ 2 ขึ้นไป: มีข้อความนี้แล้ว = ตอบเหมือนส่งสำเร็จ ไม่บันทึกและไม่แจ้งเตือนซ้ำ
 * - ไม่ส่งหัวนี้มา (แอปรุ่นเก่า) = ทำงานเหมือนเดิม · ดู docs/CHAT-REALTIME.md "ส่งแล้วไม่ซ้ำ ไม่หาย"
 */
const ROOMS: [RegExp, string][] = [
  [/^\/api\/orders\/[^/]+\/messages(?:\/photo)?$/, "order_messages"],
  [/^\/api\/(?:shop\/support|admin\/support\/[^/]+)\/(?:messages|photo)$/, "support_messages"],
  [/^\/api\/(?:team-chat|admin\/team-chats\/[^/]+)\/(?:messages|photo)$/, "team_messages"],
  [/^\/api\/(?:shops\/[^/]+\/ask|shop\/asks\/[^/]+\/messages)$/, "ask_messages"],
];

/** ที่อยู่นี้บันทึกข้อความลงตารางไหน · null = ไม่ใช่การส่งข้อความ */
export const messageTable = (path: string) => ROOMS.find(([re]) => re.test(path))?.[1] ?? null;

export async function sendOnce(c: Context<AppEnv>, next: Next) {
  const user = c.var.user;
  const table = c.req.method === "POST" && user ? messageTable(c.req.path) : null;
  const key = c.req.header("X-Send-Id") ?? "";
  if (!table || !SEND_KEY.test(key)) return next();
  const id = await sendIdOf(user!.id, c.req.path, key);
  if (Number(c.req.header("X-Send-Try") ?? 1) > 1) {
    const old = await c.env.DB.prepare(`SELECT created_at FROM ${table} WHERE id = ?`).bind(id).first<{ created_at: number }>();
    if (old) return c.json({ ok: true, id, created_at: old.created_at });
  }
  c.set("sendId", id);
  await next();
}
