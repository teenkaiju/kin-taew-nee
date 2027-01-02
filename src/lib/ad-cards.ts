/** การ์ดโฆษณาในรายการร้านและผลค้นหา */
import { canServe } from "@shared/banner-rotation.ts";
import { readJson, writeJson } from "@/lib/json-store.ts";
import type { FoodFound } from "@/lib/food-search.ts";
import type { LatLng } from "@shared/geo.ts";
import { distanceTo } from "@/lib/location.ts";
import type { ShopSummary } from "@/features/customer/components/ShopCard.tsx";

/** สั่งได้จากตรงที่ลูกค้าอยู่ (ไม่รู้ตำแหน่ง = ถือว่าได้) */
export function canReach(s: ShopSummary, loc: LatLng | null) {
  const d = distanceTo(loc, s);
  const tiers = s.delivery?.fee_tiers ?? [];
  return canServe({ methods: s.methods, max_delivery_km: tiers.length ? Math.max(...tiers.map((x) => x.up_to_km)) : null }, d ? d.m / 1000 : null);
}

/** ร้านโฆษณาเหนือผลค้นหา ตามที่เซิร์ฟเวอร์เลือก · ร้านปิดหรือส่งไม่ถึง = ไม่ขึ้น */
export const adsFor = (found: FoodFound, shops: ShopSummary[], loc: LatLng | null) =>
  found.ads.flatMap((a) => shops.filter((s) => s.id === a.shop_id && s.is_open && canReach(s, loc)));

/** การ์ดโฆษณาที่ขึ้นหน้าแรก: นับคนเห็นวันละครั้งต่อร้าน (ไม่คิดเงิน) */
const SEEN_CARDS = "ktn_ad_seen";
export function seeAdCards(ids: string[]) {
  const day = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const seen = readJson<{ day: string; ids: string[] }>(SEEN_CARDS, { day, ids: [] });
  const old = seen.day === day ? seen.ids : [];
  const fresh = ids.filter((id) => !old.includes(id));
  if (!fresh.length) return;
  writeJson(SEEN_CARDS, { day, ids: [...old, ...fresh] });
  fetch("/api/ads/card-views", {
    method: "POST",
    keepalive: true,
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ shops: fresh }),
  }).catch(() => {});
}

/** กดการ์ดโฆษณา: บันทึกยอดกดให้ร้านเห็น (ไม่คิดเงิน ไม่รอผล ไม่ขวางการเปิดร้าน) */
export function trackAdClick(shopId: string) {
  fetch("/api/ads/click", {
    method: "POST",
    keepalive: true,
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ shopId }),
  }).catch(() => {});
}
