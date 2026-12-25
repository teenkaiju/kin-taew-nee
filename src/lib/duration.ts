/** เวลาที่ผ่านไป: ไม่ถึงชั่วโมง = นาที · เกิน = ชั่วโมงกับนาที · เกินวัน = วัน (เหมือน iOS waitText) */
import { t } from "@/lib/i18n.ts";

export function waitText(mins: number): string {
  if (mins < 60) return t("{n} นาที", { n: mins });
  if (mins >= 1440) return t("{n} วัน", { n: Math.floor(mins / 1440) });
  const m = mins % 60;
  return m ? t("{h} ชม. {m} นาที", { h: Math.floor(mins / 60), m }) : t("{h} ชม.", { h: Math.floor(mins / 60) });
}
