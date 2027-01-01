/** ประโยคสรุปค่าส่ง (สร้างฝั่งหน้าเว็บ เพื่อแสดงตามภาษาที่เลือก) — ตรรกะเดียวกับ worker/services/shops.ts deliverySummary */
import { baht } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

export type DeliveryConfig = {
  min_order: number;
  fee_tiers: { up_to_km: number; fee: number }[];
  rules: ({ type: "free_over"; min_subtotal: number } | { type: "discount_over"; min_subtotal: number; discount: number })[];
};

/** ค่าส่งแยกเป็นเรื่อง ๆ (หน้ารายละเอียดร้าน) */
export function deliveryParts(c: DeliveryConfig | null | undefined): { tiers: string[]; free: string; min: string } {
  const free = c?.rules?.find((r) => r.type === "free_over");
  return {
    tiers: [...(c?.fee_tiers ?? [])]
      .sort((a, b) => a.up_to_km - b.up_to_km)
      .map((x, i) => (i === 0 ? t("{0} ใน {1} กม.", { 0: baht(x.fee), 1: x.up_to_km }) : t("{0} ถึง {1} กม.", { 0: baht(x.fee), 1: x.up_to_km }))),
    free: free ? t("เมื่อซื้อครบ {0}", { 0: baht(free.min_subtotal) }) : "",
    min: c?.min_order ? baht(c.min_order) : "",
  };
}
/** บรรทัดสั้นใต้ชื่อร้าน: ค่าส่งเริ่มต้น กับโปรค่าส่ง 1 อย่าง */
export function deliveryShort(c: DeliveryConfig | null | undefined): { fee: string; deal: string } | null {
  if (!c?.fee_tiers?.length) return null;
  const low = Math.min(...c.fee_tiers.map((x) => x.fee));
  const r = c.rules.find((x) => x.type === "free_over") ?? c.rules[0];
  return {
    fee: low === 0 ? t("ส่งฟรี") : c.fee_tiers.length > 1 ? t("ส่งเริ่ม {0}", { 0: baht(low) }) : t("ค่าส่ง {0}", { 0: baht(low) }),
    deal: !r
      ? ""
      : r.type === "free_over"
        ? t("ครบ {0} ส่งฟรี", { 0: baht(r.min_subtotal) })
        : t("ครบ {0} ลดค่าส่ง {1}", { 0: baht(r.min_subtotal), 1: baht(r.discount) }),
  };
}

export function deliveryText(c: DeliveryConfig | null | undefined): string {
  if (!c?.fee_tiers?.length) return "";
  const parts = [...c.fee_tiers]
    .sort((a, b) => a.up_to_km - b.up_to_km)
    .map((x, i) => (i === 0 ? t("ส่ง {0} ใน {1} กม.", { 0: baht(x.fee), 1: x.up_to_km }) : t("{0} ถึง {1} กม.", { 0: baht(x.fee), 1: x.up_to_km })));
  for (const r of c.rules)
    parts.push(
      r.type === "free_over" ? t("ครบ {0} ส่งฟรี", { 0: baht(r.min_subtotal) }) : t("ครบ {0} ลดค่าส่ง {1}", { 0: baht(r.min_subtotal), 1: baht(r.discount) })
    );
  if (c.min_order > 0) parts.push(t("ขั้นต่ำ {0}", { 0: baht(c.min_order) }));
  return parts.join(" · ");
}
