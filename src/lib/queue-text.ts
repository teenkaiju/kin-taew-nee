/** ข้อความคิวที่ลูกค้าเห็น */
import { queueLabel, slotText, waitMinutes } from "@shared/queue.ts";
import { t } from "@/lib/i18n.ts";

/** ป้ายคิวบนการ์ดร้าน: "ไม่มีคิว" หรือ "4 คิว · ~12 นาที" */
export function queueText(s: { queue_count: number; prep_minutes: number; queue_minutes: number }) {
  return s.queue_count ? t("{0} คิว · ~{1} นาที", { 0: s.queue_count, 1: waitMinutes(s.queue_count, s.prep_minutes, s.queue_minutes) }) : t("ไม่มีคิว");
}

export { queueLabel, slotText, waitMinutes };
