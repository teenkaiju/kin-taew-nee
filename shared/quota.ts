/** โควตาฟรีของ Cloudflare ที่เว็บนี้ใช้ และระดับที่เตือนแอดมิน (ใช้ทั้ง worker และหน้าเว็บ · ที่มา: docs/SCALING.md) */
export const QUOTA_MAX = {
  /** ไบต์ต่อฐานข้อมูล */
  size: 500 * 1024 * 1024,
  /** ต่อวัน ทั้งบัญชี เริ่มนับใหม่ 07:00 เวลาไทย */
  requests: 100_000,
  reads: 5_000_000,
  writes: 100_000,
} as const;
export type QuotaKey = keyof typeof QUOTA_MAX;
export type QuotaUse = Partial<Record<QuotaKey, number>>;

/** เตือนเมื่อใช้ถึงกี่ % */
export const QUOTA_LEVELS = [60, 90] as const;

export const quotaPct = (k: QuotaKey, used: number) => (used / QUOTA_MAX[k]) * 100;

/** ระดับเตือนสูงสุดที่ถึงแล้ว · 0 = ยังไม่ถึง */
export const quotaLevel = (k: QuotaKey, used: number) => QUOTA_LEVELS.filter((l) => quotaPct(k, used) >= l).at(-1) ?? 0;
