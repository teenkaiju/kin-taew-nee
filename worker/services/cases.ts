import { openChat, sealChat } from "../lib/chat-crypt.ts";
import type { Env } from "../types.ts";
import { HELP, cleanTopic, topicTitle, type CaseSide } from "../../shared/help-topics.ts";
import { now } from "./auth.ts";
import { CASE_CHAT_KEEP_SEC } from "./retention.ts";

/**
 * เคสของแชทแอดมิน (เจ้าของสั่ง 23 ธ.ค. 2569): ข้อความแรกเปิดเคส · แอดมินกดปิดได้ · พิมพ์ใหม่หลังปิด = เคสใหม่
 * ทีมงานตอบแล้วอีกฝ่ายเงียบเกิน 3 วัน ปิดเอง · ให้ดาวได้ภายใน 7 วันหลังปิด ครั้งเดียวต่อเคส
 */
export const CASE_IDLE_SEC = 3 * 86400;
export const RATE_SEC = 7 * 86400;
export const CASE_KEEP_SEC = 90 * 86400;
export const CASE_NOTE_MAX = 300;

/** ข้อความในห้องเมื่อปิดเคส (คำแปลอยู่ใน en-help.ts) */
export const CLOSED_TEXT = { team: "แอดมินปิดเคสนี้แล้ว", auto: "ปิดเคสนี้แล้ว เพราะไม่มีข้อความใหม่เกิน 3 วัน" } as const;

export type CaseRow = {
  no: number;
  side: CaseSide;
  ref_id: string;
  topic: string;
  opened_at: number;
  last_user_at: number;
  last_team_at: number;
  closed_at: number | null;
  closed_by: string | null;
  stars: number | null;
  note: string | null;
  rated_at: number | null;
};

export const lastCase = (env: Env, side: CaseSide, ref: string) =>
  env.DB.prepare("SELECT * FROM support_cases WHERE side = ? AND ref_id = ? ORDER BY no DESC LIMIT 1").bind(side, ref).first<CaseRow>();

/** คำสั่งที่ต้องรันพร้อมบันทึกข้อความ: ไม่มีเคสเปิดอยู่ = เปิดใหม่ แล้วจำว่าใครพูดล่าสุดเมื่อไร */
export function touchCase(env: Env, side: CaseSide, ref: string, who: "user" | "team" | "system", t: number, topic?: unknown): D1PreparedStatement[] {
  const col = who === "user" ? "last_user_at" : who === "team" ? "last_team_at" : null;
  return [
    env.DB.prepare("INSERT OR IGNORE INTO support_cases (side, ref_id, topic, opened_at) VALUES (?, ?, ?, ?)").bind(side, ref, cleanTopic(side, topic), t),
    ...(col ? [env.DB.prepare(`UPDATE support_cases SET ${col} = ? WHERE side = ? AND ref_id = ? AND closed_at IS NULL`).bind(t, side, ref)] : []),
  ];
}

/** ที่ร้าน/ลูกค้าเห็น: ไม่บอกว่าแอดมินคนไหนปิด */
export async function caseView(env: Env, k: CaseRow | null) {
  if (!k) return null;
  const t = now();
  return {
    no: k.no,
    topic: k.topic,
    title: topicTitle(k.side, k.topic),
    open: k.closed_at == null,
    opened_at: k.opened_at,
    closed_at: k.closed_at,
    // แชทของเคสที่ปิดแล้วลบเองเมื่อไร
    deletes_at: k.closed_at == null ? null : k.closed_at + CASE_CHAT_KEEP_SEC,
    can_rate: k.closed_at != null && k.rated_at == null && t - k.closed_at <= RATE_SEC,
    stars: k.stars,
    note: await openChat(env, k.note),
  };
}

/** ร้านหรือลูกค้าลบแชทฝั่งตัวเอง: ได้หลังปิดเคสแล้ว · ทีมงานยังเห็นจนครบ 48 ชม. */
export async function clearOwnChat(env: Env, side: CaseSide, ref: string): Promise<string | null> {
  if ((await lastCase(env, side, ref))?.closed_at == null) return "ลบได้หลังทีมงานปิดเคสแล้ว";
  await (
    side === "shop"
      ? env.DB.prepare("UPDATE support_threads SET cleared_shop = last_at, seen_shop = MAX(seen_shop, last_at) WHERE shop_id = ?")
      : env.DB.prepare("UPDATE team_threads SET cleared_customer = last_at, seen_customer = MAX(seen_customer, last_at) WHERE user_id = ?")
  )
    .bind(ref)
    .run();
  return null;
}

