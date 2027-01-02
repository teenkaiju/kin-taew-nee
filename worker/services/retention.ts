import type { Env } from "../types.ts";
import { HOME_SEEN_KEEP_DAYS } from "./home-extras.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { openMeta } from "../lib/chat-crypt.ts";
import { deleteImage } from "./storage.ts";

/** ระยะเวลาเก็บข้อมูลที่เจ้าของตัดสิน 28 ธ.ค. 2569 (ตารางเต็มใน docs/PRODUCT-RULES.md) · บิล Token และการโอนคืนไม่ลบอัตโนมัติ */
const DAY = 86400;
/** แชททีมงานลบเองหลังปิดเคส */
export const CASE_CHAT_KEEP_SEC = 48 * 3600;
/** รายละเอียดของเรื่องแจ้งปัญหา ร้องเรียน และรายงาน: ลบหลังปิดเรื่อง เหลือประเภท วันที่ ผล และวิธีแก้ */
export const CASE_TEXT_KEEP_DAYS = 30;
/** เลขอ้างอิงสลิปของออเดอร์อาหาร · ของ Token และค่าบริการเก็บตลอด กันใช้สลิปเก่าซ้ำ */
export const SLIP_REF_KEEP_DAYS = 180;
export const USAGE_KEEP_DAYS = 730;
export const AUDIT_KEEP_DAYS = 730;
export const WALKIN_KEEP_DAYS = 365;
/** ประวัติเปลี่ยนพร้อมเพย์ นับจากวันที่ร้านปิดถาวร (ร้านที่ยังเปิดเก็บตลอด) */
export const PAYOUT_KEEP_DAYS = 365;

/** ข้อความของเคสที่ปิดเกินเวลาตัดแล้ว และข้อความระบบ "ปิดเคสแล้ว" ที่ตามมาทันที · เคสใหม่ที่เปิดทีหลังไม่โดน */
const doneChat = (table: "support_messages" | "team_messages", side: "shop" | "customer", ref: string, isSystem: string) =>
  `FROM ${table} WHERE EXISTS (SELECT 1 FROM support_cases k WHERE k.side = '${side}' AND k.ref_id = ${table}.${ref} AND k.closed_at < ?1
     AND ${table}.created_at <= k.closed_at + CASE WHEN ${isSystem} THEN 60 ELSE 0 END)`;
const SHOP_DONE = doneChat("support_messages", "shop", "shop_id", "support_messages.sender = 'system'");
const TEAM_DONE = doneChat("team_messages", "customer", "user_id", "team_messages.kind = 'system'");

/** cron ชั่วโมงละครั้ง: แชททีมงานที่ปิดเคสครบ 48 ชม. · ลบรูปก่อนลบแถว · ห้องที่ไม่เหลือข้อความหายจากรายการ */
export async function purgeClosedChats(env: Env, t: number) {
  const cut = t - CASE_CHAT_KEEP_SEC;
  const [shopPhotos, teamPhotos] = await Promise.all([
    env.DB.prepare(`SELECT shop_id, meta ${SHOP_DONE} AND kind = 'image'`).bind(cut).all<{ shop_id: string; meta: string | null }>(),
    env.DB.prepare(`SELECT id, user_id ${TEAM_DONE} AND kind = 'image'`).bind(cut).all<{ id: string; user_id: string }>(),
  ]);
  for (const m of shopPhotos.results) {
    const file = ((await openMeta(env, m.meta)) as { photo?: string } | null)?.photo;
    if (file) await deleteImage(env, `support/${m.shop_id}/${file}`);
  }
  for (const m of teamPhotos.results) await deleteImage(env, `team/${m.user_id}/${m.id}`);
  const [shop, team] = await env.DB.batch([
    env.DB.prepare(`DELETE ${SHOP_DONE}`).bind(cut),
    env.DB.prepare(`DELETE ${TEAM_DONE}`).bind(cut),
    env.DB.prepare(
      "DELETE FROM support_threads WHERE last_at < ? AND NOT EXISTS (SELECT 1 FROM support_messages m WHERE m.shop_id = support_threads.shop_id)"
    ).bind(cut),
    env.DB.prepare("DELETE FROM team_threads WHERE last_at < ? AND NOT EXISTS (SELECT 1 FROM team_messages m WHERE m.user_id = team_threads.user_id)").bind(
      cut
    ),
  ]);
  return (shop.meta.changes ?? 0) + (team.meta.changes ?? 0);
}

