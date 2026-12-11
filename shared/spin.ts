/**
 * วงล้อสุ่มร้าน/สุ่มเมนู (หน้า /spin) — ฟังก์ชันล้วน ไม่แตะ DB ทดสอบได้
 * กรอง → เลือกผู้เข้ารอบไม่เกิน 8 ช่อง → สุ่มช่องที่ชนะ → คำนวณมุมหมุนให้หยุดตรงช่องนั้น
 */

export type SpinMethod = "all" | "pickup" | "delivery" | "dinein";

/** งบต่อเมนู (สตางค์) · 0 = ไม่จำกัด */
export const SPIN_BUDGETS = [0, 4000, 5000, 6000, 8000] as const;

/** จำนวนช่องบนวงล้อสูงสุด */
export const SPIN_SLOTS = 8;

export type SpinShop = {
  id: string;
  is_open: boolean;
  methods: { pickup: boolean; delivery: boolean; dinein: boolean };
};

export type SpinMenu = {
  id: string;
  shop_id: string;
  price: number; // สตางค์
};

export type SpinFilter = {
  openOnly: boolean;
  budget: number; // สตางค์ · 0 = ไม่จำกัด
  method: SpinMethod;
};

/** ร้านที่ผ่านตัวกรอง (งบ = ร้านต้องมีเมนูที่พร้อมขายราคาไม่เกินงบอย่างน้อย 1 รายการ) */
export function spinShops<S extends SpinShop>(shops: S[], menus: SpinMenu[], f: SpinFilter, skip: ReadonlySet<string> = new Set()): S[] {
  const cheap = f.budget ? new Set(menus.filter((m) => m.price <= f.budget).map((m) => m.shop_id)) : null;
  return shops.filter((s) => !skip.has(s.id) && (!f.openOnly || s.is_open) && (f.method === "all" || s.methods[f.method]) && (!cheap || cheap.has(s.id)));
}

/** เมนูที่ผ่านตัวกรอง (ใช้ตัวกรองร้านเดียวกัน + ราคาไม่เกินงบ) */
export function spinMenus<M extends SpinMenu>(menus: M[], shops: SpinShop[], f: SpinFilter, skip: ReadonlySet<string> = new Set()): M[] {
  const ok = new Set(spinShops(shops, [], { ...f, budget: 0 }).map((s) => s.id));
  return menus.filter((m) => !skip.has(m.id) && ok.has(m.shop_id) && (!f.budget || m.price <= f.budget));
}

/** เลือกผู้เข้ารอบลงวงล้อไม่เกิน SPIN_SLOTS ช่อง แบบสุ่มไม่ซ้ำ (rand คืน 0 ≤ x < 1) */
export function pickSlots<T>(items: T[], rand: () => number = Math.random, n = SPIN_SLOTS): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

/**
 * มุมหมุนใหม่ (องศา สะสมต่อจากเดิม) ให้ตัวชี้ด้านบนหยุดที่กลางช่อง index (ช่อง 0 เริ่มที่ 12 นาฬิกา เรียงตามเข็ม)
 * หมุนเพิ่มอย่างน้อย turns รอบ · jitter = เลื่อนจากกลางช่องได้ไม่เกิน ±35% ของความกว้างช่อง (ดูเป็นธรรมชาติ)
 */
export function spinTarget(current: number, index: number, count: number, rand: () => number = Math.random, turns = 5): number {
  const slice = 360 / count;
  const jitter = (rand() * 2 - 1) * slice * 0.35;
  // ตัวชี้อยู่ที่ 0° → ต้องหมุนวงล้อให้มุมกลางช่องมาอยู่ที่ 0° = หมุนไป -(กลางช่อง)
  const want = (((-(index + 0.5) * slice + jitter) % 360) + 360) % 360;
  const now = ((current % 360) + 360) % 360;
  let delta = want - now;
  if (delta < 0) delta += 360;
  return current + turns * 360 + delta;
}

/** ช่องที่ตัวชี้ด้านบนชี้อยู่ เมื่อวงล้อหมุนไป rotation องศา */
export function slotAt(rotation: number, count: number): number {
  const slice = 360 / count;
  const r = (((-rotation % 360) + 360) % 360) / slice;
  return Math.floor(r) % count;
}

/** จำนวนการ์ดคว่ำที่แจกต่อรอบ (หน้า /spin แบบเปิดการ์ด) */
export const SPIN_CARDS = 3;

type Vec = { x: number; y: number; z: number };
/** เขย่าหรือไม่: แรงเปลี่ยนระหว่างสองค่าจากเซนเซอร์ (m/s²) เกินเกณฑ์ */
export function isShake(prev: Vec, cur: Vec, threshold = 18): boolean {
  return Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z) > threshold;
}
