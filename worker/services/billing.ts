/**
 * ค่าบริการรายเดือน: บิลเงินบาท (ไม่หักจาก Token)
 * - วันที่ 1 ออกบิลของเดือนก่อน · อยู่ในช่วงฟรี = บันทึกเป็น 0 บาท ไม่ต้องจ่าย
 * - ร้านจ่ายผ่านลิงก์บิล (routes/bills.ts): พร้อมเพย์ของแพลตฟอร์ม + สลิป
 * - ไม่จ่ายภายใน fee_grace_days วัน → overdue และร้านปิดรับออเดอร์ชั่วคราวกับไม่แสดงในหน้าแรก จนกว่าจะจ่าย
 * - แอดมินเปิดปิดได้ (setBilling): ปิดอยู่ = ไม่ออกบิล ไม่ทวง ไม่ปิดร้าน · เดือนที่ปิดไม่ถูกคิดย้อนหลัง
 * ทุกฟังก์ชันเรียกซ้ำได้ปลอดภัย (idempotent) — cron รันทุกวัน
 */
import type { Env } from "../types.ts";
import { bkkDay, bkkMonth, monthStart, nextMonth, prevMonth, thaiMonthShort } from "../lib/bkk-time.ts";
import { addMonths, feeForMonth, isFreeMonth } from "../lib/platform-fee.ts";
import { SITE_ORIGINS } from "../../shared/sites.ts";
import { newId, now } from "./auth.ts";
import { billMail, emailConfigured, sendEmail } from "./email.ts";
import { notify } from "./notify.ts";
import { getSettings, saveSettings } from "./tokens.ts";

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
  created_at: number;
  free: number;
  pay_token: string | null;
  slip_status: "pending" | "approved" | "rejected" | null;
  slip_key: string | null;
  slip_at: number | null;
  check_result: string | null;
  admin_note: string | null;
  told: number;
  bill_no: string | null;
  receipt_no: string | null;
};

/** เตือนก่อนครบกำหนดกี่วัน */
export const BILL_REMIND_DAYS = 3;
/** สลิปบิลผ่านอัตโนมัติแล้วแอดมินย้อนได้ภายในกี่วัน */
export const BILL_REVERSE_DAYS = 7;

/** เลขที่เอกสาร: KTN-2570-01-0012 (บิลของเดือน ม.ค.) · RC-2570-02-0007 (ใบเสร็จที่รับเงินใน ก.พ.) */
const docPrefix = (kind: "KTN" | "RC", month: string) => `${kind}-${Number(month.slice(0, 4)) + 543}-${month.slice(5, 7)}-`;
/** วันสุดท้ายที่จ่ายได้ (due_at = เที่ยงคืนหลังวันนั้น) */
export const lastPayDay = (dueAt: number) => dueAt - 1;

const payToken = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
/** ลิงก์จ่ายบิล (เว็บร้านค้า) · ส่งทางอีเมล/แชทนอกแอปเท่านั้น */
export const billUrl = (token: string) => `${SITE_ORIGINS.shop}/shop/bill/${token}`;

/** เดือนนี้คิดค่าบริการไหม: ปิดอยู่ หรือก่อนเดือนที่เริ่มคิด = ไม่คิดทุกร้าน */
export const isChargedMonth = (month: string, billingFrom: string) => !!billingFrom && month >= billingFrom;

/**
 * เปิดปิดระบบคิดเงินค่าบริการทั้งระบบ
 * - เปิด: เริ่มคิดเดือนถัดไป (เดือนนี้ฟรี) บิลที่ค้างอยู่ก่อนปิดได้เวลาจ่ายใหม่เต็มวันผ่อนผัน
 * - ปิด: ร้านที่ถูกปิดเพราะค้างจ่ายกลับมาทันที บิลที่ออกแล้วยังจ่ายได้แต่ไม่ทวง
 * คืน false ถ้าอยู่ในสถานะนั้นแล้ว
 */
