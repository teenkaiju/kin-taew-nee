/** เตือนร้านก่อนบันทึกโปรหรือโค้ด (ไม่ห้าม แค่บอก) · ใช้ทั้งเว็บและชุดทดสอบ · iOS มีสูตรเดียวกันใน DealChecks */
import type { Promo, ComboConfig, ItemConfig, SpendConfig } from "./promo.ts";

/** ลดเกินครึ่งราคา */
export function promoIsDeep(p: Pick<Promo, "kind" | "config">, priceOf: (id: string) => number): boolean {
  if (p.kind === "combo") {
    const c = p.config as ComboConfig;
    const normal = c.items.reduce((s, x) => s + priceOf(x.id) * x.qty, 0);
    return normal > 0 && c.price > 0 && c.price < normal / 2;
  }
  if (p.kind === "item") {
    const c = p.config as ItemConfig;
    return c.item_ids.some((id) => {
      const price = priceOf(id);
      const off = c.mode === "percent" ? Math.min((price * c.value) / 100, c.max ?? Infinity) : c.value;
      return price > 0 && off > price / 2;
    });
  }
  if (p.kind === "spend") {
    const c = p.config as SpendConfig;
    if (c.mode === "free_delivery") return false;
    const off = c.mode === "percent" ? Math.min((c.min * c.value) / 100, c.max ?? Infinity) : c.value;
    return c.min > 0 && off > c.min / 2;
  }
  return false;
}

export type CodeRisk = "free" | "deep" | null;
/** free = ลดเป็นบาทแต่ไม่มีขั้นต่ำ ลูกค้าอาจไม่ต้องจ่ายเลย · deep = ลดเกินครึ่ง */
export function codeRisk(c: { kind: "baht" | "percent"; value: number; min_order: number; max_discount: number | null }): CodeRisk {
  if (!c.value) return null;
  if (c.kind === "baht") return c.min_order <= c.value ? "free" : c.value > c.min_order / 2 ? "deep" : null;
  return c.value > 50 && (c.max_discount == null || c.max_discount > c.min_order / 2) ? "deep" : null;
}

/** ใกล้หมด: เหลือสิทธิ์น้อย หรือหมดเขตใน 3 วัน */
export function runningOut(c: { total_limit?: number | null; used?: number; ends_at: number | null }, t: number): { left: number } | { days: number } | null {
  const left = c.total_limit != null ? c.total_limit - (c.used ?? 0) : null;
  if (left != null && left > 0 && left <= Math.max(3, (c.total_limit ?? 0) * 0.1)) return { left };
  if (c.ends_at != null && c.ends_at > t && c.ends_at - t < 3 * 86400) return { days: Math.ceil((c.ends_at - t) / 86400) };
  return null;
}
