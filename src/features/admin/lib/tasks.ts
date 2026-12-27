import { translated } from "@/lib/i18n.ts";

/** งานที่รอแอดมิน (GET /api/admin/tasks) */
export type TaskKind = "refund" | "payment" | "overdue" | "silent" | "help" | "shop" | "topup" | "bill" | "banner" | "report" | "review";
export type Task = { kind: TaskKind; id: string; shop: string; note: string | null; at: number; until: number | null; urgent: boolean };

/** ชื่อเรื่อง */
export const TASK_LABEL: Record<TaskKind, string> = translated({
  refund: "ลูกค้ายังไม่ได้เงินคืน",
  payment: "ร้านแจ้งว่าเงินไม่เข้า",
  overdue: "ร้านคืนเงินช้าเกิน 24 ชม.",
  silent: "ร้านไม่ตอบเกิน 24 ชม.",
  help: "ช่วยตั้งค่าร้าน",
  shop: "ร้านใหม่ขอเปิด",
  topup: "สลิปเติม Token",
  bill: "สลิปค่าบริการ",
  banner: "แบนเนอร์รอตรวจ",
  report: "แจ้งแชทไม่เหมาะสม",
  review: "รีวิวรอพิจารณา",
});

/** ไอคอนและสีพื้นไอคอน (ชื่อคลาสใน design-admin.css) */
export const TASK_ICON: Record<TaskKind, [icon: string, tone: "red" | "orange" | "green" | "yellow" | "blue"]> = {
  refund: ["warn", "red"],
  payment: ["warn", "red"],
  overdue: ["warn", "red"],
  silent: ["warn", "red"],
  help: ["help", "orange"],
  shop: ["shop", "green"],
  topup: ["slip", "yellow"],
  bill: ["slip", "yellow"],
  banner: ["ad", "blue"],
  report: ["chat", "blue"],
  review: ["star", "orange"],
};

export const taskKey = (x: { kind: string; id: string }) => `${x.kind}:${x.id}`;
