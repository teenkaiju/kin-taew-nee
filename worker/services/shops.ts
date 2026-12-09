import type { Env, Shop } from "../types.ts";
import { parseDeliveryConfig } from "../lib/delivery-fee.ts";

/** key ในฐานข้อมูล → URL รูป: เก็บใน D1/R2 ("images/…") หรือไฟล์ static ของเว็บ ("/demo-photos/…") */
export const imageUrl = (key: string | null | undefined) => (!key ? null : key.startsWith("/") ? key : `/api/img/${key}`);

/** ข้อมูลร้านที่ลูกค้าเห็นได้ (ไม่มีข้อมูลส่วนตัวของเจ้าของ) */
export function publicShop(s: Shop) {
  return {
    id: s.id,
    image_url: imageUrl(s.image_key),
    name: s.name,
    cuisine: s.cuisine ?? null,
    description: s.description,
    lat: s.lat,
    lng: s.lng,
    is_open: Boolean(s.is_open),
    methods: {
      pickup: Boolean(s.accept_pickup),
      delivery: Boolean(s.accept_delivery),
      dinein: Boolean(s.accept_dinein),
    },
    delivery: parseDeliveryConfig(s.delivery_config),
    prep_minutes: s.prep_minutes,
  };
}

/** ประโยคสรุปค่าส่ง เช่น "ส่ง 10฿ ใน 1 กม. · 15฿ ถึง 3 กม. · ครบ 100฿ ส่งฟรี" */
export function deliverySummary(configRaw: string): string {
  const c = parseDeliveryConfig(configRaw);
  if (!c.fee_tiers.length) return "";
  const baht = (s: number) => `${(s / 100).toLocaleString("th-TH")}฿`;
  const parts = c.fee_tiers.map((t, i) => (i === 0 ? `ส่ง ${baht(t.fee)} ใน ${t.up_to_km} กม.` : `${baht(t.fee)} ถึง ${t.up_to_km} กม.`));
  for (const r of c.rules) {
    if (r.type === "free_over") parts.push(`ครบ ${baht(r.min_subtotal)} ส่งฟรี`);
    else parts.push(`ครบ ${baht(r.min_subtotal)} ลดค่าส่ง ${baht(r.discount)}`);
  }
  if (c.min_order > 0) parts.push(`ขั้นต่ำ ${baht(c.min_order)}`);
  return parts.join(" · ");
}

/** ร้านของผู้ใช้ (1 คน 1 ร้าน) */
export function shopOfOwner(env: Env, userId: string) {
  return env.DB.prepare("SELECT * FROM shops WHERE owner_id = ? ORDER BY created_at LIMIT 1").bind(userId).first<Shop>();
}
