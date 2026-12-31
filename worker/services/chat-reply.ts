/**
 * ตอบกลับข้อความ (#212) ใช้ร่วมกันทุกห้องแชท
 * - ข้อความใหม่เก็บแค่รหัสของข้อความเดิมใน meta (เข้ารหัสเหมือนข้อความ) ไม่มีสำเนาข้อความเดิม
 * - เนื้อหาย่ออ่านสดตอนเปิดห้อง จากข้อความที่คนอ่านเห็นได้อยู่แล้วเท่านั้น · ไม่เห็น = "ข้อความเดิมถูกลบแล้ว"
 */
import type { Env } from "../types.ts";

export const UNSENT = "unsent";
const QUOTE_MAX = 120;

type Room = { table: "order_messages" | "ask_messages" | "team_messages" | "support_messages"; col: string; id: string };

/** ช่อง reply_to ที่แอปส่งมา: ไม่ส่ง = null · ไม่ใช่ข้อความในห้องนี้ = error */
export async function readReplyTo(env: Env, room: Room, v: unknown): Promise<{ id: string | null } | { error: string }> {
  if (v == null || v === "") return { id: null };
  if (typeof v !== "string" || v.length > 64) return { error: "ไม่พบข้อความที่ตอบกลับ" };
  const m = await env.DB.prepare(`SELECT 1 AS ok FROM ${room.table} WHERE id = ? AND ${room.col} = ?`).bind(v, room.id).first();
  return m ? { id: v } : { error: "ไม่พบข้อความที่ตอบกลับ" };
}

const replyTo = (meta: unknown) => {
  const id = (meta as { reply_to?: unknown } | null | undefined)?.reply_to;
  return typeof id === "string" ? id : null;
};

const stickerOf = (meta: unknown) => (meta as { sticker?: string } | null | undefined)?.sticker;

type Row = { id: string; body: string; kind?: string; meta?: unknown; mine: boolean };
/** ข้อความเดิมแบบย่อ · gone = ลบหรือยกเลิกไปแล้ว (body ว่าง) */
export type Quote = { id: string; body: string; kind: string; mine: boolean; gone?: "deleted" | "unsent"; sticker?: string };

function quote<T extends Row>(id: string, m: T | undefined, who: (m: T) => object): Quote {
  if (!m) return { id, body: "", kind: "text", mine: false, gone: "deleted" };
  const base = { id, kind: m.kind ?? "text", mine: m.mine, ...who(m) };
  if (m.kind === UNSENT) return { ...base, body: "", gone: "unsent" };
  const sticker = stickerOf(m.meta);
  return { ...base, body: m.body.length > QUOTE_MAX ? `${m.body.slice(0, QUOTE_MAX - 1)}…` : m.body, ...(sticker ? { sticker } : {}) };
}

/**
 * เติมช่อง reply ให้ข้อความที่ตอบกลับ และช่อง sticker ให้สติกเกอร์
 * who = บอกว่าใครพิมพ์ข้อความเดิม (ช่องเดียวกับในข้อความ) · older = อ่านข้อความเดิมที่เก่ากว่าหน้านี้ เฉพาะที่คนอ่านเห็นได้
 */
export async function withReplies<T extends Row>(
  list: T[],
  who: (m: T) => object,
  older: (ids: string[]) => Promise<T[]>
): Promise<(T & { reply?: Quote; sticker?: string })[]> {
  const byId = new Map(list.map((m) => [m.id, m]));
  const miss = [...new Set(list.flatMap((m) => replyTo(m.meta) ?? []))].filter((id) => !byId.has(id));
  if (miss.length) for (const m of await older(miss)) byId.set(m.id, m);
  return list.map((m) => {
    const id = replyTo(m.meta);
    const code = m.kind === "sticker" ? stickerOf(m.meta) : undefined;
    if (!id && !code) return m;
    // แอปรุ่นเก่าเห็น meta แล้ววาดเป็นการ์ด: ส่งออกไปแค่ช่อง reply และ sticker
    const { reply_to: _id, sticker: _code, ...rest } = m.meta as Record<string, unknown>;
    return {
      ...m,
      meta: Object.keys(rest).length ? rest : null,
      ...(id ? { reply: quote(id, byId.get(id), who) } : {}),
      ...(code ? { sticker: code } : {}),
    };
  });
}
