/** แอดมินซ่อน/ระงับร้าน — เงื่อนไข SQL และสถานะ (ใช้ทั้งเซิร์ฟเวอร์และหน้าเว็บ) */

export type HoldKind = "hidden" | "suspended";
export const HOLD_DAYS = [1, 7, 30] as const;

const NOW = "CAST(strftime('%s','now') AS INTEGER)";
const p = (alias: string) => (alias ? `${alias}.` : "");
const active = (alias: string) => `(${p(alias)}admin_hold_until IS NULL OR ${p(alias)}admin_hold_until > ${NOW})`;

/** ร้านไม่ได้ถูกระงับอยู่ (สั่ง/เปิดหน้าร้านได้) */
export const notSuspendedSql = (alias = "") => `NOT (COALESCE(${p(alias)}admin_hold, '') = 'suspended' AND ${active(alias)})`;
/** ร้านขึ้นหน้าแรก/ค้นหา/โฆษณาได้ (ไม่ถูกซ่อนหรือระงับ) */
export const listedSql = (alias = "") => `(${p(alias)}admin_hold IS NULL OR NOT ${active(alias)})`;

/** สถานะที่มีผลตอนนี้ (หมดเวลาแล้ว = null) */
export function holdState(s: { admin_hold?: string | null; admin_hold_until?: number | null }, epochSec: number): HoldKind | null {
  if (s.admin_hold !== "hidden" && s.admin_hold !== "suspended") return null;
  if (s.admin_hold_until != null && s.admin_hold_until <= epochSec) return null;
  return s.admin_hold;
}
