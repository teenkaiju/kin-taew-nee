/** วัตถุดิบที่หมดของร้าน (ใช้คำนวณเมนู/ตัวเลือกที่หมดตาม) */
import type { AppEnv } from "../types.ts";
import { applyStock } from "../../shared/menu.ts";
import { parseIds, parseOptions } from "../lib/menu-options.ts";

type Env = AppEnv["Bindings"];

export async function outIngredients(env: Env, shopIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(shopIds)].slice(0, 50);
  if (!ids.length) return new Set();
  const { results } = await env.DB.prepare(`SELECT id FROM ingredients WHERE available = 0 AND shop_id IN (${ids.map(() => "?").join(",")})`)
    .bind(...ids)
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

/** แถว menu_items จาก DB → เมนูพร้อมสถานะหมดจากวัตถุดิบ */
export function stockItem<T extends { available: number; options: string | null; ingredients?: string | null }>(row: T, out: ReadonlySet<string>) {
  return applyStock({ ...row, options: parseOptions(row.options), ingredients: parseIds(row.ingredients) }, out);
}
