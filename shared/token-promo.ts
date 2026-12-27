/**
 * ส่วนลดเติม Token (แอดมินสร้างที่ เงิน › Token)
 * หลายโปรพร้อมกัน: ใช้โปรเดียวต่อการเติม เลือกอันที่ได้ Token ต่อ 1 บาทมากที่สุด (เจ้าของตัดสิน 27 ธ.ค. 2569)
 */
export type PromoKind = "pct" | "add";
export type PromoRule = { id: string; name: string; kind: PromoKind; value: number; min_amount: number; ends_at: number | null };
export type Quote = {
  /** บาทที่ต้องโอน */
  pay: number;
  /** Token ที่แถม */
  bonus: number;
};

export const PROMO_MAX_PCT = 50;
export const PROMO_MAX_ADD = 5000;

/** เติม amount Token ด้วยโปรนี้ · ไม่ถึงขั้นต่ำ = null */
export function quoteOf(p: Pick<PromoRule, "kind" | "value" | "min_amount">, amount: number): Quote | null {
  if (amount < p.min_amount) return null;
  return p.kind === "pct" ? { pay: Math.max(1, Math.round((amount * (100 - p.value)) / 100)), bonus: 0 } : { pay: amount, bonus: p.value };
}

/** โปรที่ร้านคุ้มสุดสำหรับยอดนี้ · คุ้มเท่ากัน = จ่ายน้อยกว่าก่อน · ไม่มีโปรที่ใช้ได้ = null */
export function bestPromo<T extends PromoRule>(promos: readonly T[], amount: number): (Quote & { promo: T }) | null {
  let best: (Quote & { promo: T }) | null = null;
  for (const promo of promos) {
    const q = quoteOf(promo, amount);
    if (!q || (q.pay >= amount && !q.bonus)) continue;
    // เทียบ (amount + bonus) / pay แบบคูณไขว้ ไม่มีเศษทศนิยม
    const gain = best ? (amount + q.bonus) * best.pay - (amount + best.bonus) * q.pay : 1;
    if (gain > 0 || (gain === 0 && best && q.pay < best.pay)) best = { ...q, promo };
  }
  return best;
}