/** สรุปตัวเลขของวันที่จบแล้ว ก่อนข้อมูลรายคนถูกลบ (เก็บย้อน 7 วันเผื่อ cron ข้ามวัน · เขียนซ้ำได้) */
export const dailyStatStatements = (env: Pick<Env, "DB">, t: number) => {
  const from = bkkDay(t - 7 * DAY);
  const today = bkkDay(t);
  const put = (sql: string) => env.DB.prepare(`INSERT OR REPLACE INTO stats_daily (day, key, n) ${sql}`).bind(from, today);
  const ads = (name: string, where: string) =>
    put(`SELECT day, 'ad:' || ad || ':${name}', COUNT(*) FROM ad_people WHERE day >= ?1 AND day < ?2 ${where} GROUP BY day, ad`);
  return [
    put("SELECT day, 'online', COUNT(DISTINCT user_id) FROM presence_hours WHERE day >= ?1 AND day < ?2 GROUP BY day"),
    put("SELECT day, 'online:' || via, COUNT(DISTINCT user_id) FROM presence_hours WHERE day >= ?1 AND day < ?2 GROUP BY day, via"),
    put("SELECT day, 'online_hour:' || hour, COUNT(*) FROM presence_hours WHERE day >= ?1 AND day < ?2 GROUP BY day, hour"),
    ads("seen", ""),
    ads("tapped", "AND tapped = 1"),
    ads("ordered", "AND ordered = 1"),
  ];
};

/** งานล้างประจำวันส่วนที่เจ้าของตัดสิน 28 ธ.ค. 2569 */
export const retentionStatements = (env: Pick<Env, "DB">, t: number) => {
  const text = t - CASE_TEXT_KEEP_DAYS * DAY;
  const refs = t - SLIP_REF_KEEP_DAYS * DAY;
  return [
    ...dailyStatStatements(env, t),
    // admin_note = วิธีแก้ เก็บไว้เป็นสถิติ
    env.DB.prepare("UPDATE order_problems SET body = '' WHERE status = 'closed' AND closed_at < ? AND body != ''").bind(text),
    env.DB.prepare("UPDATE disputes SET note = NULL WHERE status != 'open' AND resolved_at < ? AND note IS NOT NULL").bind(text),
    env.DB.prepare("UPDATE chat_reports SET excerpt = '[]' WHERE status = 'closed' AND resolved_at < ? AND excerpt != '[]'").bind(text),
    env.DB.prepare("DELETE FROM slip_refs WHERE created_at < ? AND order_id NOT LIKE 'topup:%' AND order_id NOT LIKE 'bill:%'").bind(refs),
    env.DB.prepare(
      "UPDATE orders SET slip_trans_ref = NULL, rest_trans_ref = NULL WHERE slip_trans_ref IS NOT NULL AND created_at < ? AND status IN ('completed', 'cancelled', 'rejected')"
    ).bind(refs),
    env.DB.prepare("DELETE FROM slip_strikes WHERE created_at < ?").bind(refs),
    env.DB.prepare("DELETE FROM usage_days WHERE day < ?").bind(bkkDay(t - USAGE_KEEP_DAYS * DAY)),
    env.DB.prepare("DELETE FROM admin_audit WHERE created_at < ?").bind(t - AUDIT_KEEP_DAYS * DAY),
    env.DB.prepare("DELETE FROM walkin_tickets WHERE created_at < ?").bind(t - WALKIN_KEEP_DAYS * DAY),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(t),
    env.DB.prepare("DELETE FROM home_seen WHERE seen_at < ?").bind(t - HOME_SEEN_KEEP_DAYS * DAY),
    // ร้านปิดถาวร: รายชื่อพนักงานและคำเชิญ (รอ 30 วัน ให้พนักงานเห็นว่าออกจากร้านเพราะอะไร)
    env.DB.prepare("DELETE FROM shop_staff WHERE shop_id IN (SELECT id FROM shops WHERE closed_at < ?)").bind(text),
    env.DB.prepare("DELETE FROM staff_invites WHERE shop_id IN (SELECT id FROM shops WHERE closed_at < ?)").bind(text),
  ];
};
