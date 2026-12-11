/**
 * ฉบับของข้อกำหนด: เปลี่ยนค่าเมื่อแก้เนื้อหา → ทุกคนต้องกดยอมรับใหม่ก่อนใช้งานต่อ
 * เนื้อหายังเป็นร่าง ต้องให้ผู้รู้กฎหมายตรวจก่อนใช้จริง (ดู docs/BACKLOG.md)
 */
export const CUSTOMER_TERMS_VERSION = "2026-12-11";
export const SHOP_TERMS_VERSION = "2026-12-11";
/** วันที่มีผล (แสดงในหน้า "ข้อกำหนดมีการเปลี่ยนแปลง") */
export const CUSTOMER_TERMS_EFFECTIVE = "2026-12-11";

/** ต้องกดยอมรับข้อกำหนดลูกค้าไหม: new = ยังไม่เคย, update = เคยแต่เป็นฉบับเก่า */
export function termsNeed(version: string | null | undefined, current: string): "new" | "update" | null {
  if (!version) return "new";
  return version === current ? null : "update";
}
