/** สถิติลูกค้าหลุดตรงไหน — ขั้นที่หน้าเว็บนับเอง (สั่งออเดอร์และส่งสลิปนับจากออเดอร์ในระบบ) */
export type FunnelStep = "view_shop" | "add_cart";
export const FUNNEL_STEPS: FunnelStep[] = ["view_shop", "add_cart"];
export const FUNNEL_DAYS = 7;

/** วันที่ตามเวลาไทย YYYY-MM-DD */
export const bkkDate = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);

/** เปอร์เซ็นต์ที่ไปต่อจากขั้นก่อน (ไม่มีข้อมูล = null) */
export const pass = (from: number, to: number) => (from > 0 ? Math.round((to / from) * 100) : null);
