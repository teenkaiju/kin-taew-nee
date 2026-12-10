/** ตรวจ/อ่านตัวเลือกเมนูที่ร้านตั้ง (ชนิดข้อมูลและการคิดราคาอยู่ใน shared/menu.ts) */
import type { OptChoice, OptGroup } from "../../shared/menu.ts";
export { CUISINES, isCuisine, priceSelection } from "../../shared/menu.ts";

const sid = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,24}$/.test(v) ? v : null);
const name = (v: unknown, n = 40) => (typeof v === "string" ? v.trim().slice(0, n) : "");

/** รายการ id วัตถุดิบ (ไม่ซ้ำ ไม่เกิน 8) · null = รูปแบบผิด */
export function cleanIds(raw: unknown): string[] | null {
  if (raw == null) return [];
  if (!Array.isArray(raw) || raw.length > 8) return null;
  const ids = raw.map(sid);
  if (ids.some((x) => !x)) return null;
  return [...new Set(ids as string[])];
}

export function parseIds(json: string | null | undefined): string[] {
  try {
    return cleanIds(JSON.parse(json || "[]")) ?? [];
  } catch {
    return [];
  }
}

/** ตรวจ/ทำความสะอาดตัวเลือกที่ร้านส่งมา; คืน null ถ้าไม่ถูกต้อง */
export function cleanOptions(raw: unknown): OptGroup[] | null {
  if (raw == null) return [];
  if (!Array.isArray(raw) || raw.length > 8) return null;
  const out: OptGroup[] = [];
  const seen = new Set<string>();
  for (const g of raw as Record<string, unknown>[]) {
    const id = sid(g?.id);
    const gname = name(g?.name);
    if (!id || !gname || seen.has(id) || !Array.isArray(g.choices) || !g.choices.length || g.choices.length > 20) return null;
    seen.add(id);
    const choices: OptChoice[] = [];
    const cseen = new Set<string>();
    for (const ch of g.choices as Record<string, unknown>[]) {
      const cid = sid(ch?.id);
      const cname = name(ch?.name);
      const price = Math.round(Number(ch?.price ?? 0));
      if (!cid || !cname || cseen.has(cid) || !Number.isInteger(price) || price < 0 || price > 1_000_000) return null;
      cseen.add(cid);
      const ingredients = cleanIds(ch?.ingredients);
      if (!ingredients) return null;
      choices.push(ingredients.length ? { id: cid, name: cname, price, ingredients } : { id: cid, name: cname, price });
    }
    const min = Math.max(0, Math.min(Math.round(Number(g.min ?? 0)) || 0, choices.length));
    const max = Math.max(min || 1, Math.min(Math.round(Number(g.max ?? 1)) || 1, choices.length));
    out.push({ id, name: gname, min, max, choices });
  }
  return out;
}

export function parseOptions(json: string | null | undefined): OptGroup[] {
  try {
    return cleanOptions(JSON.parse(json || "[]")) ?? [];
  } catch {
    return [];
  }
}
