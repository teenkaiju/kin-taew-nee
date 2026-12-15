/** ชวนเพื่อน (ลูกค้าชวนลูกค้า): ตั้งค่าและเงื่อนไขที่ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ · เงินเป็นสตางค์ */

export type InviteSettings = {
  enabled: boolean;
  /** ส่วนลดออเดอร์แรกของเพื่อน */
  friend_amount: number;
  /** รางวัลผู้ชวน (โค้ดใช้ได้ทุกร้าน) เมื่อออเดอร์แรกของเพื่อนสำเร็จ */
  reward_amount: number;
  /** ค่าอาหารขั้นต่ำที่ใช้โค้ดชวน/โค้ดรางวัลได้ */
  min_order: number;
  /** โค้ดรางวัลหมดอายุหลังได้รับกี่วัน */
  reward_days: number;
  /** ผู้ชวนหนึ่งคนชวนได้กี่คนต่อเดือน */
  max_per_month: number;
  /** งบต่อเดือน (0 = ไม่จำกัด) · ใช้ครบ = ซ่อนการ์ดชวนเพื่อนจนเดือนหน้า */
  monthly_budget: number;
};

export const INVITE_KEYS = {
  enabled: "invite_enabled",
  friend_amount: "invite_friend_amount",
  reward_amount: "invite_reward_amount",
  min_order: "invite_min_order",
  reward_days: "invite_reward_days",
  max_per_month: "invite_max_per_month",
  monthly_budget: "invite_monthly_budget",
} as const satisfies Record<keyof InviteSettings, string>;

const MAX_AMOUNT = 100_000; // 1,000 บาท กันพิมพ์ผิด

export function parseInviteSettings(m: Record<string, string | undefined>): InviteSettings {
  const n = (k: string, d: number) => {
    const v = Number(m[k]);
    return Number.isFinite(v) && v >= 0 ? Math.floor(v) : d;
  };
  return {
    enabled: m[INVITE_KEYS.enabled] === "1",
    friend_amount: n(INVITE_KEYS.friend_amount, 0),
    reward_amount: n(INVITE_KEYS.reward_amount, 0),
    min_order: n(INVITE_KEYS.min_order, 0),
    reward_days: n(INVITE_KEYS.reward_days, 30) || 30,
    max_per_month: n(INVITE_KEYS.max_per_month, 10),
    monthly_budget: n(INVITE_KEYS.monthly_budget, 0),
  };
}

/** รับค่าจากฟอร์มแอดมิน → ค่าที่เก็บ (ไม่ถูกต้อง = error ภาษาไทย) */
export function cleanInviteSettings(input: Record<string, unknown>): Partial<Record<keyof InviteSettings, number>> | { error: string } {
  const out: Partial<Record<keyof InviteSettings, number>> = {};
  for (const k of Object.keys(INVITE_KEYS) as (keyof InviteSettings)[]) {
    const v = input[k];
    if (v === undefined) continue;
    if (k === "enabled") {
      out.enabled = v === true || v === 1 || v === "1" ? 1 : 0;
      continue;
    }
    const num = Number(v);
    if (!Number.isFinite(num) || num < 0) return { error: "ใส่ตัวเลขตั้งแต่ 0 ขึ้นไป" };
    const i = Math.floor(num);
    if ((k === "friend_amount" || k === "reward_amount") && i > MAX_AMOUNT) return { error: "ส่วนลดต่อครั้งต้องไม่เกิน 1,000 บาท" };
    if (k === "reward_days" && (i < 1 || i > 365)) return { error: "วันหมดอายุต้องอยู่ระหว่าง 1–365 วัน" };
    if (k === "max_per_month" && i > 1000) return { error: "จำนวนชวนต่อเดือนมากเกินไป" };
    out[k] = i;
  }
  return out;
}

/** เปิดให้ใช้ได้จริงไหม: เปิดสวิตช์ + ตั้งยอดเพื่อนแล้ว + งบเดือนนี้ยังไม่หมด */
export function inviteLive(s: InviteSettings, spentThisMonth: number): boolean {
  if (!s.enabled || s.friend_amount <= 0) return false;
  return s.monthly_budget <= 0 || spentThisMonth + s.friend_amount <= s.monthly_budget;
}

/** ต้นเดือนตามเวลาไทย (unix วินาที) */
export function bkkMonthStart(t: number): number {
  const d = new Date((t + 7 * 3600) * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000 - 7 * 3600;
}

/** เที่ยงคืนวันนี้ตามเวลาไทย (unix วินาที) */
export function bkkMidnight(t: number): number {
  return Math.floor((t + 7 * 3600) / 86400) * 86400 - 7 * 3600;
}
