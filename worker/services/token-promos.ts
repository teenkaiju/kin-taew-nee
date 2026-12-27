/** ส่วนลดเติม Token: แอดมินสร้าง/ปิด · ร้านเห็นและใช้ได้ที่หน้าเติม Token บนเว็บเท่านั้น (แอปร้านห้ามมีข้อความชวนเติม) */
import type { Env } from "../types.ts";
import { newId, now } from "./auth.ts";
import { bestPromo, PROMO_MAX_ADD, PROMO_MAX_PCT, type PromoKind, type PromoRule } from "../../shared/token-promo.ts";

type Audience = "all" | "first" | "some";
export type TokenPromo = PromoRule & {
  audience: Audience;
  per_shop: number;
  starts_at: number;
  active: number;
  created_at: number;
  /** รายการเติมที่ผ่านแล้ว / จำนวนร้าน */
  used: number;
  used_shops: number;
  /** ส่วนลดเป็นบาท และ Token ที่แถมไปแล้ว */
  cost: number;
  bonus: number;
  shops: { id: string; name: string }[];
};

export async function listTokenPromos(env: Env): Promise<TokenPromo[]> {
  const { results } = await env.DB.prepare(
    `SELECT p.*, COUNT(t.id) AS used, COUNT(DISTINCT t.shop_id) AS used_shops, COALESCE(SUM(t.amount - t.pay), 0) AS cost, COALESCE(SUM(t.bonus), 0) AS bonus,
       (SELECT json_group_array(json_object('id', s.id, 'name', s.name)) FROM token_promo_shops x JOIN shops s ON s.id = x.shop_id WHERE x.promo_id = p.id) AS shops
     FROM token_promos p LEFT JOIN token_topups t ON t.promo_id = p.id AND t.status = 'approved'
     GROUP BY p.id ORDER BY p.active DESC, p.created_at DESC LIMIT 60`
  ).all<Omit<TokenPromo, "shops"> & { shops: string }>();
  return results.map((r) => ({ ...r, shops: JSON.parse(r.shops) }));
}

const whole = (v: unknown) => (v === "" || v == null ? NaN : Math.trunc(Number(v)));
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** เที่ยงคืนต้นวันตามเวลาไทย */
const bkkStart = (ymd: string) => Date.parse(`${ymd}T00:00:00+07:00`) / 1000;

/** { name, kind, value, min, audience, shop_ids?, starts? "YYYY-MM-DD", ends? (รวมวันนั้น), per_shop } */
export function cleanTokenPromo(b: Record<string, unknown>, t = now()) {
  const name = typeof b.name === "string" ? b.name.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  const kind = b.kind === "pct" || b.kind === "add" ? (b.kind as PromoKind) : null;
  const value = whole(b.value);
  const min_amount = b.min === "" || b.min == null ? 0 : whole(b.min);
  const audience = ["all", "first", "some"].includes(b.audience as string) ? (b.audience as Audience) : null;
  const per_shop = audience === "first" ? 1 : whole(b.per_shop ?? 1);
  if (name.length < 2) return { error: "ตั้งชื่อโปรที่ร้านเห็น" } as const;
  if (!kind) return { error: "เลือกว่าจะลดราคาหรือแถม Token" } as const;
  if (kind === "pct" && !(value >= 1 && value <= PROMO_MAX_PCT)) return { error: `ลดได้ 1–${PROMO_MAX_PCT}%` } as const;
  if (kind === "add" && !(value >= 1 && value <= PROMO_MAX_ADD)) return { error: "แถมได้ 1–5,000 Token" } as const;
  if (!(min_amount >= 0 && min_amount <= 20000)) return { error: "ยอดเติมขั้นต่ำใส่ได้ 0–20,000 บาท" } as const;
  if (kind === "add" && value > Math.max(min_amount, 50)) return { error: "Token ที่แถมต้องไม่เกินยอดเติมขั้นต่ำ" } as const;
  if (!audience) return { error: "เลือกว่าร้านไหนได้" } as const;
  if (!(per_shop >= 1 && per_shop <= 100)) return { error: "ใช้ได้ร้านละ 1–100 ครั้ง" } as const;
  const s = typeof b.starts === "string" ? b.starts : "";
  const e = typeof b.ends === "string" ? b.ends : "";
  if ((s && !DAY.test(s)) || (e && !DAY.test(e))) return { error: "วันที่ไม่ถูกต้อง" } as const;
  const starts_at = s ? Math.max(bkkStart(s), t) : t;
  const ends_at = e ? bkkStart(e) + 86400 : null;
  if (!Number.isFinite(starts_at) || (ends_at !== null && !(ends_at > starts_at))) return { error: "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม และต้องยังไม่ผ่านไป" } as const;
  let shop_ids: string[] = [];
  if (audience === "some") {
    shop_ids = Array.isArray(b.shop_ids) ? [...new Set(b.shop_ids.map(String))] : [];
    if (!shop_ids.length) return { error: "เลือกร้านอย่างน้อย 1 ร้าน" } as const;
    if (shop_ids.length > 50) return { error: "เลือกได้ไม่เกิน 50 ร้าน" } as const;
  }
  return { name, kind, value, min_amount, audience, per_shop, starts_at, ends_at, shop_ids } as const;
}

