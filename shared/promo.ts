// โปรโมชันของร้าน: ฟังก์ชันล้วน ใช้ทั้งเซิร์ฟเวอร์ (คิดราคาจริง) และหน้าเว็บ (แสดงราคาโปร) · เงินเป็นสตางค์
// ลำดับคิดราคา: ชุดคอมโบ (ราคาชุด) → ลดราคาเมนู / ซื้อ 1 แถม 1 (เมนูละโปรเดียว เอาที่ลดมากกว่า) → ซื้อครบลด (1 โปร) → โค้ดส่วนลด
import { bkkClock } from "./hours.ts";

export type PromoKind = "combo" | "item" | "spend" | "bogo";

/** ช่วงเวลา: null = ทุกวันตลอดเวลาเปิดร้าน · days = วันในสัปดาห์ (0 = อาทิตย์) · from/to = นาทีจากเที่ยงคืน เวลาไทย */
export type PromoSchedule = { days: number[]; from: number; to: number } | null;

export type ComboConfig = { items: { id: string; qty: number }[]; price: number };
export type ItemConfig = { item_ids: string[]; mode: "baht" | "percent"; value: number; max: number | null };
export type SpendConfig = { min: number; mode: "baht" | "percent" | "free_delivery"; value: number; max: number | null };
export type BogoConfig = { item_id: string };

export type Promo = {
  id: string;
  name: string;
  kind: PromoKind;
  active: number | boolean;
  starts_at: number;
  ends_at: number | null;
  schedule: PromoSchedule;
  config: ComboConfig | ItemConfig | SpendConfig | BogoConfig;
};

/** รหัสในตะกร้าของชุดคอมโบ (ใช้แทน id เมนู) */
export const COMBO_PREFIX = "combo:";
export const comboKey = (promoId: string) => COMBO_PREFIX + promoId;
export const comboIdOf = (lineId: string) => (lineId.startsWith(COMBO_PREFIX) ? lineId.slice(COMBO_PREFIX.length) : null);

const int = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/** อ่าน/ตรวจช่วงเวลาจาก DB หรือคำขอ · ข้อมูลผิด = null (ทุกเวลา) เฉพาะตอนอ่าน DB */
export function parseSchedule(raw: unknown): PromoSchedule | "invalid" {
  let v: any = raw;
  if (raw == null || raw === "") return null;
  if (typeof raw === "string") {
    try {
      v = JSON.parse(raw);
    } catch {
      return "invalid";
    }
  }
  if (v == null) return null;
  if (typeof v !== "object" || !Array.isArray(v.days)) return "invalid";
  const days: number[] = [...new Set<number>((v.days as unknown[]).map((d) => int(d, 0, 6)).filter((d): d is number => d != null))].sort((a, b) => a - b);
  const from = int(v.from, 0, 1439);
  const to = int(v.to, 1, 1440);
  if (!days.length || from == null || to == null || from >= to) return "invalid";
  return { days, from, to };
}

/** ตรวจการตั้งค่าของโปรแต่ละแบบ · คืนข้อความผิดภาษาไทย หรือค่าที่ทำให้ถูกรูปแบบแล้ว */
export function parseConfig(kind: PromoKind, raw: any): { error: string } | { config: Promo["config"] } {
  const c = raw && typeof raw === "object" ? raw : {};
  if (kind === "combo") {
    const items = (Array.isArray(c.items) ? c.items : [])
      .map((x: any) => ({ id: typeof x?.id === "string" ? x.id : "", qty: int(x?.qty, 1, 10) ?? 0 }))
      .filter((x: { id: string; qty: number }) => x.id && x.qty > 0)
      .slice(0, 8);
    const ids = new Set(items.map((x: { id: string }) => x.id));
    if (ids.size !== items.length) return { error: "เมนูในชุดซ้ำกัน" };
    const count = items.reduce((s: number, x: { qty: number }) => s + x.qty, 0);
    if (count < 2) return { error: "ชุดคอมโบต้องมีอย่างน้อย 2 ชิ้น" };
    const price = int(c.price, 100, 10_000_00);
    if (price == null) return { error: "ใส่ราคาชุด 1–10,000 บาท" };
    return { config: { items, price } };
  }
  if (kind === "item") {
    const item_ids = [...new Set((Array.isArray(c.item_ids) ? c.item_ids : []).filter((x: unknown) => typeof x === "string"))].slice(0, 50) as string[];
    if (!item_ids.length) return { error: "เลือกเมนูที่ลดราคาอย่างน้อย 1 เมนู" };
    const mode = c.mode === "percent" ? "percent" : "baht";
    const value = mode === "percent" ? int(c.value, 1, 90) : int(c.value, 100, 10_000_00);
    if (value == null) return { error: mode === "percent" ? "ลดได้ 1–90%" : "ใส่ส่วนลดอย่างน้อย 1 บาท" };
    const max = mode === "percent" && c.max != null && c.max !== "" ? int(c.max, 100, 10_000_00) : null;
    return { config: { item_ids, mode, value, max } };
  }
  if (kind === "spend") {
    const min = int(c.min, 100, 100_000_00);
    if (min == null) return { error: "ใส่ยอดซื้อขั้นต่ำอย่างน้อย 1 บาท" };
    const mode = c.mode === "percent" ? "percent" : c.mode === "free_delivery" ? "free_delivery" : "baht";
    if (mode === "free_delivery") return { config: { min, mode, value: 0, max: null } };
    const value = mode === "percent" ? int(c.value, 1, 90) : int(c.value, 100, 10_000_00);
    if (value == null) return { error: mode === "percent" ? "ลดได้ 1–90%" : "ใส่ส่วนลดอย่างน้อย 1 บาท" };
    if (mode === "baht" && value >= min) return { error: "ส่วนลดต้องน้อยกว่ายอดซื้อขั้นต่ำ" };
    const max = mode === "percent" && c.max != null && c.max !== "" ? int(c.max, 100, 10_000_00) : null;
    return { config: { min, mode, value, max } };
  }
  if (kind === "bogo") {
    if (typeof c.item_id !== "string" || !c.item_id) return { error: "เลือกเมนูที่ซื้อ 1 แถม 1" };
    return { config: { item_id: c.item_id } };
  }
  return { error: "ประเภทโปรไม่ถูกต้อง" };
}