export async function setBilling(env: Env, on: boolean): Promise<boolean> {
  const { billing_from, fee_grace_days } = await getSettings(env);
  if (!!billing_from === on) return false;
  const t = now();
  // เดือนก่อนที่ยังไม่ได้ออกบิล (cron พลาด) ต้องปิดยอดตามกติกาเดิมก่อนเปลี่ยน
  await ensureFeesForMonth(env, prevMonth(bkkMonth(t)));
  if (on)
    await env.DB.prepare("UPDATE platform_fees SET status = 'unpaid', due_at = MAX(due_at, ?), told = MIN(told, 1) WHERE status IN ('unpaid', 'overdue')")
      .bind(t + fee_grace_days * 86400)
      .run();
  await saveSettings(env, { billing_from: on ? nextMonth(bkkMonth(t)) : "" });
  await refreshOverdue(env);
  return true;
}

/** เปิดระบบคิดเงินแล้ว: บอกเจ้าของร้านที่ไม่มีช่วงฟรีเหลือในเดือนที่เริ่มคิด (ร้านที่ยังฟรีได้แจ้งตอนใกล้หมด) */
export async function tellBillingStart(env: Env) {
  const { billing_from: from } = await getSettings(env);
  if (!from) return 0;
  const { results } = await env.DB.prepare(
    "SELECT DISTINCT owner_id FROM shops WHERE status = 'approved' AND demo_only = 0 AND closed_at IS NULL AND COALESCE(free_until, '') < ?"
  )
    .bind(from)
    .all<{ owner_id: string }>();
  for (const s of results)
    await notify(env, s.owner_id, {
      kind: "bill",
      title: [`เริ่มคิดค่าบริการเดือน ${thaiMonthShort(from)}`, `Service fee starts in ${monthEN(from)}`],
      body: [
        "คิดตามจำนวนออเดอร์ที่ขายสำเร็จ เริ่มที่ 100 บาทต่อเดือน เดือนนี้ยังไม่คิด",
        "It depends on completed orders, starting at 100 baht a month. This month is still free",
      ],
      url: "/shop/tokens",
    });
  return results.length;
}

