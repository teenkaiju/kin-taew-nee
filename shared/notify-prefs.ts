/** ตั้งค่าแจ้งเตือนของลูกค้า (หน้า "การแจ้งเตือน"): ปิดหมวดไหน = ไม่ส่ง Push หมวดนั้น (ยังเก็บในกล่องแจ้งเตือน) */
export const NOTIFY_CATEGORIES = ["order", "chat", "daily_spin", "review", "fav_open", "promo"] as const;
export type NotifyCategory = (typeof NOTIFY_CATEGORIES)[number];
export type NotifyPrefs = Record<NotifyCategory, boolean>;

export const NOTIFY_LABEL: Record<NotifyCategory, [string, string]> = {
  order: ["สถานะออเดอร์", "ร้านรับออเดอร์ อาหารพร้อม ร้านยกเลิก"],
  chat: ["ข้อความแชท", "ร้านตอบในแชทออเดอร์"],
  daily_spin: ["จับฉลากรายวัน", "ชวนเขย่าปิ่นโตตอนเที่ยง"],
  review: ["ให้คะแนนหลังกิน", "ชวนรีวิวหลังรับอาหาร"],
  fav_open: ["ร้านโปรดเปิดร้าน", "ร้านที่กดหัวใจไว้เปิดแล้ว"],
  promo: ["โค้ดส่วนลดและโปรโมชัน", "โค้ดใหม่ ประกาศจากแอป"],
};

/**
 * โปรโมชัน = เฉพาะคนที่กดยอมรับเอง (users.promo_opt_in · ช่องติ๊กในหน้าข้อตกลงและโปรไฟล์ กับสวิตช์ในหน้าการแจ้งเตือนคือค่าเดียวกัน)
 * หมวดอื่นเปิดไว้ก่อน ปิดเองได้
 */
export function parseNotifyPrefs(json: string | null | undefined, promoOptIn: number | boolean | null | undefined): NotifyPrefs {
  const p = { ...Object.fromEntries(NOTIFY_CATEGORIES.map((k) => [k, true])), promo: !!promoOptIn } as NotifyPrefs;
  if (!json) return p;
  try {
    const v = JSON.parse(json);
    if (v && typeof v === "object") for (const k of NOTIFY_CATEGORIES) if (k !== "promo" && typeof v[k] === "boolean") p[k] = v[k];
  } catch {
    // ค่าเสีย → เปิดทุกหมวด
  }
  return p;
}

/** ประเภทแจ้งเตือน (Note.kind) → หมวดที่ลูกค้าปิดได้ · null = ปิดไม่ได้ (เช่น เรื่องเงินคืน เรื่องร้องเรียน) */
export function notifyCategory(kind: string): NotifyCategory | null {
  if (/^order_(preparing|ready|delivering|delivered|served|rejected|arrived)$/.test(kind) || kind === "queue_near" || kind === "slip_passed") return "order";
  if (kind === "chat" || kind === "team_chat") return "chat";
  if (kind === "daily_spin") return "daily_spin";
  if (kind === "review_ask") return "review";
  if (kind === "fav_open") return "fav_open";
  if (kind === "broadcast" || kind === "promo") return "promo";
  return null;
}