/** เคสล่าสุด + เมนูช่วยเหลือ (ส่งเฉพาะตอนไม่มีเคสเปิด: มีเคสอยู่แล้วเข้าแชทเดิมเลย) */
export async function caseState(env: Env, side: CaseSide, ref: string) {
  const k = await caseView(env, await lastCase(env, side, ref));
  return { case: k, help: k?.open ? null : HELP[side] };
}

/** ปิดเคสที่เปิดอยู่ · คืนเลขเคส หรือ null ถ้าไม่มีเคสเปิด (กดซ้ำ/ปิดพร้อมกันสองคน) */
export async function closeCase(env: Env, side: CaseSide, ref: string, by: string): Promise<number | null> {
  const r = await env.DB.prepare("UPDATE support_cases SET closed_at = ?, closed_by = ? WHERE side = ? AND ref_id = ? AND closed_at IS NULL RETURNING no")
    .bind(now(), by, side, ref)
    .first<{ no: number }>();
  return r?.no ?? null;
}

export async function rateCase(env: Env, side: CaseSide, ref: string, no: number, input: Record<string, unknown>): Promise<string | null> {
  const stars = Number(input.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return "เลือกดาว 1–5";
  const note = typeof input.note === "string" ? input.note.trim().slice(0, CASE_NOTE_MAX) : "";
  const t = now();
  const r = await env.DB.prepare(
    `UPDATE support_cases SET stars = ?, note = ?, rated_at = ?
     WHERE no = ? AND side = ? AND ref_id = ? AND closed_at >= ? AND rated_at IS NULL`
  )
    .bind(stars, note ? await sealChat(env, note) : null, t, no, side, ref, t - RATE_SEC)
    .run();
  return r.meta.changes ? null : "ให้คะแนนเคสนี้ไม่ได้แล้ว";
}

/** คะแนนเฉลี่ย 30 วันล่าสุด ทั้งร้านและลูกค้า (หลังบ้าน) */
export async function caseScore(env: Env) {
  const r = await env.DB.prepare("SELECT AVG(stars) AS avg, COUNT(*) AS n FROM support_cases WHERE rated_at >= ?")
    .bind(now() - 30 * 86400)
    .first<{ avg: number | null; n: number }>();
  return { avg: r?.avg == null ? null : Math.round(r.avg * 10) / 10, count: r?.n ?? 0 };
}

/** เคสที่ทีมงานตอบแล้วเงียบเกิน 3 วัน (งานรายวันเอาไปปิด) */
export async function idleCases(env: Env, t: number) {
  const { results } = await env.DB.prepare(
    "SELECT side, ref_id FROM support_cases WHERE closed_at IS NULL AND last_team_at > last_user_at AND last_team_at < ? LIMIT 200"
  )
    .bind(t - CASE_IDLE_SEC)
    .all<{ side: CaseSide; ref_id: string }>();
  return results;
}

/** เคสที่ข้อความหมดอายุไปแล้ว (90 วัน) ลบตาม */
export const caseCleanupStatements = (env: Pick<Env, "DB">, t: number) => [
  env.DB.prepare("DELETE FROM support_cases WHERE MAX(opened_at, last_user_at, last_team_at, COALESCE(closed_at, 0)) < ?").bind(t - CASE_KEEP_SEC),
];

/** ช่องของเคสล่าสุดในกล่องแอดมิน (ต่อท้าย SELECT · ref = คอลัมน์ที่เป็นร้าน/ลูกค้า) */
export const caseCols = (side: CaseSide, ref: string) =>
  ["no", "topic", "closed_at", "stars"]
    .map((c) => `(SELECT k.${c} FROM support_cases k WHERE k.side = '${side}' AND k.ref_id = ${ref} ORDER BY k.no DESC LIMIT 1) AS case_${c}`)
    .join(", ");
export const inboxCase = <R extends { case_topic?: string | null }>(side: CaseSide, r: R) => ({
  ...r,
  case_title: r.case_topic ? topicTitle(side, r.case_topic) : null,
});
