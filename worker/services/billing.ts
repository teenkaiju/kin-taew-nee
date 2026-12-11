/**
 * ค่าแพลตฟอร์มรายเดือน: สร้างบิลของเดือนก่อน แล้วหักจาก token
 * - หักไม่ได้ (token ไม่พอ) → ค้างจ่าย มีเวลาผ่อนผัน fee_grace_days วัน
 * - เลยกำหนด → overdue และร้านถูกซ่อนจากหน้าแรก/ค้นหา จนกว่าจะจ่าย
 * ทุกฟังก์ชันเรียกซ้ำได้ปลอดภัย (idempotent) — cron รันทุกวัน
 */
import type { Env } from "../types.ts";
import { bkkMonth, monthStart, nextMonth, prevMonth, thaiMonthShort } from "../lib/bkk-time.ts";
import { feeForMonth } from "../lib/platform-fee.ts";
import { newId, now } from "./auth.ts";
import { getSettings } from "./tokens.ts";

export type PlatformFee = {
  id: string;
  shop_id: string;
  month: string;
  completed_orders: number;
  tier: number;
  fee: number;
  status: "unpaid" | "paid" | "overdue" | "waived";
  due_at: number;
  paid_at: number | null;
};

/** สร้างบิลของเดือน (ถ้ายังไม่มี) ให้ทุกร้านที่อนุมัติก่อนสิ้นเดือนนั้น */
export async function ensureFeesForMonth(env: Env, month: string) {
  const start = monthStart(month);
  const end = monthStart(nextMonth(month));
  const { fee_grace_days } = await getSettings(env);
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.approved_at,
       (SELECT COUNT(*) FROM orders o WHERE o.shop_id = s.id AND o.status = 'completed' AND o.created_at >= ? AND o.created_at < ?) AS completed
     FROM shops s
     WHERE s.status = 'approved' AND s.demo_only = 0 AND s.approved_at IS NOT NULL AND s.approved_at < ?
       AND NOT EXISTS (SELECT 1 FROM platform_fees f WHERE f.shop_id = s.id AND f.month = ?)`
  )
    .bind(start, end, end, month)
    .all<{ id: string; approved_at: number; completed: number }>();
  if (!results.length) return 0;
  const t = now();
  await env.DB.batch(
    results.map((s) => {
      const { tier, fee } = feeForMonth(s.completed, s.approved_at >= start);
      return env.DB.prepare(
        "INSERT OR IGNORE INTO platform_fees (id, shop_id, month, completed_orders, tier, fee, status, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?, 'unpaid', ?, ?)"
      ).bind(newId(), s.id, month, s.completed, tier, fee, end + fee_grace_days * 86400, t);
    })
  );
  return results.length;
}

/** หักค่าแพลตฟอร์ม 1 บิลแบบ atomic: หักได้ครั้งเดียวต่อบิล (กันซ้ำด้วย ref ในสมุดบัญชี) */
async function payFee(env: Env, f: PlatformFee) {
  const t = now();
  const note = `ค่าแพลตฟอร์ม ${thaiMonthShort(f.month)} (${f.tier === 0 ? "เดือนแรก" : `ขั้น ${f.tier}`})`;
  const r = await env.DB.batch([
    env.DB.prepare(
      `UPDATE shops SET token_balance = token_balance - ? WHERE id = ? AND token_balance >= ?
         AND NOT EXISTS (SELECT 1 FROM token_ledger WHERE kind = 'platform_fee' AND ref = ?)`
    ).bind(f.fee, f.shop_id, f.fee, f.id),
    env.DB.prepare(
      "INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) SELECT ?, ?, ?, 'platform_fee', ?, ?, ? WHERE changes() = 1"
    ).bind(newId(), f.shop_id, -f.fee, note, f.id, t),
    env.DB.prepare(
      `UPDATE platform_fees SET status = 'paid', paid_at = ?
       WHERE id = ? AND status IN ('unpaid', 'overdue') AND EXISTS (SELECT 1 FROM token_ledger WHERE kind = 'platform_fee' AND ref = ?)`
    ).bind(t, f.id, f.id),
  ]);
  return (r[2].meta.changes ?? 0) === 1;
}

/** พยายามเก็บบิลค้างทั้งหมด (หรือของร้านเดียว) แล้วอัปเดตสถานะเลยกำหนด */
export async function collectFees(env: Env, shopId?: string) {
  const q = shopId
    ? env.DB.prepare("SELECT * FROM platform_fees WHERE status IN ('unpaid','overdue') AND shop_id = ? ORDER BY month").bind(shopId)
    : env.DB.prepare("SELECT * FROM platform_fees WHERE status IN ('unpaid','overdue') ORDER BY shop_id, month");
  const { results } = await q.all<PlatformFee>();
  let paid = 0;
  for (const f of results) if (await payFee(env, f)) paid++;
  const t = now();
  await env.DB.batch([
    env.DB.prepare("UPDATE platform_fees SET status = 'overdue' WHERE status = 'unpaid' AND due_at < ?").bind(t),
    env.DB.prepare(
      `UPDATE shops SET fee_overdue = CASE WHEN EXISTS (SELECT 1 FROM platform_fees f WHERE f.shop_id = shops.id AND f.status = 'overdue') THEN 1 ELSE 0 END
       ${shopId ? "WHERE id = ?" : ""}`
    ).bind(...(shopId ? [shopId] : [])),
  ]);
  return { tried: results.length, paid };
}

/** งานประจำวัน: ออกบิลเดือนก่อน (ถ้ายังไม่ออก) แล้วเก็บเงิน */
export async function runDailyBilling(env: Env) {
  const lastMonth = prevMonth(bkkMonth(now()));
  const created = await ensureFeesForMonth(env, lastMonth);
  const collected = await collectFees(env);
  return { month: lastMonth, created, ...collected };
}

// ---------- อนุมัติ / ย้อนรายการเติม Token ----------
/** ย้อนรายการเติมที่ผ่านอัตโนมัติได้ภายในกี่วัน */
export const TOPUP_REVERSE_DAYS = 7;

/**
 * อนุมัติรายการเติมที่รอตรวจ (แอดมินกด หรือสลิปผ่านอัตโนมัติ)
 * เปลี่ยนสถานะก่อน แล้วเติม token เฉพาะเมื่อเปลี่ยนสำเร็จ (กันเติมซ้ำ) จากนั้นหักบิลค้างทันที
 */
export async function approveTopup(env: Env, id: string, note: string) {
  const t = await env.DB.prepare("SELECT id, shop_id, amount FROM token_topups WHERE id = ? AND status = 'pending'").bind(id).first<{
    id: string;
    shop_id: string;
    amount: number;
  }>();
  if (!t) return null;
  const at = now();
  const r = await env.DB.batch([
    env.DB.prepare("UPDATE token_topups SET status = 'approved', decided_at = ? WHERE id = ? AND status = 'pending'").bind(at, id),
    env.DB.prepare("UPDATE shops SET token_balance = token_balance + ? WHERE id = ? AND changes() = 1").bind(t.amount, t.shop_id),
    env.DB.prepare("INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) SELECT ?, ?, ?, 'topup', ?, ?, ? WHERE changes() = 1").bind(
      newId(),
      t.shop_id,
      t.amount,
      note,
      id,
      at
    ),
  ]);
  if (!r[0].meta.changes) return null;
  const fees = await collectFees(env, t.shop_id);
  return { amount: t.amount, shop_id: t.shop_id, fees_paid: fees.paid };
}

/**
 * ย้อนรายการเติมที่ผ่านอัตโนมัติ (แอดมินตรวจแล้วเงินไม่เข้า): ไม่ผ่าน + หัก token คืน
 * ยอดอาจติดลบได้ถ้าร้านใช้ไปแล้ว — ติดลบ = ร้านค้างแพลตฟอร์ม เติมครั้งต่อไปจะหักคืน
 */
export async function reverseAutoTopup(env: Env, id: string, note: string) {
  const t = await env.DB.prepare("SELECT id, shop_id, amount, check_result, decided_at FROM token_topups WHERE id = ? AND status = 'approved'")
    .bind(id)
    .first<{ id: string; shop_id: string; amount: number; check_result: string | null; decided_at: number | null }>();
  if (!t) return null;
  const auto = (() => {
    try {
      return JSON.parse(t.check_result ?? "{}").auto_passed === true;
    } catch {
      return false;
    }
  })();
  if (!auto || now() - (t.decided_at ?? 0) > TOPUP_REVERSE_DAYS * 86400) return null;
  const at = now();
  const r = await env.DB.batch([
    env.DB.prepare("UPDATE token_topups SET status = 'rejected', admin_note = ?, decided_at = ? WHERE id = ? AND status = 'approved'").bind(note, at, id),
    env.DB.prepare("UPDATE shops SET token_balance = token_balance - ? WHERE id = ? AND changes() = 1").bind(t.amount, t.shop_id),
    env.DB.prepare("INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) SELECT ?, ?, ?, 'topup', ?, ?, ? WHERE changes() = 1").bind(
      newId(),
      t.shop_id,
      -t.amount,
      `ยกเลิกเติม Token: ${note}`,
      id,
      at
    ),
  ]);
  if (!r[0].meta.changes) return null;
  return { amount: t.amount, shop_id: t.shop_id };
}
