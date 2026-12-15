/**
 * ลำดับแบนเนอร์หน้าแรกเมื่อมีหลายร้านพร้อมกัน — ฟังก์ชันล้วน ใช้ฝั่งเว็บลูกค้า
 *
 * ทำไมสุ่มที่เครื่องลูกค้า: /api/banners แคชที่ edge 30 วินาที ทุกคนได้รายการเดียวกัน
 * ถ้าเรียงที่เซิร์ฟเวอร์ ร้านที่จองก่อนจะขึ้นเป็นรูปแรกให้ทุกคนตลอด 7 วัน
 *
 * วิธีเรียง (ทุกครั้งที่เปิดหน้าแรก):
 * 1. น้ำหนักตั้งต้น = Token ที่ร้านจ่ายให้แบนเนอร์นั้น (ตอนนี้ทุกร้านจ่ายเท่ากัน = โอกาสเท่ากัน)
 * 2. ร้านใหม่ (อนุมัติไม่เกิน NEW_SHOP_DAYS วัน) ได้น้ำหนัก × NEW_SHOP_BOOST
 * 3. แบนเนอร์ที่เครื่องนี้เห็นเป็นรูปแรกแล้วครบ REPEAT_LIMIT ครั้งใน 1 ชั่วโมง → น้ำหนัก × REPEAT_PENALTY
 *    (ยังขึ้นอยู่ แค่ไปอยู่ท้าย ๆ ให้ร้านอื่นได้ขึ้นรูปแรกบ้าง)
 * 4. สุ่มเรียงแบบถ่วงน้ำหนัก ไม่ซ้ำ (Efraimidis–Spirakis: key = u^(1/w) เรียงมากไปน้อย)
 *    → โอกาสได้รูปแรก = น้ำหนักร้าน / น้ำหนักรวม
 * 5. กันผูกขาด: น้ำหนักร้านเดียวไม่เกิน MAX_SHARE ของน้ำหนักรวม (มีผลเมื่อมีตั้งแต่ 3 ร้านขึ้นไป)
 *
 * ระยะทาง (เมื่อรู้ตำแหน่งลูกค้า; ไม่รู้ = ใช้ Token อย่างเดียว):
 * - ตัดออก: ร้านที่ลูกค้าสั่งไม่ได้จากตรงนั้น (ดู canServe)
 * - ร้านใกล้ได้น้ำหนักเพิ่มเล็กน้อย: × (1 + NEAR_BOOST × (1 − กม./NEAR_KM)) สูงสุด × 1.2 ที่ 0 กม. ไม่เพิ่มเมื่อเกิน NEAR_KM
 *   (ร้านหลัง มจพ. อยู่ใกล้กันหมด ถ้าให้ระยะมีผลมาก ร้านใกล้หอที่คนสั่งเยอะจะได้ขึ้นแทบตลอด)
 */

export const NEW_SHOP_DAYS = 7;
export const NEW_SHOP_BOOST = 1.25;
export const REPEAT_LIMIT = 3;
export const REPEAT_WINDOW_S = 3600;
export const REPEAT_PENALTY = 0.2;
export const MAX_SHARE = 0.4;

export const NEAR_BOOST = 0.2;
export const NEAR_KM = 2;
/** ระยะที่ยังถือว่าเดินไปรับเอง/ไปกินที่ร้านได้ (กม. ตามถนนโดยประมาณ) */
export const WALK_KM = 3;

/** distance_km: ระยะจากลูกค้าถึงร้าน (null = ไม่รู้ตำแหน่ง) */
export type RotatableBanner = { id: string; weight: number; new_shop?: boolean; distance_km?: number | null };

export type ServeInfo = { methods: { pickup: boolean; delivery: boolean; dinein: boolean }; max_delivery_km: number | null };

/**
 * ลูกค้าที่อยู่ห่าง km สั่งร้านนี้ได้ไหม: ร้านส่งถึง (อยู่ในระยะค่าส่งขั้นสุดท้าย)
 * หรือร้านมีรับเอง/กินที่ร้าน และอยู่ไม่เกิน WALK_KM · ไม่รู้ระยะ = ถือว่าได้
 */
