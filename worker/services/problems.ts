/**
 * แจ้งปัญหาออเดอร์ (ผู้ใช้ตัดสินใจ 15 ธ.ค. 2026): ลูกค้าส่งเรื่องถึงร้านในแชทออเดอร์ก่อน
 * ร้านไม่ตอบ → เตือนร้านที่ 1 ชม. และ 12 ชม. → ครบ 24 ชม. ส่งถึงทีมงาน (แอดมิน) · เงินไม่ผ่านแอป ทีมงานช่วยตามร้านเท่านั้น
 */
import type { Env } from "../types.ts";
import { now } from "./auth.ts";
import { notify } from "./notify.ts";
import { notifyAdmins } from "./admin-alerts.ts";
import { PROBLEM_CATEGORIES, PROBLEM_ESCALATE, PROBLEM_REMIND_1, PROBLEM_REMIND_2, type ProblemCategory } from "../../shared/problems.ts";

type Row = {
  id: string;
  order_id: string;
  code: string;
  shop_id: string;
  customer_id: string;
  owner_id: string;
  category: ProblemCategory;
  created_at: number;
  reminded: number;
};

/**
 * แชทของออเดอร์ที่ปิดแล้วยังเปิดอยู่ระหว่างมีเรื่องแจ้งปัญหา (ยังไม่ปิดเรื่อง หรือปิดไม่เกิน 24 ชม.)
 * ใช้ใน SQL ของ cleanup ว่า "ยังห้ามลบแชท" · ใส่ชื่อคอลัมน์ id ของออเดอร์ และเวลาตัด (t − 24 ชม.)
 */
export function problemKeepsChatSql(orderIdCol: string) {
  return `EXISTS (SELECT 1 FROM order_problems pk WHERE pk.order_id = ${orderIdCol} AND (pk.status <> 'closed' OR pk.closed_at >= ?))`;
}

/** มีเรื่องแจ้งปัญหาที่ยังไม่ปิดของออเดอร์นี้ไหม · ปิดเรื่องแล้วคืนเวลาปิดล่าสุด (แชทนับ 24 ชม. จากเวลานั้น) */
export async function problemChatState(env: Env, orderId: string): Promise<{ open: boolean; closed_at: number | null }> {
  const r = await env.DB.prepare(
    "SELECT SUM(CASE WHEN status <> 'closed' THEN 1 ELSE 0 END) AS open_n, MAX(closed_at) AS closed_at FROM order_problems WHERE order_id = ?"
  )
    .bind(orderId)
    .first<{ open_n: number | null; closed_at: number | null }>();
  return { open: (r?.open_n ?? 0) > 0, closed_at: r?.closed_at ?? null };
}

/** ร้านตอบในแชทออเดอร์ → นับว่าร้านตอบเรื่องที่ยังเปิดอยู่แล้ว (ไม่ส่งต่อทีมงาน) */
export function markShopReplied(env: Env, orderId: string, t = now()) {
  return env.DB.prepare("UPDATE order_problems SET shop_replied_at = ? WHERE order_id = ? AND status = 'open' AND shop_replied_at IS NULL").bind(t, orderId);
}

/** cron ทุก 5 นาที: เตือนร้าน/ส่งต่อทีมงาน */
export async function runProblemEscalation(env: Env, t = now()) {
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.order_id, o.code, p.shop_id, p.customer_id, s.owner_id, p.category, p.created_at, p.reminded
     FROM order_problems p JOIN orders o ON o.id = p.order_id JOIN shops s ON s.id = p.shop_id
     WHERE p.status = 'open' AND p.shop_replied_at IS NULL AND p.created_at <= ? ORDER BY p.created_at LIMIT 50`
  )
    .bind(t - PROBLEM_REMIND_1)
    .all<Row>();
  let reminded = 0;
  let escalated = 0;
  for (const p of results) {
    const age = t - p.created_at;
    const what = PROBLEM_CATEGORIES[p.category] ?? "ปัญหาออเดอร์";
    if (age >= PROBLEM_ESCALATE) {
      const r = await env.DB.prepare(
        "UPDATE order_problems SET status = 'escalated', escalated_at = ? WHERE id = ? AND status = 'open' AND shop_replied_at IS NULL"
      )
        .bind(t, p.id)
        .run();
      if (!r.meta.changes) continue;
      escalated++;
      await notify(env, p.customer_id, {
        kind: "problem_team",
        title: ["ทีมงานกำลังช่วยดูเรื่องของคุณ", "Our team is looking into it"],
        body: [`ร้านยังไม่ตอบเรื่อง #${p.code} เกิน 24 ชม. ทีมงานจะช่วยตามร้านให้`, `The shop hasn't replied about #${p.code} for 24h. We'll follow up`],
        url: `/o/${p.order_id}`,
      });
      await notifyAdmins(
        env,
        "problem",
        (shopName) => ({
          title: ["ร้านไม่ตอบเกิน 24 ชม.", "Shop silent over 24h"],
          body: [`${shopName} · #${p.code} · ${what}`, `${shopName} · #${p.code}`],
          url: "/admin/problems",
        }),
        { shopId: p.shop_id }
      );
      continue;
    }
    const step = age >= PROBLEM_REMIND_2 ? 2 : 1;
    if (p.reminded >= step) continue;
    const r = await env.DB.prepare("UPDATE order_problems SET reminded = ? WHERE id = ? AND reminded < ?").bind(step, p.id, step).run();
    if (!r.meta.changes) continue;
    reminded++;
    await notify(env, p.owner_id, {
      kind: "problem_remind",
      title: ["ลูกค้ารอคำตอบเรื่องออเดอร์", "A customer is waiting for your reply"],
      body: [`#${p.code} · ${what} · ตอบในแชทก่อนครบ 24 ชม. ไม่อย่างนั้นทีมงานจะเข้ามาช่วย`, `#${p.code} · reply in chat within 24h or our team will step in`],
      url: `/shop?chat=${p.order_id}`,
    });
  }
  return { reminded, escalated };
}
