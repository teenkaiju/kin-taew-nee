/** ค่าแพลตฟอร์มแบบขั้นบันไดตามจำนวนออเดอร์สำเร็จต่อเดือน (บาท = token) */
export const PLATFORM_TIERS = [
  { max: 400, fee: 100 },
  { max: 1200, fee: 200 },
  { max: 3000, fee: 300 },
  { max: 8000, fee: 400 },
  { max: Infinity, fee: 450 },
];
/** ร้านใหม่: เดือนแรกที่อนุมัติคิดอัตราเริ่มต้นคงที่ */
export const NEW_SHOP_FEE = 100;

export function platformTier(completedOrders: number) {
  const i = PLATFORM_TIERS.findIndex((t) => completedOrders <= t.max);
  const t = PLATFORM_TIERS[i];
  const next = PLATFORM_TIERS[i + 1];
  return { tier: i + 1, fee: t.fee, next_at: next ? t.max + 1 : null, next_fee: next?.fee ?? null };
}

/** ค่าแพลตฟอร์มของเดือนหนึ่ง: ร้านที่อนุมัติในเดือนนั้น = เดือนแรก */
export function feeForMonth(completedOrders: number, isFirstMonth: boolean) {
  if (isFirstMonth) return { tier: 0, fee: NEW_SHOP_FEE };
  const t = platformTier(completedOrders);
  return { tier: t.tier, fee: t.fee };
}
