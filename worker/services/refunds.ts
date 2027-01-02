import type { Env } from "../types.ts";
import { newId, now } from "./auth.ts";
import { seal, unseal } from "../lib/vault.ts";
import type { BankCheck } from "../../shared/slip-bank.ts";
import { maskAccountNo, type RefundAccount } from "../lib/refund-account.ts";

export type Refund = {
  id: string;
  order_id: string;
  amount: number;
  reason: string;
  status: "awaiting_info" | "awaiting_transfer" | "sent" | "done" | "disputed";
  channel: "promptpay" | "bank" | null;
  account_no: string | null;
  account_name: string | null;
  bank: string | null;
  slip_key: string | null;
  deadline_at: number | null;
  created_at: number;
  updated_at: number;
  /** ผลตรวจสลิปโอนคืนกับธนาคาร (JSON) */
  slip_check?: string | null;
};

/** ผลจากธนาคารแบบสั้นให้ลูกค้าและร้าน: ok = โอนเข้าบัญชีที่ให้ไว้จริง · account = ปลายทางไม่ตรง · null = ไม่ได้ตรวจหรือไม่แน่ใจ */
export function refundBank(r: Pick<Refund, "slip_check">): "ok" | "account" | null {
  const b = (JSON.parse(r.slip_check ?? "{}") as { bank?: BankCheck }).bank;
  return b?.state === "ok" ? "ok" : b?.payee === "mismatch" ? "account" : null;
}

/** เรื่องคืนเงินเปลี่ยนไปก่อนระหว่างที่กด (อีกฝั่งโอน ยืนยัน หรือกดซ้ำ): ตอบ 409 พร้อมข้อความนี้ */
export const REFUND_MOVED = "เรื่องคืนเงินเปลี่ยนไปแล้ว รีเฟรชดูอีกครั้ง";

const AUTO_CLOSE_SEC = 3 * 86400;
/** รอคืนเงินอยู่ แชทออเดอร์เปิดต่อได้ไม่เกินกี่วันหลังออเดอร์จบ (ลูกค้าไม่ส่งบัญชีเลย = แชทไม่ค้างตลอดไป) */
export const REFUND_CHAT_DAYS = 7;

/** แชทออเดอร์ที่ปิดแล้วยังห้ามลบ: คืนเงินยังไม่จบ (ไม่เกิน 7 วัน) หรือเพิ่งจบไม่เกิน 24 ชม. · t = ตัวแปรเวลาตอนนี้ใน SQL เช่น ?1 */
export const refundKeepsChatSql = (order: string, t: string) =>
  `EXISTS (SELECT 1 FROM refunds rk WHERE rk.order_id = ${order}.id AND ${order}.updated_at > ${t} - ${REFUND_CHAT_DAYS * 86400} AND (rk.status <> 'done' OR rk.updated_at > ${t} - 86400))`;

/** แชทอยู่ถึงเมื่อไรเพราะเรื่องคืนเงิน (null = ไม่มีเรื่อง) */
export async function refundChatUntil(env: Env, order: { id: string; updated_at: number }): Promise<number | null> {
  const r = await env.DB.prepare("SELECT status, updated_at FROM refunds WHERE order_id = ?").bind(order.id).first<{ status: string; updated_at: number }>();
  return r ? refundChatEnds(order.updated_at, r) : null;
}
export function refundChatEnds(orderEnded: number, r: { status: string; updated_at: number }) {
  const max = orderEnded + REFUND_CHAT_DAYS * 86400;
  return r.status === "done" ? Math.min(max, r.updated_at + 86400) : max;
}

