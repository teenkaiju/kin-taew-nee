/** ข้อความคิวที่ลูกค้าเห็น */
import { queueLabel, slotText } from "@shared/queue.ts";
import { t } from "@/lib/i18n.ts";

// ไม่บอกเวลาคาดการณ์ บอกแค่จำนวนคิวจริง (เจ้าของตัดสิน 26 ธ.ค. 2569)
/** คิวของร้านก่อนสั่ง: "ไม่มีคิว" หรือ "รอ 4 คิว" */
export const queueText = (s: { queue_count: number }) => (s.queue_count ? t("รอ {0} คิว", { 0: s.queue_count }) : t("ไม่มีคิว"));

/** คิวของออเดอร์เรา: "ก่อนหน้าคุณอีก 2 คิว" หรือ "คิวถัดไปคือคุณ" */
export const aheadText = (q: { ahead: number }) => (q.ahead ? t("ก่อนหน้าคุณอีก {0} คิว", { 0: q.ahead }) : t("คิวถัดไปคือคุณ"));

export { queueLabel, slotText };
