/** ป้ายสั้น ๆ ที่ลูกค้าแตะตอนรีวิว (เก็บเป็นรหัส แสดงเป็นคำ) — ใช้ทั้ง worker และหน้าเว็บ */
export const REVIEW_TAGS = ["tasty", "generous", "fast", "kind"] as const;
export type ReviewTag = (typeof REVIEW_TAGS)[number];

export const REVIEW_TAG_LABEL: Record<ReviewTag, string> = { tasty: "อร่อย", generous: "ได้เยอะ", fast: "เร็ว", kind: "ใจดี" };

/** รับจากแอป → เฉพาะป้ายที่รู้จัก ไม่ซ้ำ เรียงตามลำดับมาตรฐาน · ไม่ใช่รายการ = null (แอปรุ่นเก่าไม่ได้ส่งมา) */
export function cleanReviewTags(v: unknown): ReviewTag[] | null {
  if (!Array.isArray(v)) return null;
  return REVIEW_TAGS.filter((k) => v.includes(k));
}

/** ค่าที่เก็บในฐานข้อมูล: ไม่เลือกเลย = NULL */
export const reviewTagsValue = (tags: ReviewTag[] | null) => (tags?.length ? JSON.stringify(tags) : null);

/** อ่านจากฐานข้อมูล · ค่าเสียหรือไม่มี = [] */
export function parseReviewTags(raw: string | null | undefined): ReviewTag[] {
  if (!raw) return [];
  try {
    return cleanReviewTags(JSON.parse(raw)) ?? [];
  } catch {
    return [];
  }
}
