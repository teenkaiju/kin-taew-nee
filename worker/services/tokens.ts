/**
 * Token ของร้าน (1 token = 1 บาท, คืนเป็นเงินไม่ได้, ไม่หมดอายุ)
 * ยอดคงเหลืออยู่ที่ shops.token_balance และทุกการเปลี่ยนแปลงมีแถวใน token_ledger
 * — ทั้งสองอย่างเขียนใน batch เดียวกัน (D1 batch = transaction)
 */
import type { Env } from "../types.ts";
import { newId, now } from "./auth.ts";

export type LedgerKind = "topup" | "platform_fee" | "ad_click" | "ad_order" | "ad_banner" | "ad_refund" | "admin_adjust" | "referral" | "signup_code";

/** เพิ่ม token */
export function creditStatements(env: Env, shopId: string, amount: number, kind: LedgerKind, note: string, ref: string | null) {
  return [
    env.DB.prepare("UPDATE shops SET token_balance = token_balance + ? WHERE id = ?").bind(amount, shopId),
    env.DB.prepare("INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(
      newId(),
      shopId,
      amount,
      kind,
      note,
      ref,
      now()
    ),
  ];
}

/**
 * หัก token แบบไม่ติดลบ: UPDATE มีเงื่อนไขยอดพอ แล้ว INSERT สมุดบัญชีเฉพาะเมื่อ UPDATE สำเร็จ (changes() = 1)
 * คืน statements ไว้ต่อท้าย batch อื่นได้ — ตรวจผลด้วย debitSucceeded()
 */
export function debitStatements(env: Env, shopId: string, amount: number, kind: LedgerKind, note: string, ref: string | null) {
  return [
    env.DB.prepare("UPDATE shops SET token_balance = token_balance - ? WHERE id = ? AND token_balance >= ?").bind(amount, shopId, amount),
    env.DB.prepare("INSERT INTO token_ledger (id, shop_id, delta, kind, note, ref, created_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1").bind(
      newId(),
      shopId,
      -amount,
      kind,
      note,
      ref,
      now()
    ),
  ];
}

export const debitSucceeded = (results: D1Result[], index = 0) => (results[index]?.meta.changes ?? 0) === 1;

/** หัก token ทันที คืน true ถ้าสำเร็จ */
export async function debit(env: Env, shopId: string, amount: number, kind: LedgerKind, note: string, ref: string | null) {
  if (amount <= 0) return true;
  const r = await env.DB.batch(debitStatements(env, shopId, amount, kind, note, ref));
  return debitSucceeded(r);
}

export async function credit(env: Env, shopId: string, amount: number, kind: LedgerKind, note: string, ref: string | null) {
  if (amount <= 0) return;
  await env.DB.batch(creditStatements(env, shopId, amount, kind, note, ref));
}

// ---------- ตั้งค่าแพลตฟอร์ม ----------
export type PlatformSettings = {
  topup_promptpay_id: string;
  topup_promptpay_name: string;
  /** ผู้ออกบิลและใบเสร็จ (ว่าง = ยังไม่ตั้ง เอกสารใช้ชื่อว่าหลักฐานการชำระเงิน) */
  issuer_name: string;
  issuer_address: string;
  issuer_tax_id: string;
  cpc_price: number;
  /** โฆษณาในรายการร้าน: Token ต่อออเดอร์ที่สั่งจากการ์ดโฆษณาแล้วสำเร็จ */
  ad_order_price: number;
  banner_price: number;
  banner_slots: number;
  /** แบนเนอร์คิดต่อครั้งที่แสดง: banner_view_tokens Token ต่อการแสดง banner_view_count ครั้ง */
  banner_view_tokens: number;
  banner_view_count: number;
  /** งบต่อวันขั้นต่ำของแบนเนอร์ (token) */
  banner_min_daily_budget: number;
  /** เดือนแรกที่คิดค่าบริการ "YYYY-MM" · ว่าง = ปิดระบบคิดเงินอยู่ (ค่าเริ่มต้น) · เปลี่ยนผ่าน setBilling เท่านั้น */
  billing_from: string;
  fee_grace_days: number;
  /** ร้านใหม่ใช้ฟรีกี่เดือนเต็ม นอกจากเดือนที่เปิดร้าน (0 = ไม่มีช่วงฟรี) */
  free_months: number;
  /** งบต่อวันขั้นต่ำของโฆษณาค้นหา (token) */
  search_min_daily_budget: number;
  /** Token ที่ร้านผู้ชวนได้ (0 = ปิด) */
  referral_tokens: number;
  /** ร้านที่ถูกชวนต้องมีออเดอร์สำเร็จเท่านี้ก่อนจ่าย */
  referral_orders: number;
  /** ตรวจสลิปลูกค้ากับธนาคารได้กี่ใบต่อร้านต่อเดือน แพลตฟอร์มออกค่าตรวจ (0 = ปิด) */
  slip_bank_cap: number;
};
const NUMERIC = [
  "cpc_price",
  "ad_order_price",
  "banner_price",
  "banner_slots",
  "banner_view_tokens",
  "banner_view_count",
  "banner_min_daily_budget",
  "fee_grace_days",
  "free_months",
  "search_min_daily_budget",
  "referral_tokens",
  "referral_orders",
  "slip_bank_cap",
] as const;

export async function getSettings(env: Env): Promise<PlatformSettings> {
  const { results } = await env.DB.prepare("SELECT key, value FROM platform_settings").all<{ key: string; value: string }>();
  const m = Object.fromEntries(results.map((r) => [r.key, r.value]));
  return {
    topup_promptpay_id: m.topup_promptpay_id ?? "",
    topup_promptpay_name: m.topup_promptpay_name ?? "",
    issuer_name: m.issuer_name ?? "",
    issuer_address: m.issuer_address ?? "",
    issuer_tax_id: m.issuer_tax_id ?? "",
    cpc_price: Number(m.cpc_price ?? 2),
    ad_order_price: Number(m.ad_order_price ?? 2),
    banner_price: Number(m.banner_price ?? 300),
    banner_slots: Number(m.banner_slots ?? 5),
    banner_view_tokens: Number(m.banner_view_tokens ?? 10),
    banner_view_count: Number(m.banner_view_count ?? 150),
    banner_min_daily_budget: Number(m.banner_min_daily_budget ?? 40),
    billing_from: m.billing_from ?? "",
    fee_grace_days: Number(m.fee_grace_days ?? 7),
    free_months: Number(m.free_months ?? 3),
    search_min_daily_budget: Number(m.search_min_daily_budget ?? 1),
    referral_tokens: Number(m.referral_tokens ?? 100),
    referral_orders: Number(m.referral_orders ?? 20),
    slip_bank_cap: Number(m.slip_bank_cap ?? 300),
  };
}

export async function saveSettings(env: Env, patch: Partial<Record<keyof PlatformSettings, string | number>>) {
  const stmts = Object.entries(patch).map(([k, v]) =>
    env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, String(v))
  );
  if (stmts.length) await env.DB.batch(stmts);
}
export const isNumericSetting = (k: string): k is (typeof NUMERIC)[number] => (NUMERIC as readonly string[]).includes(k);