/** ร้านโอนแล้วเกิน 3 วันลูกค้าไม่ตอบ → ปิดเรื่องเอง และลบข้อมูลบัญชีลูกค้า */
export async function refreshRefund(env: Env, r: Refund): Promise<Refund> {
  if (r.status === "sent" && r.updated_at + AUTO_CLOSE_SEC <= now()) {
    if (await closeRefund(env, r.id)) return { ...r, status: "done", account_no: null, account_name: null, bank: null };
    // มีคนเปลี่ยนไปก่อน (เช่น ลูกค้าเพิ่งแจ้งว่ายังไม่ได้เงิน): ใช้ของล่าสุด
    r = { ...r, ...(await env.DB.prepare("SELECT * FROM refunds WHERE id = ?").bind(r.id).first<Refund>()) };
  }
  // ข้อมูลบัญชีเก็บแบบเข้ารหัส ถอดเฉพาะตอนส่งให้ร้าน/ลูกค้าเจ้าของเรื่อง
  return { ...r, account_no: await unseal(env, r.account_no), account_name: await unseal(env, r.account_name), bank: await unseal(env, r.bank) };
}

/** ปิดเรื่องคืนเงินที่ร้านโอนแล้ว: ลบเลขบัญชีลูกค้าทิ้งตามที่ตกลงไว้ · false = เรื่องไม่ได้อยู่ขั้น "โอนแล้ว" แล้ว ไม่มีอะไรเปลี่ยน */
export async function closeRefund(env: Env, id: string): Promise<boolean> {
  const r = await env.DB.prepare(
    "UPDATE refunds SET status = 'done', account_no = NULL, account_name = NULL, bank = NULL, updated_at = ? WHERE id = ? AND status = 'sent'"
  )
    .bind(now(), id)
    .run();
  return r.meta.changes > 0;
}

/** ร้านต้องโอนคืนภายในเท่านี้หลังลูกค้าส่งบัญชี */
const TRANSFER_SEC = 24 * 3600;

/** ลูกค้าส่งหรือแก้บัญชีรับเงินคืน: เริ่มนับ 24 ชม. ให้ร้านโอน · false = ร้านโอนไปแล้ว แก้ไม่ได้
 * สำเนาของเรื่องนี้แยกจากที่บันทึกไว้: ร้านเห็นเฉพาะตอนต้องโอน และลบเมื่อปิดเรื่อง (closeRefund) */
export async function setRefundAccount(env: Env, id: string, a: RefundAccount): Promise<boolean> {
  const t = now();
  const r = await env.DB.prepare(
    `UPDATE refunds SET status = 'awaiting_transfer', channel = ?, account_no = ?, account_name = ?, bank = ?,
     deadline_at = ?, updated_at = ? WHERE id = ? AND status IN ('awaiting_info', 'awaiting_transfer')`
  )
    .bind(a.channel, await seal(env, a.account_no), await seal(env, a.account_name), await seal(env, a.bank), t + TRANSFER_SEC, t, id)
    .run();
  return r.meta.changes > 0;
}

/** ลูกค้าแจ้งว่ายังไม่ได้เงินคืน · opened = เปิดเรื่องใหม่หรือเปิดเรื่องเดิมอีกครั้ง (แจ้งแอดมิน) */
export async function disputeRefund(env: Env, r: Refund, order: { shop_id: string; customer_id: string }, note: string | null) {
  const t = now();
  const res = await env.DB.batch([
    // เปิดเรื่องก่อนแล้วค่อยเปลี่ยนสถานะ: เรื่องคืนเงินไม่ได้อยู่ขั้น "โอนแล้ว" แล้ว = ไม่ทำทั้งชุด
    // เคยแจ้งและแอดมินให้ร้านโอนใหม่แล้วแต่ยังไม่ได้อีก = เปิดเรื่องเดิมใหม่ (หนึ่งออเดอร์มีเรื่องแบบนี้ได้แถวเดียว)
    env.DB.prepare(
      `INSERT INTO disputes (id, kind, order_id, shop_id, customer_id, note, created_at)
       SELECT ?, 'refund_not_received', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM refunds WHERE id = ? AND status = 'sent')
       ON CONFLICT(order_id, kind) DO UPDATE SET status = 'open', note = excluded.note, created_at = excluded.created_at, resolved_at = NULL, slip_shared_at = NULL
         WHERE disputes.status <> 'open'`
    ).bind(newId(), r.order_id, order.shop_id, order.customer_id, note, t, r.id),
    env.DB.prepare("UPDATE refunds SET status = 'disputed', updated_at = ? WHERE id = ? AND status = 'sent'").bind(t, r.id),
  ]);
  return { moved: res[1]!.meta.changes > 0, opened: res[0]!.meta.changes > 0 };
}

