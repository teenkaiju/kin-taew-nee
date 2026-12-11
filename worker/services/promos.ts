/** โปรโมชันของร้าน: อ่านจาก DB, หาโปรที่ใช้ได้ตอนนี้, ข้อมูลที่ลูกค้าเห็น */
import type { AppEnv } from "../types.ts";
import {
  describePromo,
  itemUnitSaving,
  parseSchedule,
  promoLive,
  type BogoConfig,
  type ComboConfig,
  type ItemConfig,
  type Promo,
  type PromoKind,
} from "../../shared/promo.ts";

type Env = AppEnv["Bindings"];

export type PromoRow = {
  id: string;
  shop_id: string;
  name: string;
  kind: PromoKind;
  config: string;
  schedule: string | null;
  active: number;
  starts_at: number;
  ends_at: number | null;
  created_at: number;
  updated_at: number;
};

export function rowToPromo(r: PromoRow): Promo & { created_at: number; updated_at: number } {
  let config: any = {};
  try {
    config = JSON.parse(r.config);
  } catch {}
  const s = parseSchedule(r.schedule);
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    active: r.active,
    starts_at: r.starts_at,
    ends_at: r.ends_at,
    // ช่วงเวลาเสียในฐานข้อมูล = ไม่ให้โปรทำงาน (ปลอดภัยกว่าลดทั้งวัน)
    schedule: s === "invalid" ? { days: [], from: 0, to: 0 } : s,
    config,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

/** โปรทั้งหมดของร้าน (ไม่รวมที่ลบแล้ว) */
export async function shopPromos(env: Env, shopId: string) {
  const { results } = await env.DB.prepare("SELECT * FROM promotions WHERE shop_id = ? AND deleted_at IS NULL ORDER BY active DESC, created_at DESC")
    .bind(shopId)
    .all<PromoRow>();
  return results.map(rowToPromo);
}

/** โปรที่ใช้ได้ ณ เวลานี้ */
export async function livePromos(env: Env, shopId: string, t: number) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM promotions WHERE shop_id = ? AND deleted_at IS NULL AND active = 1 AND starts_at <= ? AND (ends_at IS NULL OR ends_at >= ?)"
  )
    .bind(shopId, t, t)
    .all<PromoRow>();
  return results.map(rowToPromo).filter((p) => promoLive(p, t));
}

type MenuLite = { id: string; name: string; price: number; available: number; image_url: string | null; options?: { min: number }[] };

/** เมนูที่ใส่ในชุดคอมโบได้: ไม่มีกลุ่มตัวเลือกที่บังคับเลือก (ลูกค้าเลือกตัวเลือกในชุดไม่ได้) */
export const comboable = (m: { options?: { min: number }[] }) => !(m.options ?? []).some((g) => g.min > 0);

/**
 * ข้อมูลโปรที่ลูกค้าเห็นในหน้าร้าน
 * - promos: โปรที่ใช้ได้ตอนนี้ (คอมโบมีรายการเมนู ราคาปกติ และหมดไหม)
 * - deals: ราคาโปรของแต่ละเมนู (ลดราคาเมนู = ส่วนลดต่อชิ้น, ซื้อ 1 แถม 1 = ป้าย)
 */
export function publicPromos(live: Promo[], items: MenuLite[]) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const name = (id: string) => byId.get(id)?.name;
  const deals: Record<string, { kind: "item" | "bogo"; saving: number; name: string }> = {};
  const promos = [];
  for (const p of live) {
    const base = { id: p.id, kind: p.kind, name: p.name, schedule: p.schedule, ends_at: p.ends_at };
    if (p.kind === "combo") {
      const cfg = p.config as ComboConfig;
      const parts = cfg.items.map((x) => ({ ...x, item: byId.get(x.id) }));
      if (parts.some((x) => !x.item)) continue; // เมนูในชุดถูกลบไปแล้ว
      const normal = parts.reduce((s, x) => s + x.item!.price * x.qty, 0);
      promos.push({
        ...base,
        text: parts.map((x) => (x.qty > 1 ? `${x.item!.name} ×${x.qty}` : x.item!.name)).join(" + "),
        price: cfg.price,
        normal,
        available: parts.every((x) => x.item!.available && comboable(x.item!)),
        image_url: parts.find((x) => x.item!.image_url)?.item!.image_url ?? null,
      });
      continue;
    }
    if (p.kind === "item") {
      const cfg = p.config as ItemConfig;
      for (const id of cfg.item_ids) {
        const m = byId.get(id);
        if (!m) continue;
        const saving = itemUnitSaving(cfg, m.price);
        if (saving > (deals[id]?.kind === "item" ? deals[id].saving : 0)) deals[id] = { kind: "item", saving, name: p.name };
      }
    }
    if (p.kind === "bogo") {
      const id = (p.config as BogoConfig).item_id;
      if (byId.has(id) && !deals[id]) deals[id] = { kind: "bogo", saving: 0, name: p.name };
    }
    const bogoItem = p.kind === "bogo" ? byId.get((p.config as BogoConfig).item_id) : undefined;
    if (p.kind === "bogo" && !bogoItem) continue;
    promos.push({ ...base, text: describePromo(p, name), available: p.kind === "bogo" ? !!bogoItem?.available : true });
  }
  return { promos, deals };
}
