import type { Env, Order } from "../types.ts";
import type { ExtraRow } from "../routes/chat-cards.ts";
import { PROBLEM_CATEGORIES, type ProblemCategory } from "../../shared/problems.ts";
import { pick } from "./pick.ts";

/**
 * การ์ดในแชทบอกสถานะ "ตอนนี้" ไม่ใช่ตอนที่ส่ง (เจ้าของสั่ง 28 ธ.ค. 2569)
 * ข้อความเก็บค่าตอนส่งไว้เหมือนเดิม ตรงนี้เติมสถานะล่าสุดตอนอ่าน ทุกฝั่งและแอปทุกรุ่นจึงเห็นตรงกัน
 */
type Card = { kind: string; meta?: unknown };
const metaOf = (m: Card) => (m.meta ?? {}) as Record<string, unknown>;
const idsOf = (list: Card[], kind: string, key: string) =>
  list.flatMap((m) => (m.kind === kind && typeof metaOf(m)[key] === "string" ? [metaOf(m)[key] as string] : []));

/** สถานะล่าสุดของออเดอร์ในการ์ด · key = ช่องที่เก็บรหัสออเดอร์ (แชทออเดอร์ order_id · ห้องแอดมิน order) */
export async function liveOrderCards<T extends Card>(env: Env, list: T[], key: "order_id" | "order"): Promise<T[]> {
  const now = await pick<{ status: string }>(env, "SELECT id, status FROM orders WHERE id IN (SELECT value FROM json_each(?))", idsOf(list, "order", key));
  if (!now.size) return list;
  return list.map((m) => {
    const o = m.kind === "order" ? now.get(String(metaOf(m)[key])) : undefined;
    return o ? { ...m, meta: { ...metaOf(m), status: o.status } } : m;
  });
}

/** การ์ดแจ้งปัญหา: เรื่อง รายละเอียด และตอนนี้ถึงไหนแล้ว */
export async function liveProblemCards<T extends Card>(env: Env, list: T[]): Promise<T[]> {
  const rows = await pick<{ category: ProblemCategory; body: string; status: string; shop_replied_at: number | null }>(
    env,
    "SELECT id, category, body, status, shop_replied_at FROM order_problems WHERE id IN (SELECT value FROM json_each(?))",
    idsOf(list, "problem", "problem_id")
  );
  if (!rows.size) return list;
  return list.map((m) => {
    const p = m.kind === "problem" ? rows.get(String(metaOf(m).problem_id)) : undefined;
    return p
      ? { ...m, meta: { ...metaOf(m), title: PROBLEM_CATEGORIES[p.category] ?? "แจ้งปัญหา", note: p.body, status: p.status, replied: p.shop_replied_at != null } }
      : m;
  });
}

/** นับเป็นยอดรวมใหม่ของออเดอร์: จ่ายแล้ว หรือร้านรับคำขอของลูกค้าแล้ว · ที่ร้านขอเก็บเพิ่มนับเมื่อลูกค้าจ่ายแล้วเท่านั้น */
export const inTotal = (e: { status: string; asked_by?: string }) =>
  e.status === "paid_review" || e.status === "paid" || (e.status === "accepted" && e.asked_by !== "shop");
export const IN_TOTAL = "(status IN ('paid_review','paid') OR (status = 'accepted' AND asked_by = 'customer'))";

const ENDED = ["completed", "cancelled", "rejected"];
/** คำขอเพิ่มเมนูที่ยังไม่จ่ายตอนออเดอร์จบ: ปิดไปพร้อมออเดอร์ ไม่เหลือปุ่มที่กดแล้วใช้ไม่ได้
 * can_slip = ร้านรับคำขอไปแล้ว ลูกค้าอาจโอนไปก่อนออเดอร์จบ จึงยังแนบสลิปได้ (30 ธ.ค. 2569) */
export const endedExtra = <T extends { status: ExtraRow["status"] }>(e: T, orderStatus: string): T & { ended?: true; can_slip?: true } =>
  ENDED.includes(orderStatus) && (e.status === "pending" || e.status === "accepted")
    ? { ...e, status: "cancelled", ended: true, ...(e.status === "accepted" ? { can_slip: true as const } : {}) }
    : e;

export type AuthorView = { role: "owner" | "front" | "courier"; name: string | null; me: boolean };
/** ใครในร้านเป็นคนพิมพ์ · ทีมร้านเห็นชื่อกัน ลูกค้าเห็นแค่ว่าเป็นร้านหรือคนส่ง */
export async function authorViews(
  env: Env,
  order: Order,
  owner: string,
  list: { author_id: string | null }[],
  view: { shopSide: boolean; me: string }
): Promise<Map<string, AuthorView>> {
  const who = [...new Set(list.flatMap((m) => (m.author_id ? [m.author_id] : [])))];
  if (!who.length) return new Map();
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.name, u.nickname, (SELECT role FROM shop_staff st WHERE st.user_id = u.id AND st.shop_id = ?2) AS role
     FROM users u WHERE u.id IN (SELECT value FROM json_each(?1))`
  )
    .bind(JSON.stringify(who), order.shop_id)
    .all<{ id: string; name: string; nickname: string | null; role: string | null }>();
  return new Map(
    results.map((u) => {
      const role = u.id === owner ? "owner" : u.role === "delivery" || u.id === order.courier_id ? "courier" : "front";
      const name = view.shopSide ? u.nickname?.trim() || u.name.trim().split(/\s+/)[0] || null : null;
      return [u.id, { role, name, me: u.id === view.me }] as const;
    })
  );
}
