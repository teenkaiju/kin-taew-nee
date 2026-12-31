/**
 * ลูกค้าและร้านยกเลิกข้อความที่ส่งไปแล้ว (#229 · เจ้าของสั่ง 31 ธ.ค. 2569) ใช้ในแชทออเดอร์และถามก่อนสั่ง
 * แถวเดิมกลายเป็น kind "unsent" รหัสและเวลาเท่าเดิม · ข้อความเดิมไม่เหลือในฐานข้อมูล · ห้องทีมงานใช้กฎของแอดมิน 24 ชม. (team-chat.ts)
 */
import { openChat, sealChat } from "../lib/chat-crypt.ts";
import type { Env } from "../types.ts";
import type { AuthorView } from "./chat-live.ts";
import { now } from "./auth.ts";
import { UNSENT_TEXT } from "./team-chat.ts";

/** เวลาที่ยกเลิกได้หลังส่ง (เซิร์ฟเวอร์เป็นคนนับ) */
export const OWN_UNSEND_SEC = 15 * 60;
/** การ์ด สลิป และเรื่องเงินยกเลิกแบบนี้ไม่ได้ */
const KINDS = ["text", "image", "sticker"];
const KIND_SQL = KINDS.map((k) => `'${k}'`).join(",");

type Said = { sender: string; kind: string; meta?: unknown };
type Me = { side: string; owner: boolean };

/** ยกเลิกได้ไหม (ยังไม่ดูเวลา): คนที่ส่งเอง · เจ้าของร้านยกเลิกของหน้าร้านได้ · ข้อความอัตโนมัติไม่มีคนพิมพ์ = ไม่ได้ · รูปหลักฐานส่งถึง = ไม่ได้ */
export const mayUnsend = (m: Said, by: Pick<AuthorView, "role" | "me"> | null | undefined, me: Me) =>
  KINDS.includes(m.kind) && !(m.meta as { proof?: unknown } | null)?.proof && m.sender === me.side && !!by && (by.me || (me.owner && by.role === "front"));

type Row = { id: string; created_at: number; kind: string };
export type Unsent = { ok: true } | { error: string; code?: string; status: 403 | 409 };

/** เปลี่ยนแถวเป็น "ยกเลิกข้อความแล้ว" · กดซ้ำหรือสองเครื่องพร้อมกันได้ผลเดียว */
export async function unsendRow(env: Env, table: "order_messages" | "ask_messages", m: Row, allowed: boolean): Promise<Unsent> {
  if (m.kind === "unsent") return { ok: true };
  if (!allowed) return { error: "ข้อความนี้ยกเลิกไม่ได้", status: 403 };
  const late: Unsent = { error: "ส่งเกิน 15 นาทีแล้ว ยกเลิกไม่ได้", code: "too_late", status: 409 };
  const since = now() - OWN_UNSEND_SEC;
  if (m.created_at < since) return late;
  await env.DB.prepare(`UPDATE ${table} SET kind = 'unsent', body = ?, meta = NULL WHERE id = ? AND kind IN (${KIND_SQL})`)
    .bind(await sealChat(env, UNSENT_TEXT), m.id)
    .run();
  return { ok: true };
}

/** เอาแจ้งเตือนที่มีข้อความนั้นออกจากกล่องของอีกฝั่ง (ตัวอย่างข้อความเข้ารหัสอยู่ จึงถอดมาเทียบ เฉพาะช่วงเวลาที่ส่ง) */
export async function dropChatNotes(env: Env, users: string[], url: string, at: number, preview: string) {
  const { results } = await env.DB.prepare(
    `SELECT id, user_id, body FROM notifications
     WHERE user_id IN (SELECT value FROM json_each(?)) AND kind = 'chat' AND url = ? AND created_at BETWEEN ? AND ? ORDER BY created_at`
  )
    .bind(JSON.stringify([...new Set(users)]), url, at - 60, at + 60)
    .all<{ id: string; user_id: string; body: string }>();
  const done = new Set<string>();
  const drop: string[] = [];
  for (const n of results) {
    // ข้อความเหมือนกันสองครั้ง: เอาออกคนละรายการ
    if (done.has(n.user_id) || (await openChat(env, n.body)) !== preview) continue;
    done.add(n.user_id);
    drop.push(n.id);
  }
  if (drop.length) await env.DB.prepare("DELETE FROM notifications WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(drop)).run();
}