export function canServe(shop: ServeInfo, km: number | null | undefined): boolean {
  if (km == null || !Number.isFinite(km)) return true;
  if (shop.methods.delivery && shop.max_delivery_km != null && km <= shop.max_delivery_km) return true;
  return (shop.methods.pickup || shop.methods.dinein) && km <= WALK_KM;
}

export function nearFactor(km: number | null | undefined): number {
  if (km == null || !Number.isFinite(km) || km < 0) return 1;
  return 1 + NEAR_BOOST * Math.max(0, 1 - km / NEAR_KM);
}

/** เวลา (วินาที) ที่แบนเนอร์แต่ละอันขึ้นเป็นรูปแรกบนเครื่องนี้ */
export type FirstSeenLog = Record<string, number[]>;

/** น้ำหนักสุดท้ายของแต่ละแบนเนอร์ (ก่อนสุ่ม) */
export function bannerWeights<T extends RotatableBanner>(banners: T[], seen: FirstSeenLog, now: number): number[] {
  const raw = banners.map((b) => {
    let w = Number.isFinite(b.weight) && b.weight > 0 ? b.weight : 1;
    if (b.new_shop) w *= NEW_SHOP_BOOST;
    w *= nearFactor(b.distance_km);
    const recent = (seen[b.id] ?? []).filter((at) => at > now - REPEAT_WINDOW_S).length;
    if (recent >= REPEAT_LIMIT) w *= REPEAT_PENALTY;
    return w;
  });
  return capShare(raw, MAX_SHARE);
}

/**
 * ตัดน้ำหนักที่เกินสัดส่วน cap ของน้ำหนักรวม แล้วแจกส่วนที่ตัดให้คนอื่นตามสัดส่วนเดิม (วนจนนิ่ง)
 * ใช้ได้เมื่อ cap × จำนวน ≥ 1 เท่านั้น (เช่น 2 ร้านกับ cap 40% เป็นไปไม่ได้ → คืนค่าเดิม)
 */
export function capShare(weights: number[], cap: number): number[] {
  const n = weights.length;
  if (n === 0 || cap * n < 1) return weights.slice();
  const w = weights.slice();
  const fixed = new Array<boolean>(n).fill(false);
  for (let round = 0; round < n; round++) {
    const total = w.reduce((a, b) => a + b, 0);
    const over = w.findIndex((x, i) => !fixed[i] && x > cap * total + 1e-9);
    if (over < 0) break;
    // ร้านที่เกิน: ตรึงไว้ที่ cap ของผลรวมสุดท้าย → x = cap/(1-cap) × (ผลรวมคนที่ไม่ถูกตรึง)
    const fixedShare = fixed.reduce((a, f) => a + (f ? cap : 0), 0);
    fixed[over] = true;
    const freeSum = w.reduce((a, x, i) => a + (fixed[i] ? 0 : x), 0);
    const restShare = 1 - fixedShare - cap;
    if (restShare <= 0 || freeSum <= 0) break;
    const unit = freeSum / restShare; // ผลรวมใหม่ทั้งหมด
    for (let i = 0; i < n; i++) if (fixed[i]) w[i] = cap * unit;
  }
  return w;
}

/** สุ่มเรียงแบบถ่วงน้ำหนัก ไม่ซ้ำ · rand รับรายการเข้าไปด้วย เพื่อให้ผลสุ่มของแต่ละร้านคงที่ตลอดการเปิดหน้าได้ */
export function weightedOrder<T>(items: T[], weights: number[], rand: (item: T) => number = Math.random): T[] {
  return items
    .map((item, i) => {
      const u = Math.min(Math.max(rand(item), 1e-12), 1);
      return { item, key: Math.log(u) / Math.max(weights[i], 1e-9) };
    })
    .sort((a, b) => b.key - a.key)
    .map((x) => x.item);
}

export function orderBanners<T extends RotatableBanner>(banners: T[], seen: FirstSeenLog, now: number, rand: (b: T) => number = Math.random): T[] {
  if (banners.length < 2) return banners.slice();
  return weightedOrder(banners, bannerWeights(banners, seen, now), rand);
}