/** สร้างบิลของเดือน (ถ้ายังไม่มี) ให้ทุกร้านที่อนุมัติก่อนสิ้นเดือนนั้น */
export async function ensureFeesForMonth(env: Env, month: string) {
  const start = monthStart(month);
  const end = monthStart(nextMonth(month));
  const { fee_grace_days, billing_from } = await getSettings(env);
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.approved_at, s.free_until,
       (SELECT COUNT(*) FROM orders o WHERE o.shop_id = s.id AND o.status = 'completed' AND o.created_at >= ? AND o.created_at < ?) AS completed
     FROM shops s
     WHERE s.status = 'approved' AND s.demo_only = 0 AND s.approved_at IS NOT NULL AND s.approved_at < ?
       AND NOT EXISTS (SELECT 1 FROM platform_fees f WHERE f.shop_id = s.id AND f.month = ?)`
  )
    .bind(start, end, end, month)
    .all<{ id: string; approved_at: number; free_until: string | null; completed: number }>();
  if (!results.length) return 0;
  const t = now();
  await env.DB.batch(
    results.map((s) => {
      const free = !isChargedMonth(month, billing_from) || isFreeMonth(month, s.free_until);
      const { tier, fee } = feeForMonth(s.completed, s.approved_at >= start);
      return env.DB.prepare(
        `INSERT OR IGNORE INTO platform_fees (id, shop_id, month, completed_orders, tier, fee, status, due_at, created_at, free, pay_token, bill_no)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = '' THEN NULL ELSE ? ||
           printf('%04d', COALESCE((SELECT MAX(CAST(substr(bill_no, 13) AS INTEGER)) FROM platform_fees WHERE month = ? AND bill_no IS NOT NULL), 0) + 1) END`
        // ออกบิลช้า (แอดมินกดเอง) ร้านยังมีเวลาจ่ายครบตามวันผ่อนผัน
      ).bind(
        newId(),
        s.id,
        month,
        s.completed,
        tier,
        free ? 0 : fee,
        free ? "waived" : "unpaid",
        Math.max(end, t) + fee_grace_days * 86400,
        t,
        free ? 1 : 0,
        free ? null : payToken(),
        free ? "" : docPrefix("KTN", month),
        docPrefix("KTN", month),
        month
      );
    })
  );
  return results.length;
}

/** อัปเดตบิลที่เลยกำหนด และธงซ่อนร้าน (ทุกร้าน หรือร้านเดียว) · แนบสลิปรอตรวจอยู่ = ยังไม่ถือว่าเลยกำหนด */
export async function refreshOverdue(env: Env, shopId?: string) {
  // แอดมินยังไม่ตั้งบัญชีรับเงิน = ร้านจ่ายไม่ได้ จึงไม่นับว่าเลยกำหนด
  const { topup_promptpay_id, billing_from } = await getSettings(env);
  const payable = topup_promptpay_id && billing_from ? 1 : 0;
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE platform_fees SET status = 'overdue' WHERE status = 'unpaid' AND due_at < ? AND COALESCE(slip_status, '') != 'pending' AND ? = 1"
    ).bind(now(), payable),
    env.DB.prepare(
      `UPDATE shops SET fee_overdue = (? = 1 AND EXISTS (SELECT 1 FROM platform_fees f WHERE f.shop_id = shops.id AND f.status = 'overdue'))
       ${shopId ? "WHERE id = ?" : ""}`
    ).bind(billing_from ? 1 : 0, ...(shopId ? [shopId] : [])),
  ]);
}

/** บิลจ่ายแล้ว (สลิปผ่านอัตโนมัติ หรือแอดมินกด) · คืน shop_id เมื่อเปลี่ยนสำเร็จ */
export async function payBill(env: Env, id: string): Promise<string | null> {
  const t = now();
  const prefix = docPrefix("RC", bkkMonth(t));
  // ย้อนแล้วจ่ายใหม่ได้เลขใบเสร็จเดิม
  const r = await env.DB.prepare(
    `UPDATE platform_fees SET status = 'paid', paid_at = ?, receipt_no = COALESCE(receipt_no, ? ||
       printf('%04d', COALESCE((SELECT MAX(CAST(substr(x.receipt_no, 12) AS INTEGER)) FROM platform_fees x WHERE x.receipt_no LIKE ? || '%'), 0) + 1)), slip_status = CASE WHEN slip_key IS NULL THEN slip_status ELSE 'approved' END, admin_note = NULL
     WHERE id = ? AND status IN ('unpaid', 'overdue') RETURNING shop_id`
  )
    .bind(t, prefix, prefix, id)
    .first<{ shop_id: string }>();
  if (!r) return null;
  await refreshOverdue(env, r.shop_id);
  return r.shop_id;
}

/**
 * สลิปไม่ผ่าน: ที่รอตรวจ หรือที่ผ่านอัตโนมัติแล้วเงินไม่เข้า (ภายใน 7 วัน) → กลับไปรอจ่าย
 * ให้เวลาจ่ายใหม่อย่างน้อย 2 วัน ร้านไม่ถูกซ่อนทันที
 */
export async function rejectBillSlip(env: Env, id: string, note: string): Promise<string | null> {
  const t = now();
  const r = await env.DB.prepare(
    `UPDATE platform_fees SET status = 'unpaid', paid_at = NULL, slip_status = 'rejected', admin_note = ?, due_at = MAX(due_at, ?)
     WHERE id = ? AND ((status IN ('unpaid', 'overdue') AND slip_status = 'pending')
       OR (status = 'paid' AND slip_status = 'approved' AND paid_at > ? AND check_result LIKE '%"auto_passed":true%')) RETURNING shop_id`
  )
    .bind(note, t + 2 * 86400, id, t - BILL_REVERSE_DAYS * 86400)
    .first<{ shop_id: string }>();
  if (!r) return null;
  await refreshOverdue(env, r.shop_id);
  return r.shop_id;
}

const dayTH = (unix: number) => {
  const d = bkkDay(unix);
  return `${Number(d.slice(8))} ${thaiMonthShort(d.slice(0, 7))}`;
};
const dayEN = (unix: number) => new Date((unix + 7 * 3600) * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthEN = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });

/**
 * แจ้งเจ้าของร้านเรื่องบิล ครั้งละขั้น: ออกบิล → ใกล้ครบกำหนด → เลยกำหนด
 * ในแอปบอกแค่สถานะ ไม่มีลิงก์จ่าย · ลิงก์อยู่ในอีเมลเท่านั้น
 */
export async function tellBills(env: Env) {
  const t = now();
  const { topup_promptpay_id, billing_from } = await getSettings(env);
  if (!topup_promptpay_id || !billing_from) return 0;
  const { results } = await env.DB.prepare(
    `SELECT f.*, s.name AS shop_name, s.owner_id, u.email FROM platform_fees f JOIN shops s ON s.id = f.shop_id JOIN users u ON u.id = s.owner_id
     WHERE f.status IN ('unpaid', 'overdue') AND f.fee > 0 AND COALESCE(f.slip_status, '') != 'pending' AND s.closed_at IS NULL AND f.told < 3 LIMIT 200`
  ).all<PlatformFee & { shop_name: string; owner_id: string; email: string | null }>();
  let told = 0;
  for (const f of results) {
    const step = f.status === "overdue" ? 3 : f.due_at - t <= BILL_REMIND_DAYS * 86400 ? 2 : 1;
    if (f.told >= step) continue;
    // จองขั้นก่อนส่ง (รันซ้อนกันไม่ส่งซ้ำ)
    const claim = await env.DB.prepare("UPDATE platform_fees SET told = ? WHERE id = ? AND told < ?").bind(step, f.id, step).run();
    if (!claim.meta.changes) continue;
    const m = thaiMonthShort(f.month);
    const due = dayTH(lastPayDay(f.due_at));
    await notify(env, f.owner_id, {
      kind: "bill",
      title:
        step === 3
          ? [`ค่าบริการ ${m} เลยกำหนด`, `${monthEN(f.month)} service fee is overdue`]
          : step === 2
            ? [`ค่าบริการ ${m} ใกล้ครบกำหนด`, `${monthEN(f.month)} service fee is due soon`]
            : [`ค่าบริการ ${m} ${f.fee} บาท`, `${monthEN(f.month)} service fee: ${f.fee} baht`],
      body:
        step === 3
          ? ["ร้านปิดรับออเดอร์ชั่วคราว ออเดอร์ที่รับไว้แล้วทำต่อได้", "Your shop is temporarily closed to new orders. Orders you've accepted continue as normal"]
          : [`ขายสำเร็จ ${f.completed_orders} ออเดอร์ · จ่ายภายใน ${due}`, `${f.completed_orders} completed orders · pay by ${dayEN(lastPayDay(f.due_at))}`],
      url: "/shop/tokens",
    });
    if (f.email && f.pay_token && emailConfigured(env))
      await sendEmail(env, billMail(f.email, { shop: f.shop_name, month: m, orders: f.completed_orders, fee: f.fee, due, url: billUrl(f.pay_token), step }));
    told++;
  }
  return told;
}

/** สัปดาห์สุดท้ายของช่วงฟรี: บอกเจ้าของร้านหนึ่งครั้ง */
export async function tellFreeEnding(env: Env) {
  const t = now();
  const month = bkkMonth(t);
  if (monthStart(nextMonth(month)) - t > 7 * 86400) return 0;
  if (!isChargedMonth(nextMonth(month), (await getSettings(env)).billing_from)) return 0;
  const { results } = await env.DB.prepare(
    "SELECT id, owner_id FROM shops WHERE status = 'approved' AND demo_only = 0 AND free_until = ? AND COALESCE(free_notice, '') != ? LIMIT 200"
  )
    .bind(month, month)
    .all<{ id: string; owner_id: string }>();
  for (const s of results) {
    await env.DB.prepare("UPDATE shops SET free_notice = ? WHERE id = ?").bind(month, s.id).run();
    const next = nextMonth(month);
    await notify(env, s.owner_id, {
      kind: "bill",
      title: ["ช่วงใช้ฟรีหมดสิ้นเดือนนี้", "Your free period ends this month"],
      body: [
        `ตั้งแต่ ${thaiMonthShort(next)} คิดค่าบริการตามจำนวนออเดอร์ที่ขายสำเร็จ เริ่มที่ 100 บาทต่อเดือน`,
        `From ${monthEN(next)} the fee depends on completed orders, starting at 100 baht a month`,
      ],
      url: "/shop/tokens",
    });
  }
  return results.length;
}

/** ให้ร้านใช้ฟรีเพิ่ม n เดือน: ต่อจากช่วงเดิม หรือเริ่มเดือนนี้ถ้าหมดไปแล้ว · บิลที่ออกไปแล้วไม่เปลี่ยน */
export async function addFreeMonths(env: Env, shopId: string, n: number): Promise<string | null> {
  const s = await env.DB.prepare("SELECT free_until FROM shops WHERE id = ? AND status = 'approved'").bind(shopId).first<{ free_until: string | null }>();
  if (!s) return null;
  const month = bkkMonth(now());
  const from = s.free_until && s.free_until >= month ? s.free_until : prevMonth(month);
  const until = addMonths(from, n);
  await env.DB.prepare("UPDATE shops SET free_until = ? WHERE id = ?").bind(until, shopId).run();
  return until;
}

/** งานประจำวัน: ออกบิลเดือนก่อน (ถ้ายังไม่ออก) ดูบิลเลยกำหนด แล้วแจ้งร้าน */
export async function runDailyBilling(env: Env) {
  const lastMonth = prevMonth(bkkMonth(now()));
  const created = await ensureFeesForMonth(env, lastMonth);
  await refreshOverdue(env);
  const told = await tellBills(env);
  const ending = await tellFreeEnding(env);
  return { month: lastMonth, created, told, ending };
}

// ---------- อนุมัติ / ย้อนรายการเติม Token ----------
/** ย้อนรายการเติมที่ผ่านอัตโนมัติได้ภายในกี่วัน */
export const TOPUP_REVERSE_DAYS = 7;

/**
 * อนุมัติรายการเติมที่รอตรวจ (แอดมินกด หรือสลิปผ่านอัตโนมัติ)
 * เปลี่ยนสถานะก่อน แล้วเติม token เฉพาะเมื่อเปลี่ยนสำเร็จ (กันเติมซ้ำ)
 */
export async function approveTopup(env: Env, id: string, note: string) {
  const t = await env.DB.prepare(
    "SELECT t.id, t.shop_id, t.amount + t.bonus AS amount, p.name AS promo FROM token_topups t LEFT JOIN token_promos p ON p.id = t.promo_id WHERE t.id = ? AND t.status = 'pending'"
  )
    .bind(id)
    .first<{
      id: string;
      shop_id: string;
      amount: number;
      promo: string | null;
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
      t.promo ? `${note} · ${t.promo}` : note,
      id,
      at
    ),
  ]);
  if (!r[0].meta.changes) return null;
  return { amount: t.amount, shop_id: t.shop_id };
}

/**
 * ย้อนรายการเติมที่ผ่านอัตโนมัติ (แอดมินตรวจแล้วเงินไม่เข้า): ไม่ผ่าน + หัก token คืน
 * ยอดอาจติดลบได้ถ้าร้านใช้ไปแล้ว — ติดลบ = ร้านค้างแพลตฟอร์ม เติมครั้งต่อไปจะหักคืน
 */
export async function reverseAutoTopup(env: Env, id: string, note: string) {
  const t = await env.DB.prepare(
    "SELECT id, shop_id, amount + bonus AS amount, check_result, decided_at FROM token_topups WHERE id = ? AND status = 'approved'"
  )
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
