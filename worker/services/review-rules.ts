/** กติการีวิวที่แอดมินเปิดปิดได้ (หน้า ร้านค้า › รีวิว) */
import type { Env } from "../types.ts";
import { notifyAdmins } from "./admin-alerts.ts";

export type ReviewRules = {
  /** มีคำหยาบ = ซ่อนไว้ก่อน แอดมินดูแล้วค่อยแสดง */
  auto_hide: boolean;
  /** 1 ถึง 2 ดาว = ส่งข้อความเข้าแชทแอดมินของร้าน */
  low_alert: boolean;
  /** ร้านตอบรีวิวเองได้ */
  shop_reply: boolean;
  /** มีคนแจ้งรีวิว = แจ้งเตือนแอดมิน */
  report_alert: boolean;
};
export const REVIEW_RULES = ["auto_hide", "low_alert", "shop_reply", "report_alert"] as const;
export const AUTO_HIDDEN = "มีคำหยาบ รอทีมงานดู";

export async function reviewRules(env: Env): Promise<ReviewRules> {
  const { results } = await env.DB.prepare("SELECT key, value FROM platform_settings WHERE key LIKE 'review_%'").all<{ key: string; value: string }>();
  const on = (k: string) => results.find((r) => r.key === `review_${k}`)?.value !== "0";
  return Object.fromEntries(REVIEW_RULES.map((k) => [k, on(k)])) as ReviewRules;
}

export async function saveReviewRule(env: Env, key: (typeof REVIEW_RULES)[number], on: boolean) {
  await env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(`review_${key}`, on ? "1" : "0")
    .run();
}

/** ระบบซ่อนรีวิวไว้ = บอกแอดมินให้มาตัดสิน */
export const tellHeld = (env: Env, shopId: string, code: string) =>
  notifyAdmins(
    env,
    "dispute",
    (shop) => ({
      title: ["รีวิวมีคำหยาบ รอคุณตัดสิน", "A review with bad words needs your decision"],
      body: [`${shop} #${code}`, `${shop} #${code}`],
      url: "/admin",
    }),
    { shopId }
  );
