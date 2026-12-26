import { nextMonth } from "./bkk-time.ts";

/** ค่าบริการแบบขั้นบันไดตามจำนวนออเดอร์สำเร็จต่อเดือน (บาท) */
export const PLATFORM_TIERS = [
  { max: 400, fee: 100 },
  { max: 1200, fee: 200 },
  { max: 3000, fee: 300 },
  { max: 8000, fee: 400 },
  { max: Infinity, fee: 450 },
];
/** ร้านใหม่ที่ไม่มีช่วงฟรี: เดือนแรกที่อนุมัติคิดอัตราเริ่มต้นคงที่ */
export const NEW_SHOP_FEE = 100;

export function platformTier(completedOrders: number) {
  const i = PLATFORM_TIERS.findIndex((t) => completedOrders <= t.max);
  const t = PLATFORM_TIERS[i];
  const next = PLATFORM_TIERS[i + 1];
  return { tier: i + 1, fee: t.fee, next_at: next ? t.max + 1 : null, next_fee: next?.fee ?? null };
}

/** ค่าบริการของเดือนหนึ่ง: ร้านที่อนุมัติในเดือนนั้น = เดือนแรก */
export function feeForMonth(completedOrders: number, isFirstMonth: boolean) {
  if (isFirstMonth) return { tier: 0, fee: NEW_SHOP_FEE };
  const t = platformTier(completedOrders);
  return { tier: t.tier, fee: t.fee };
}

export function addMonths(month: string, n: number): string {
  let m = month;
  for (let i = 0; i < n; i++) m = nextMonth(m);
  return m;
}

/** เดือนสุดท้ายที่ใช้ฟรี: เดือนที่เปิดร้าน (ไม่เต็มเดือน ไม่นับ) + อีก n เดือนเต็ม · 0 = ไม่มีช่วงฟรี */
export const freeUntil = (openedMonth: string, months: number) => (months > 0 ? addMonths(openedMonth, months) : null);
export const isFreeMonth = (month: string, until: string | null | undefined) => !!until && month <= until;
