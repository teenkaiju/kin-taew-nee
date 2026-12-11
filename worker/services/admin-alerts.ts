import type { Env } from "../types.ts";
import { now } from "./auth.ts";
import { notify, type Note } from "./notify.ts";
import { alertDelivery, parsePrefs, type AdminAlertKind } from "../../shared/admin-alerts.ts";

/**
 * แจ้งแอดมินทุกคนตามที่แต่ละคนตั้งไว้ (หน้า /admin/alerts)
 * ไม่แจ้งเรื่องของร้านทดลอง · ไม่ throw (แจ้งเตือนพลาดต้องไม่ทำให้งานหลักพัง)
 */
type AdminNote = Omit<Note, "kind">;
export async function notifyAdmins(
  env: Env,
  kind: AdminAlertKind,
  make: AdminNote | ((shopName: string) => AdminNote),
  opts: { shopId?: string } = {}
): Promise<void> {
  try {
    let shopName = "";
    if (opts.shopId) {
      const s = await env.DB.prepare("SELECT name, demo_only FROM shops WHERE id = ?").bind(opts.shopId).first<{ name: string; demo_only: number }>();
      if (!s || s.demo_only) return;
      shopName = s.name;
    }
    const note = typeof make === "function" ? make(shopName) : make;
    const { results } = await env.DB.prepare(
      `SELECT u.id, p.kinds, p.quiet FROM users u LEFT JOIN admin_alert_prefs p ON p.user_id = u.id
       WHERE u.role = 'admin' AND u.suspended_at IS NULL AND u.is_demo = 0`
    ).all<{ id: string; kinds: string | null; quiet: number | null }>();
    const t = now();
    await Promise.all(
      results.map((a) => {
        const prefs = parsePrefs(a.kinds == null ? null : { kinds: a.kinds, quiet: a.quiet ?? 1 });
        const how = alertDelivery(prefs, kind, t);
        if (how === "none") return;
        return notify(env, a.id, { ...note, kind: `admin_${kind}` }, { push: how === "push" });
      })
    );
  } catch (e) {
    console.error("notifyAdmins failed", e);
  }
}

/** ข้อความแจ้งเรื่องร้องเรียนใหม่ */
export const disputeNote = (kind: "payment_not_received" | "refund_not_received", code: string) => (shopName: string) => ({
  title: ["เรื่องร้องเรียนใหม่", "New dispute"] as [string, string],
  body: (kind === "payment_not_received"
    ? [`${shopName} แจ้งไม่ได้รับเงิน #${code}`, `${shopName} reports payment not received #${code}`]
    : [`ลูกค้าแจ้งยังไม่ได้เงินคืนจาก ${shopName} #${code}`, `Customer reports refund not received from ${shopName} #${code}`]) as [string, string],
  url: "/admin/disputes",
});
