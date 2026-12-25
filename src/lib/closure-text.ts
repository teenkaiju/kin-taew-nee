/** ประโยคของวันหยุด ใช้ทั้งหน้าร้านค้าและหน้าที่ลูกค้าเห็น */
import type { Closure } from "@shared/closures.ts";
import { fmtMinute } from "@shared/hours.ts";
import { t } from "@/lib/i18n.ts";

const METHOD = { pickup: "รับที่ร้าน", delivery: "ร้านส่ง", dinein: "กินที่ร้าน" } as const;

/** "ทั้งวัน" · "13:00–15:00" · "งดร้านส่ง 13:00–15:00" */
export function closureWhat(c: Pick<Closure, "at" | "only">): string {
  const time = c.at ? `${fmtMinute(c.at[0])}–${fmtMinute(c.at[1])}` : "";
  if (c.only) return [t("งด{0}", { 0: c.only.map((m) => t(METHOD[m])).join(", ") }), time].filter(Boolean).join(" ");
  return time || t("ทั้งวัน");
}