/** มุมมองที่ลูกค้าเห็น (เลขบัญชีตัวเองแบบปิดบางส่วน) */
export function refundForCustomer(r: Refund) {
  return {
    id: r.id,
    amount: r.amount,
    reason: r.reason,
    status: r.status,
    channel: r.channel,
    account_hint: maskAccountNo(r.account_no),
    has_slip: Boolean(r.slip_key),
    bank_check: refundBank(r),
    deadline_at: r.deadline_at,
  };
}

/** มุมมองที่ร้านเห็น: เห็นเลขบัญชีเต็มเฉพาะตอนต้องโอน */
export function refundForShop(r: Refund) {
  const showAccount = r.status === "awaiting_transfer";
  return {
    id: r.id,
    order_id: r.order_id,
    amount: r.amount,
    reason: r.reason,
    status: r.status,
    channel: showAccount ? r.channel : null,
    account_no: showAccount ? r.account_no : null,
    account_name: showAccount ? r.account_name : null,
    bank: showAccount ? r.bank : null,
    has_slip: Boolean(r.slip_key),
    bank_check: refundBank(r),
    deadline_at: r.deadline_at,
    updated_at: r.updated_at,
  };
}

// ---------- บัญชีรับเงินคืนที่ลูกค้าบันทึกไว้ (saved_refund_accounts) ----------
// เก็บแบบเข้ารหัส · ค่าเต็มใช้ในเซิร์ฟเวอร์เท่านั้น (คัดลอกเข้าเรื่องคืนเงินของออเดอร์) ไม่ส่งออกทาง API

/** บันทึก/แทนที่บัญชีที่ลูกค้าบันทึกไว้ */
export async function saveRefundAccount(env: Env, userId: string, a: RefundAccount) {
  await env.DB.prepare(
    `INSERT INTO saved_refund_accounts (user_id, channel, account_no, account_name, bank, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET channel = excluded.channel, account_no = excluded.account_no,
       account_name = excluded.account_name, bank = excluded.bank, updated_at = excluded.updated_at`
  )
    .bind(userId, a.channel, await seal(env, a.account_no), await seal(env, a.account_name), await seal(env, a.bank), now())
    .run();
}

/** อ่านบัญชีที่บันทึกไว้ (ถอดรหัสแล้ว · ใช้ภายในเซิร์ฟเวอร์เท่านั้น) */
export async function loadSavedRefundAccount(env: Env, userId: string): Promise<(RefundAccount & { updated_at: number }) | null> {
  const r = await env.DB.prepare("SELECT channel, account_no, account_name, bank, updated_at FROM saved_refund_accounts WHERE user_id = ?")
    .bind(userId)
    .first<{ channel: RefundAccount["channel"]; account_no: string; account_name: string; bank: string | null; updated_at: number }>();
  if (!r) return null;
  return {
    channel: r.channel,
    account_no: (await unseal(env, r.account_no)) ?? "",
    account_name: (await unseal(env, r.account_name)) ?? "",
    bank: await unseal(env, r.bank),
    updated_at: r.updated_at,
  };
}

/** มุมมองที่เจ้าของบัญชีเห็น: เลขปิดบางส่วน (ไม่มีเลขเต็ม) */
export function savedRefundAccountView(a: (RefundAccount & { updated_at: number }) | null) {
  if (!a) return null;
  return { channel: a.channel, bank: a.bank, account_name: a.account_name, account_hint: maskAccountNo(a.account_no), updated_at: a.updated_at };
}

/** ลบบัญชีที่บันทึกไว้ (ลูกค้ากดลบ / ลบผู้ใช้) */
export function deleteSavedRefundAccount(env: Env, userId: string) {
  return env.DB.prepare("DELETE FROM saved_refund_accounts WHERE user_id = ?").bind(userId).run();
}

/** ค่าแพลตฟอร์มตามขั้นออเดอร์ต่อเดือน (บาท) */
