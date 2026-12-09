import type { Env } from "../types.ts";
import { now } from "./auth.ts";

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
};

const AUTO_CLOSE_SEC = 3 * 86400;

/** ร้านโอนแล้วเกิน 3 วันลูกค้าไม่ตอบ → ปิดเรื่องเอง และลบข้อมูลบัญชีลูกค้า */
export async function refreshRefund(env: Env, r: Refund): Promise<Refund> {
  if (r.status === "sent" && r.updated_at + AUTO_CLOSE_SEC <= now()) {
    await closeRefund(env, r.id);
    return { ...r, status: "done", account_no: null, account_name: null, bank: null };
  }
  return r;
}

/** ปิดเรื่องคืนเงิน: ลบเลขบัญชีลูกค้าทิ้งตามที่ตกลงไว้ */
export function closeRefund(env: Env, id: string) {
  return env.DB.prepare(
    "UPDATE refunds SET status = 'done', account_no = NULL, account_name = NULL, bank = NULL, updated_at = ? WHERE id = ?"
  )
    .bind(now(), id)
    .run();
}

/** มุมมองที่ลูกค้าเห็น (เลขบัญชีตัวเองแบบปิดบางส่วน) */
export function refundForCustomer(r: Refund) {
  return {
    id: r.id,
    amount: r.amount,
    reason: r.reason,
    status: r.status,
    channel: r.channel,
    account_hint: r.account_no ? r.account_no.replace(/\d(?=\d{4})/g, "x") : null,
    has_slip: Boolean(r.slip_key),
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
    deadline_at: r.deadline_at,
    updated_at: r.updated_at,
  };
}

/** ค่าแพลตฟอร์มตามขั้นออเดอร์ต่อเดือน (บาท) */
export const PLATFORM_TIERS = [
  { max: 400, fee: 100 },
  { max: 1200, fee: 200 },
  { max: 3000, fee: 300 },
  { max: 8000, fee: 400 },
  { max: Infinity, fee: 450 },
];

export function platformTier(completedOrders: number) {
  const i = PLATFORM_TIERS.findIndex((t) => completedOrders <= t.max);
  const t = PLATFORM_TIERS[i];
  const next = PLATFORM_TIERS[i + 1];
  return {
    tier: i + 1,
    fee: t.fee,
    next_at: next ? t.max + 1 : null,
    next_fee: next?.fee ?? null,
  };
}