export async function createTokenPromo(env: Env, v: Exclude<ReturnType<typeof cleanTokenPromo>, { error: string }>, t = now()) {
  if (v.shop_ids.length) {
    const ok = await env.DB.prepare(`SELECT COUNT(*) AS n FROM shops WHERE status = 'approved' AND id IN (${v.shop_ids.map(() => "?").join(",")})`)
      .bind(...v.shop_ids)
      .first<{ n: number }>();
    if (ok?.n !== v.shop_ids.length) return { error: "มีร้านที่เลือกไม่ได้แล้ว โหลดหน้าใหม่แล้วเลือกอีกครั้ง" };
  }
  const id = newId();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO token_promos (id, name, kind, value, min_amount, audience, per_shop, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, v.name, v.kind, v.value, v.min_amount, v.audience, v.per_shop, v.starts_at, v.ends_at, t),
    ...v.shop_ids.map((s) => env.DB.prepare("INSERT INTO token_promo_shops (promo_id, shop_id) VALUES (?, ?)").bind(id, s)),
  ]);
  return { id };
}

/** QR ที่ยังจ่ายได้ถือว่าจองสิทธิ์ไว้ */
const HOLD_SEC = 30 * 60;

/** โปรที่ร้านนี้ใช้ได้ตอนนี้ */
export async function promosFor(env: Env, shopId: string, t = now()): Promise<PromoRule[]> {
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.name, p.kind, p.value, p.min_amount, p.ends_at FROM token_promos p
     WHERE p.active = 1 AND p.starts_at <= ?2 AND (p.ends_at IS NULL OR p.ends_at > ?2)
       AND (p.audience = 'all'
         OR (p.audience = 'some' AND EXISTS (SELECT 1 FROM token_promo_shops x WHERE x.promo_id = p.id AND x.shop_id = ?1))
         OR (p.audience = 'first' AND NOT EXISTS (SELECT 1 FROM token_topups a WHERE a.shop_id = ?1 AND a.status IN ('approved', 'pending'))))
       AND (SELECT COUNT(*) FROM token_topups u WHERE u.promo_id = p.id AND u.shop_id = ?1
              AND (u.status IN ('approved', 'pending') OR (u.status = 'awaiting_slip' AND u.created_at > ?3))) < p.per_shop
     ORDER BY p.created_at`
  )
    .bind(shopId, t, t - HOLD_SEC)
    .all<PromoRule>();
  return results;
}

/** ราคาและโปรของการเติมครั้งนี้ (เซิร์ฟเวอร์คิดเองเสมอ) */
export async function priceTopup(env: Env, shopId: string, amount: number, t = now()) {
  const b = bestPromo(await promosFor(env, shopId, t), amount);
  return b ? { pay: b.pay, bonus: b.bonus, promo_id: b.promo.id, promo_name: b.promo.name } : { pay: amount, bonus: 0, promo_id: null, promo_name: null };
}

/**
 * ใช้โปรเกินสิทธิ์ไหม (เช่น เก็บ QR เก่าไว้หลายใบแล้วค่อยส่งสลิป) · เกิน = ไม่ผ่านอัตโนมัติ ให้แอดมินตรวจ เงินที่ร้านโอนมาแล้วไม่หาย
 */
export async function promoOverused(env: Env, topupId: string): Promise<boolean> {
  const r = await env.DB.prepare(
    `SELECT p.per_shop, p.audience,
       (SELECT COUNT(*) FROM token_topups o WHERE o.shop_id = t.shop_id AND o.id != t.id AND o.status IN ('approved', 'pending') AND o.promo_id = p.id) AS same,
       (SELECT COUNT(*) FROM token_topups o WHERE o.shop_id = t.shop_id AND o.id != t.id AND o.status IN ('approved', 'pending')) AS every
     FROM token_topups t JOIN token_promos p ON p.id = t.promo_id WHERE t.id = ?`
  )
    .bind(topupId)
    .first<{ per_shop: number; audience: Audience; same: number; every: number }>();
  return !!r && (r.same >= r.per_shop || (r.audience === "first" && r.every > 0));
}