/** โปรใช้ได้ ณ เวลานี้ไหม (เปิดใช้ อยู่ในช่วงวันที่ และอยู่ในวัน/เวลาที่ตั้ง) */
export function promoLive(p: Pick<Promo, "active" | "starts_at" | "ends_at" | "schedule">, t: number): boolean {
  if (!p.active || t < p.starts_at) return false;
  if (p.ends_at != null && t > p.ends_at) return false;
  if (!p.schedule) return true;
  const { day, minute } = bkkClock(t);
  return p.schedule.days.includes(day) && minute >= p.schedule.from && minute < p.schedule.to;
}

/** ส่วนลดต่อชิ้นของ "ลดราคาเมนู" จากราคาตั้งต้นของเมนู (ไม่รวมตัวเลือกเสริม) */
export function itemUnitSaving(cfg: ItemConfig, base: number): number {
  let d = cfg.mode === "baht" ? cfg.value : Math.floor((base * cfg.value) / 100);
  if (cfg.mode === "percent" && cfg.max != null) d = Math.min(d, cfg.max);
  return Math.max(0, Math.min(d, base));
}

/** ส่วนลดของ "ซื้อครบลด" จากค่าอาหารหลังหักโปรเมนู · free_delivery = 0 (คิดที่ค่าส่ง) */
export function spendSaving(cfg: SpendConfig, food: number): number {
  if (food < cfg.min || cfg.mode === "free_delivery") return 0;
  let d = cfg.mode === "baht" ? cfg.value : Math.floor((food * cfg.value) / 100);
  if (cfg.mode === "percent" && cfg.max != null) d = Math.min(d, cfg.max);
  return Math.max(0, Math.min(d, food));
}

/** บรรทัดในตะกร้าที่ใช้คิดโปร: id = id เมนู (คอมโบไม่ต้องส่งมา) · base = ราคาตั้งต้นของเมนู */
export type PromoLine = { id: string; base: number; qty: number };

export type PromoResult = {
  /** ส่วนลดจากโปรเมนูและซื้อ 1 แถม 1 */
  itemSaving: number;
  /** ส่วนลดจากซื้อครบลด */
  spendSaving: number;
  /** ส่งฟรีจากซื้อครบ (ยังไม่หักค่าส่ง ให้คนเรียกตั้งค่าส่งเป็น 0 เอง) */
  freeDelivery: boolean;
  /** ชื่อโปรที่ใช้ (แสดงในตะกร้า/ออเดอร์) */
  /** amount = ส่วนลดที่หักจากค่าอาหาร (ส่งฟรีเป็น 0 เพราะไปหักที่ค่าส่งแทน) */
  applied: { id: string; name: string; amount: number }[];
};

/**
 * คิดส่วนลดจากโปรที่ใช้ได้ตอนนี้
 * @param live โปรที่ promoLive แล้ว (ไม่รวมคอมโบ — คอมโบคิดเป็นราคาบรรทัด)
 * @param food ค่าอาหารรวมทั้งตะกร้า (รวมคอมโบและตัวเลือกเสริม) ก่อนหักโปร
 * @param deliveryFee ค่าส่งปกติ ใช้เทียบว่าส่งฟรีคุ้มกว่าลดเงินไหม (0 = ไม่ใช่ร้านส่ง)
 */
