/**
 * กล่องแจ้งเตือนแยกตามเว็บ: เว็บลูกค้าเห็นเรื่องลูกค้า · เว็บร้านเห็นเรื่องร้าน · เว็บแอดมินเห็นเรื่องแอดมิน
 * ดูจากที่อยู่ปลายทางของแจ้งเตือน (url): /shop… = ร้าน · /admin… = แอดมิน · อื่น ๆ = ลูกค้า
 * Push ยังส่งทุกเรื่องไปทุกเครื่องเหมือนเดิม (กดแล้วพาไปเว็บที่ถูกเอง) — แยกเฉพาะรายการในกล่องและตัวเลขยังไม่อ่าน
 */
import type { Site } from "./sites.ts";

const under = (url: string, prefix: string) => url === prefix || url.startsWith(`${prefix}/`) || url.startsWith(`${prefix}?`) || url.startsWith(`${prefix}#`);

/** แจ้งเตือนนี้เป็นของเว็บไหน */
export function noteSite(url: string | null | undefined): Site {
  const u = url ?? "";
  if (under(u, "/shop")) return "shop";
  if (under(u, "/admin")) return "admin";
  return "customer";
}

const sqlUnder = (prefix: string) => `(url = '${prefix}' OR url LIKE '${prefix}/%' OR url LIKE '${prefix}?%' OR url LIKE '${prefix}#%')`;

/** เงื่อนไข SQL ต่อท้าย WHERE (ตาราง notifications) · site = null (เช่น แอปมือถือเรียก API ตรง) = ไม่กรอง */
export function inboxSql(site: Site | null): string {
  if (site === "shop") return ` AND ${sqlUnder("/shop")}`;
  if (site === "admin") return ` AND ${sqlUnder("/admin")}`;
  if (site === "customer") return ` AND NOT ${sqlUnder("/shop")} AND NOT ${sqlUnder("/admin")}`;
  return "";
}
