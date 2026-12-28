/** แจ้งเตือนของร้านแยกหมวด (เจ้าของสั่ง 23 ธ.ค.) · ใช้ทั้งกล่องแจ้งเตือนและสวิตช์เด้งรายหมวด */
export const SHOP_NOTE_CATEGORIES = ["order", "money", "chat", "problem", "promote", "shop"] as const;
export type ShopNoteCategory = (typeof SHOP_NOTE_CATEGORIES)[number];

export const SHOP_NOTE_LABEL: Record<ShopNoteCategory, [label: string, sub: string]> = {
  order: ["ออเดอร์", "ออเดอร์ใหม่ สลิปรอตรวจ งานส่ง"],
  money: ["การเงิน", "คืนเงิน ยอดโอนคืน Token"],
  chat: ["แชท", "ลูกค้าและแอดมินทักมา"],
  problem: ["ปัญหา", "ลูกค้าแจ้งปัญหา ข้อพิพาท"],
  promote: ["โปรโมท", "แบนเนอร์ โค้ด ชวนร้านเพื่อน"],
  shop: ["ร้าน", "รีวิว พนักงาน วันหยุด"],
};

const KINDS: Record<Exclude<ShopNoteCategory, "shop">, string[]> = {
  order: ["order_new", "order", "order_cancelled", "slip_stale", "staff_job"],
  money: ["payback", "tokens", "bill", "refund_sent", "dispute_slip", "payout_changed", "payout_name"],
  chat: ["chat", "support"],
  problem: ["problem", "problem_remind", "problem_flag", "dispute", "payment_not_received", "evidence_request"],
  promote: ["banner_review", "code_suspended", "referral", "invite_reward"],
};

export function shopNoteCategory(kind: string): ShopNoteCategory {
  for (const [cat, kinds] of Object.entries(KINDS)) if (kinds.includes(kind)) return cat as ShopNoteCategory;
  return "shop";
}

/** kind ทั้งหมดของหมวด (หมวด "ร้าน" = ที่เหลือ จึงไม่มีรายการ) */
export const kindsOf = (cat: string): string[] => (Object.hasOwn(KINDS, cat) ? KINDS[cat as keyof typeof KINDS] : []);

/** หมวดที่พนักงานเห็น: ไม่มีเรื่องเงินและโปรโมท */
export const STAFF_NOTE_CATEGORIES: Record<"front" | "delivery", ShopNoteCategory[]> = {
  front: ["order", "chat", "shop"],
  delivery: ["order", "chat", "shop"],
};

/** เก็บกี่วัน · แชทเก็บสั้นกว่าเพราะห้องแชทเองก็ลบแล้ว */
export const SHOP_INBOX_DAYS = 30;

export type ShopNotePrefs = Record<ShopNoteCategory, boolean>;

/** สวิตช์เด้งรายหมวด · เก็บใน users.notify_prefs ช่อง shop · ออเดอร์ปิดไม่ได้ */
export function parseShopPrefs(json: string | null | undefined): ShopNotePrefs {
  const p = Object.fromEntries(SHOP_NOTE_CATEGORIES.map((k) => [k, true])) as ShopNotePrefs;
  try {
    const v = JSON.parse(json || "{}")?.shop;
    if (v && typeof v === "object") for (const k of SHOP_NOTE_CATEGORIES) if (k !== "order" && typeof v[k] === "boolean") p[k] = v[k];
  } catch {
    // ค่าเสีย → เปิดทุกหมวด
  }
  return p;
}

/** เรื่องเดียวกันยุบเป็นแถวเดียว: แชทห้องเดียวกัน หรือชนิดและหน้าเดียวกันในวันเดียวกัน (เวลาไทย) */
export function noteThread(n: { kind: string; url: string; created_at: number }): string {
  const day = Math.floor((n.created_at + 7 * 3600) / 86400);
  return shopNoteCategory(n.kind) === "chat" ? `chat|${n.url}` : `${n.kind}|${n.url}|${day}`;
}
