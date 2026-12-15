/** แจ้งปัญหาออเดอร์: หมวดและสถานะ (ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ) */
export const PROBLEM_CATEGORIES = {
  missing: "ได้ของไม่ครบ",
  wrong: "ได้ผิดเมนู",
  food: "อาหารมีปัญหา",
  not_confirmed: "จ่ายแล้วแต่ร้านยังไม่ยืนยัน",
  no_refund: "ร้านยกเลิกแต่ยังไม่ได้เงินคืน",
  other: "อื่น ๆ",
} as const;
export type ProblemCategory = keyof typeof PROBLEM_CATEGORIES;
export const isProblemCategory = (v: unknown): v is ProblemCategory => typeof v === "string" && v in PROBLEM_CATEGORIES;

/** open = รอร้าน · escalated = ร้านเงียบเกิน 24 ชม. รอทีมงาน · following = ทีมงานกำลังตามร้าน · closed = ปิดแล้ว */
export type ProblemStatus = "open" | "escalated" | "following" | "closed";

/** เตือนร้านที่ 1 ชม. และ 12 ชม. · ส่งทีมงานที่ 24 ชม. */
export const PROBLEM_REMIND_1 = 3600;
export const PROBLEM_REMIND_2 = 12 * 3600;
export const PROBLEM_ESCALATE = 24 * 3600;
/** แจ้งปัญหาได้ภายในกี่วันหลังสั่ง */
export const PROBLEM_WINDOW_DAYS = 7;
