// ค่าส่งตามเงื่อนไขที่ร้านตั้ง (เงินเป็นสตางค์ ระยะเป็นกม.)

export type DeliveryConfig = {
  min_order: number; // สตางค์
  fee_tiers: { up_to_km: number; fee: number }[];
  rules: (
    | { type: "free_over"; min_subtotal: number }
    | { type: "discount_over"; min_subtotal: number; discount: number }
  )[];
};

export type FeeResult =
  | { ok: true; fee: number; baseFee: number; nextFreeAt: number | null }
  | { ok: false; reason: "below_min_order" | "too_far" | "no_tiers"; minOrder?: number; maxKm?: number };

export function parseDeliveryConfig(raw: string | null | undefined): DeliveryConfig {
  try {
    const c = JSON.parse(raw ?? "{}");
    return {
      min_order: Math.max(0, Number(c.min_order) || 0),
      fee_tiers: Array.isArray(c.fee_tiers)
        ? c.fee_tiers
            .map((t: any) => ({ up_to_km: Number(t.up_to_km), fee: Math.max(0, Math.round(Number(t.fee))) }))
            .filter((t: any) => t.up_to_km > 0 && Number.isFinite(t.fee))
            .sort((a: any, b: any) => a.up_to_km - b.up_to_km)
        : [],
      rules: Array.isArray(c.rules)
        ? c.rules.filter((r: any) => (r.type === "free_over" || r.type === "discount_over") && Number(r.min_subtotal) > 0)
        : [],
    };
  } catch {
    return { min_order: 0, fee_tiers: [], rules: [] };
  }
}

export function computeDeliveryFee(cfg: DeliveryConfig, subtotal: number, distanceKm: number): FeeResult {
  if (cfg.fee_tiers.length === 0) return { ok: false, reason: "no_tiers" };
  if (subtotal < cfg.min_order) return { ok: false, reason: "below_min_order", minOrder: cfg.min_order };
  const tier = cfg.fee_tiers.find((t) => distanceKm <= t.up_to_km);
  if (!tier) return { ok: false, reason: "too_far", maxKm: cfg.fee_tiers[cfg.fee_tiers.length - 1].up_to_km };
  const baseFee = tier.fee;
  // เข้าหลายเงื่อนไข ใช้ตัวที่ถูกที่สุดตัวเดียว ไม่ลดซ้อน
  let fee = baseFee;
  for (const r of cfg.rules) {
    if (subtotal < r.min_subtotal) continue;
    const candidate = r.type === "free_over" ? 0 : Math.max(0, baseFee - Number(r.discount || 0));
    fee = Math.min(fee, candidate);
  }
  const freeRules = cfg.rules.filter((r) => r.type === "free_over" && r.min_subtotal > subtotal);
  const nextFreeAt = fee > 0 && freeRules.length ? Math.min(...freeRules.map((r) => r.min_subtotal)) : null;
  return { ok: true, fee, baseFee, nextFreeAt };
}

/** ระยะเส้นตรง (กม.) × ตัวคูณประมาณระยะถนน */
export function roadDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number, factor = 1.3): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a)) * factor;
}