/** บันทึกว่าแบนเนอร์นี้ขึ้นเป็นรูปแรก (ตัดของเก่ากว่า 1 ชั่วโมงทิ้ง) */
export function noteFirstSeen(seen: FirstSeenLog, id: string, now: number): FirstSeenLog {
  const out: FirstSeenLog = {};
  for (const [k, list] of Object.entries(seen)) {
    const keep = list.filter((at) => at > now - REPEAT_WINDOW_S);
    if (keep.length) out[k] = keep;
  }
  out[id] = [...(out[id] ?? []), now].slice(-REPEAT_LIMIT * 2);
  return out;
}

/** นับยอดแสดงได้ไหม: เครื่องเดียวกันนับแบนเนอร์เดิมไม่เกิน 1 ครั้งต่อ VIEW_GAP_S */
export const VIEW_GAP_S = 30 * 60;
export function viewsToCount(shown: string[], lastCounted: Record<string, number>, now: number): string[] {
  return [...new Set(shown)].filter((id) => !(lastCounted[id] > now - VIEW_GAP_S));
}

// ---------- คิดต่อครั้งที่แสดง (ผู้ใช้เลือก 15 ธ.ค. 2026: 10 Token ต่อการแสดง 150 ครั้ง งบขั้นต่ำวันละ 40) ----------

/**
 * สัดส่วนคนเข้าแต่ละชั่วโมง (เวลาไทย 0–23) โดยประมาณ: เที่ยงกับเย็นคนเยอะ ดึกน้อย
 * ใช้กระจายงบต่อวันให้ใช้ไปตามคนเข้า ไม่หมดตั้งแต่เช้า (ยังไม่มีข้อมูลจริง ปรับได้ภายหลัง)
 */
export const HOURLY_TRAFFIC = [0.3, 0.2, 0.1, 0.1, 0.1, 0.2, 0.5, 1, 1.2, 1, 1.5, 3, 3, 2, 1.2, 1.2, 1.5, 2.5, 3, 2.5, 2, 1.5, 1, 0.6];
const TRAFFIC_TOTAL = HOURLY_TRAFFIC.reduce((a, b) => a + b, 0);

/** สัดส่วนของวันที่ "ควร" ใช้งบไปแล้ว ณ ชั่วโมงไทย h (0–24 มีทศนิยม) */
export function paceTarget(h: number): number {
  const hh = Math.min(24, Math.max(0, h));
  const full = Math.floor(hh);
  let sum = 0;
  for (let i = 0; i < full && i < 24; i++) sum += HOURLY_TRAFFIC[i];
  if (full < 24) sum += HOURLY_TRAFFIC[full] * (hh - full);
  return sum / TRAFFIC_TOTAL;
}

/** ชั่วโมงไทยแบบมีทศนิยมของเวลา t (วินาที) */
export const bkkHour = (t: number) => ((((t + 7 * 3600) % 86400) + 86400) % 86400) / 3600;

/**
 * น้ำหนักแบนเนอร์คิดต่อครั้งที่แสดง: งบต่อวัน × ตัวคูณกระจายงบ
 * ใช้เร็วกว่าแผน → ลดโอกาส (ต่ำสุด × 0.2) · ช้ากว่าแผน → เพิ่ม (สูงสุด × 1.5) · งบวันนี้หมด → 0 (ไม่ขึ้น)
 */
export function paceWeight(dailyBudget: number, spentToday: number, hour: number): number {
  if (dailyBudget <= 0 || spentToday >= dailyBudget) return 0;
  const ahead = spentToday / dailyBudget - paceTarget(hour);
  return dailyBudget * Math.min(1.5, Math.max(0.2, 1 - 3 * ahead));
}

/** Token ที่ต้องจ่ายสะสมสำหรับยอดแสดงที่คิดเงิน (ปัดลง: จ่ายครบทุก ๆ views/tokens ครั้ง) */
export const viewCost = (billedViews: number, tokens: number, views: number) => (views > 0 ? Math.floor((billedViews * tokens) / views) : 0);