export function applyPromos(live: Promo[], lines: PromoLine[], food: number, deliveryFee: number): PromoResult {
  const applied: PromoResult["applied"] = [];
  const qtyById = new Map<string, { base: number; qty: number }>();
  for (const l of lines) {
    const cur = qtyById.get(l.id);
    qtyById.set(l.id, { base: l.base, qty: (cur?.qty ?? 0) + l.qty });
  }
  // เมนูละโปรเดียว: เทียบทุกโปรเมนู/แถม แล้วเลือกที่ลดมากที่สุด (เท่ากัน = โปรที่มาก่อน)
  const best = new Map<string, { promo: Promo; amount: number }>();
  for (const p of live) {
    if (p.kind === "item") {
      const cfg = p.config as ItemConfig;
      for (const id of cfg.item_ids) {
        const l = qtyById.get(id);
        if (!l) continue;
        const amount = itemUnitSaving(cfg, l.base) * l.qty;
        if (amount > (best.get(id)?.amount ?? 0)) best.set(id, { promo: p, amount });
      }
    } else if (p.kind === "bogo") {
      const id = (p.config as BogoConfig).item_id;
      const l = qtyById.get(id);
      if (!l) continue;
      const amount = Math.floor(l.qty / 2) * l.base;
      if (amount > (best.get(id)?.amount ?? 0)) best.set(id, { promo: p, amount });
    }
  }
  let itemSaving = 0;
  for (const { promo, amount } of best.values()) {
    itemSaving += amount;
    const a = applied.find((x) => x.id === promo.id);
    if (a) a.amount += amount;
    else applied.push({ id: promo.id, name: promo.name, amount });
  }
  itemSaving = Math.min(itemSaving, food);

  // ซื้อครบลด: ใช้ได้ 1 โปร เลือกที่คุ้มที่สุด (ส่งฟรีมีค่าเท่าค่าส่ง)
  const after = food - itemSaving;
  let pick: { promo: Promo; amount: number; free: boolean } | null = null;
  for (const p of live) {
    if (p.kind !== "spend") continue;
    const cfg = p.config as SpendConfig;
    if (after < cfg.min) continue;
    const free = cfg.mode === "free_delivery";
    if (free && deliveryFee <= 0) continue;
    const value = free ? deliveryFee : spendSaving(cfg, after);
    if (value > 0 && value > (pick ? (pick.free ? deliveryFee : pick.amount) : 0)) pick = { promo: p, amount: free ? 0 : value, free };
  }
  if (pick) applied.push({ id: pick.promo.id, name: pick.promo.name, amount: pick.amount });
  return { itemSaving, spendSaving: pick?.amount ?? 0, freeDelivery: !!pick?.free, applied };
}

const baht = (s: number) => `${(s / 100).toLocaleString("th-TH", { maximumFractionDigits: 2 })}฿`;
const DAY_SHORT = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** ข้อความช่วงเวลา เช่น "ทุกวัน" / "จ–ศ 14:00–16:00" (ภาษาไทย หน้าเว็บแปลเป็นชิ้น) */
export function scheduleText(s: PromoSchedule): string {
  if (!s) return "ทุกวัน";
  const d = s.days;
  const run = d.length > 1 && d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  const days = d.length === 7 ? "ทุกวัน" : run ? `${DAY_SHORT[d[0]]}–${DAY_SHORT[d[d.length - 1]]}` : d.map((x) => DAY_SHORT[x]).join(" ");
  return `${days} ${hhmm(s.from)}–${hhmm(s.to)}`;
}

/** คำอธิบายสั้นของโปร (ไม่รวมคอมโบ ซึ่งหน้าเว็บแสดงรายการเมนูเอง) */
export function describePromo(p: Pick<Promo, "kind" | "config">, itemName?: (id: string) => string | undefined): string {
  if (p.kind === "item") {
    const c = p.config as ItemConfig;
    const names = c.item_ids.map((id) => itemName?.(id)).filter(Boolean);
    const what = names.length ? (names.length > 2 ? `${names.slice(0, 2).join(", ")} และอีก ${names.length - 2} เมนู` : names.join(", ")) : "เมนูที่ร่วมรายการ";
    const off = c.mode === "baht" ? `ลด ${baht(c.value)}` : `ลด ${c.value}%${c.max != null ? ` สูงสุด ${baht(c.max)}` : ""}`;
    return `${what} ${off}`;
  }
  if (p.kind === "spend") {
    const c = p.config as SpendConfig;
    if (c.mode === "free_delivery") return `ซื้อครบ ${baht(c.min)} ส่งฟรี`;
    const off = c.mode === "baht" ? baht(c.value) : `${c.value}%${c.max != null ? ` สูงสุด ${baht(c.max)}` : ""}`;
    return `ซื้อครบ ${baht(c.min)} ลด ${off}`;
  }
  if (p.kind === "bogo") {
    const c = p.config as BogoConfig;
    return `ซื้อ 1 แถม 1 ${itemName?.(c.item_id) ?? ""}`.trim();
  }
  const c = p.config as ComboConfig;
  return `ชุด ${c.items.length} เมนู ${baht(c.price)}`;
}
