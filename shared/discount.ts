// โค้ดส่วนลดของร้าน: ฟังก์ชันล้วน ใช้ทั้งเซิร์ฟเวอร์ (คิดราคาจริง) และหน้าเว็บ (แสดงคำอธิบาย) · เงินเป็นสตางค์

export type DiscountRule = {
  kind: "baht" | "percent";
  /** baht = สตางค์, percent = 1..100 */
  value: number;
  /** ค่าอาหารขั้นต่ำ (สตางค์) */
  min_order: number;
  /** ลดสูงสุด (สตางค์) เฉพาะ percent · null = ไม่จำกัด */
  max_discount: number | null;
};

export type DiscountWindow = {
  active: number | boolean;
  starts_at: number;
  ends_at: number | null;
  total_limit: number | null;
  per_user_limit: number | null;
  audience: "all" | "new";
};

/** รูปแบบโค้ด: อังกฤษ/ตัวเลข 3–16 ตัว เก็บเป็นตัวพิมพ์ใหญ่ */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const c = raw.trim().toUpperCase();
  return /^[A-Z0-9]{3,16}$/.test(c) ? c : null;
}

/** ส่วนลดจริงจากค่าอาหาร (ไม่เกินค่าอาหาร) · 0 = ยังไม่ถึงขั้นต่ำ */
export function discountAmount(rule: DiscountRule, subtotal: number): number {
  if (subtotal <= 0 || subtotal < rule.min_order) return 0;
  let d = rule.kind === "baht" ? rule.value : Math.floor((subtotal * Math.min(100, rule.value)) / 100);
  if (rule.kind === "percent" && rule.max_discount != null) d = Math.min(d, rule.max_discount);
  return Math.max(0, Math.min(d, subtotal));
}

export type DiscountCheck =
  | { ok: true; amount: number }
  | { ok: false; reason: "inactive" | "not_started" | "expired" | "used_up" | "user_limit" | "new_only" | "min_order"; minOrder?: number };

/**
 * ตรวจว่าใช้โค้ดได้ไหม
 * @param used จำนวนครั้งที่ใช้ไปแล้วทั้งหมด
 * @param usedByUser จำนวนครั้งที่ลูกค้าคนนี้ใช้แล้ว
 * @param isNewCustomer ลูกค้ายังไม่เคยมีออเดอร์ที่จ่ายแล้วกับร้านนี้
 */
export function checkDiscount(
  code: DiscountRule & DiscountWindow,
  t: number,
  subtotal: number,
  used: number,
  usedByUser: number,
  isNewCustomer: boolean
): DiscountCheck {
  if (!code.active) return { ok: false, reason: "inactive" };
  if (t < code.starts_at) return { ok: false, reason: "not_started" };
  if (code.ends_at != null && t > code.ends_at) return { ok: false, reason: "expired" };
  if (code.total_limit != null && used >= code.total_limit) return { ok: false, reason: "used_up" };
  if (code.per_user_limit != null && usedByUser >= code.per_user_limit) return { ok: false, reason: "user_limit" };
  if (code.audience === "new" && !isNewCustomer) return { ok: false, reason: "new_only" };
  const amount = discountAmount(code, subtotal);
  if (amount <= 0) return { ok: false, reason: "min_order", minOrder: code.min_order };
  return { ok: true, amount };
}

const baht = (s: number) => `${(s / 100).toLocaleString("th-TH", { maximumFractionDigits: 2 })}฿`;

/** ข้อความภาษาไทยของเหตุผลที่ใช้โค้ดไม่ได้ (เซิร์ฟเวอร์ส่งเป็น error, หน้าเว็บแปลผ่าน ErrorBox) */
export function discountReasonText(r: Exclude<DiscountCheck, { ok: true }>): string {
  switch (r.reason) {
    case "inactive":
      return "โค้ดนี้ปิดใช้งานแล้ว";
    case "not_started":
      return "โค้ดนี้ยังไม่เริ่มใช้";
    case "expired":
      return "โค้ดนี้หมดอายุแล้ว";
    case "used_up":
      return "โค้ดนี้ถูกใช้ครบแล้ว";
    case "user_limit":
      return "คุณใช้โค้ดนี้ครบแล้ว";
    case "new_only":
      return "โค้ดนี้ใช้ได้เฉพาะออเดอร์แรกที่ร้านนี้";
    case "min_order":
      return `ซื้อขั้นต่ำ ${baht(r.minOrder ?? 0)} จึงใช้โค้ดนี้ได้`;
  }
}

/** คำอธิบายสั้นของโค้ด เช่น "ลด 10฿ เมื่อซื้อครบ 80฿" / "ลด 15% สูงสุด 20฿" (ภาษาไทย หน้าเว็บแปลเป็นชิ้น) */
export function describeDiscount(r: DiscountRule): string {
  const head = r.kind === "baht" ? `ลด ${baht(r.value)}` : `ลด ${r.value}%`;
  const cap = r.kind === "percent" && r.max_discount != null ? ` สูงสุด ${baht(r.max_discount)}` : "";
  const min = r.min_order > 0 ? ` เมื่อซื้อครบ ${baht(r.min_order)}` : "";
  return head + cap + min;
}
