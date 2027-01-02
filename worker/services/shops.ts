import type { Context } from "hono";
import type { AppEnv, Env, Shop } from "../types.ts";
import { takeShopRow } from "./shop-context.ts";
import { effectiveQueueMinutes } from "../../shared/queue.ts";
import { parseDeliveryConfig } from "../lib/delivery-fee.ts";
import { isShopOpen, parseHours } from "../../shared/hours.ts";
import { now } from "./auth.ts";
import { unseal } from "../lib/vault.ts";
import { busyState, withBusy } from "../../shared/busy.ts";
import { closureNotice, parseClosures, partNotice } from "../../shared/closures.ts";

/** key ในฐานข้อมูล → URL รูป: เก็บใน D1/R2 ("images/…") หรือไฟล์ static ของเว็บ ("/demo-photos/…") */
export const imageUrl = (key: string | null | undefined) => (!key ? null : key.startsWith("/") ? key : `/api/img/${key}`);

/** ข้อมูลร้านที่ลูกค้าเห็นได้ (ไม่มีข้อมูลส่วนตัวของเจ้าของ) */
export function publicShop(raw: Shop) {
  const t = now();
  // โหมดยุ่ง: เวลาทำรวมเวลาที่บวก · พักร้านส่ง = ปิดวิธีร้านส่งชั่วคราว
  const s = withBusy(raw, t);
  const busy = busyState(raw, t);
  return {
    id: s.id,
    image_url: imageUrl(s.image_key),
    name: s.name,
    cuisine: s.cuisine ?? null,
    description: s.description,
    lat: s.lat,
    lng: s.lng,
    is_open: isShopOpen(s, now()),
    hours: parseHours(s.hours ?? null),
    rating: s.rating_count ? Math.round(((s.rating_sum ?? 0) / s.rating_count) * 10) / 10 : null,
    rating_count: s.rating_count ?? 0,
    methods: {
      pickup: Boolean(s.accept_pickup),
      delivery: Boolean(s.accept_delivery),
      dinein: Boolean(s.accept_dinein),
    },
    delivery: parseDeliveryConfig(s.delivery_config),
    prep_minutes: s.prep_minutes,
    queue_minutes: effectiveQueueMinutes(s),
    pickup_slots: Boolean(s.accept_pickup) && (s.slot_capacity ?? 0) > 0,
    payshop: payshopMethods(s),
    busy: { extra_min: busy.extra_min, delivery_paused_until: busy.delivery_paused_until, delivery_offered: Boolean(raw.accept_delivery) },
    /** หยุดวันนี้ หรือวันหยุดที่จะถึงภายใน 7 วัน: {from,to,note,now,reopen} */
    closure: closureNotice(parseClosures(s.closures ?? null), t),
    /** หยุดบางช่วงหรืองดบางบริการ (แอปรุ่นเก่าไม่รู้จัก ข้ามไป) */
    closure_part: partNotice(parseClosures(s.closures ?? null), t),
  };
}

/** จ่ายตรงกับร้าน (เป๋าตัง/สิทธิรัฐ): วิธีรับที่ใช้ได้ หรือ null ถ้าร้านไม่ได้เปิด/ยังไม่ใส่รูป QR · ร้านส่งปิดไว้ก่อนเสมอ */
export function payshopMethods(s: Shop) {
  if (!s.payshop_enabled || !s.payshop_qr_key) return null;
  const pickup = Boolean(s.payshop_pickup) && Boolean(s.accept_pickup);
  const dinein = Boolean(s.payshop_dinein) && Boolean(s.accept_dinein);
  return pickup || dinein ? { pickup, dinein } : null;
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
export async function shopOfOwner(env: Env, userId: string) {
  const s = await env.DB.prepare("SELECT * FROM shops WHERE owner_id = ? ORDER BY created_at LIMIT 1").bind(userId).first<Shop>();
  return s ? openShop(env, s) : null;
}

/** ร้านของผู้ขอ: ใช้แถวที่โหลดมาพร้อม session ก่อน (ครั้งแรกของคำขอ) */
export async function ownShopOf(c: Context<AppEnv>) {
  const row = takeShopRow(c, "owner");
  return row ? openShop(c.env, row) : shopOfOwner(c.env, c.var.user!.id);
}

/** ถอดรหัสพร้อมเพย์ของร้าน (เก็บแบบเข้ารหัส) — ใช้เฉพาะตอนต้องสร้าง QR หรือร้านดูข้อมูลตัวเอง */
export async function openShop(env: Env, s: Shop): Promise<Shop> {
  const [pp, account] = await Promise.all([unseal(env, s.promptpay_id), s.bank_account ? unseal(env, s.bank_account) : null]);
  return { ...s, promptpay_id: pp ?? "", bank_account: account };
}
