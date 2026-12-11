/**
 * เว็บจริงแยกเป็น 3 ที่อยู่ (ทุกเว็บใช้ API และฐานข้อมูลเดียวกัน ผ่าน worker หลัก kin-taew-nee)
 * ลูกค้า = เว็บหลัก · ร้านค้า = /shop · แอดมิน = /admin
 * ที่อยู่อื่น (เครื่องตัวเอง, ลิงก์ทดลองของ Cloudflare) ไม่อยู่ในรายการนี้ → ทำงานเป็นเว็บเดียวแบบเดิม
 */
export type Site = "customer" | "shop" | "admin";

export const SITE_ORIGINS: Record<Site, string> = {
  customer: "https://kin-taew-nee.kintaewnee.workers.dev",
  shop: "https://kin-taew-nee-shop.kintaewnee.workers.dev",
  admin: "https://kin-taew-nee-admin.kintaewnee.workers.dev",
};

/** หน้าแรกของแต่ละเว็บ */
export const SITE_HOME: Record<Site, string> = { customer: "/", shop: "/shop", admin: "/admin" };

/** ที่อยู่นี้เป็นเว็บไหน (null = ไม่ใช่เว็บจริง → โหมดเว็บเดียว) */
export function siteOfOrigin(origin: string): Site | null {
  for (const s of Object.keys(SITE_ORIGINS) as Site[]) if (SITE_ORIGINS[s] === origin) return s;
  return null;
}

/** หน้านี้เป็นของเว็บไหน · "any" = มีทุกเว็บ (เข้าสู่ระบบ ข้อกำหนด ไฟล์ static) */
export function siteOfPath(path: string): Site | "any" {
  if (path === "/shop" || path.startsWith("/shop/")) return "shop";
  if (path === "/admin" || path.startsWith("/admin/")) return "admin";
  if (path === "/login" || path.startsWith("/login/") || path === "/privacy" || path === "/terms") return "any";
  if (path.startsWith("/api/") || /\.[a-z0-9]+$/i.test(path)) return "any";
  return "customer";
}

/**
 * ถ้าหน้าที่จะไปอยู่อีกเว็บ คืนที่อยู่เต็มของเว็บนั้น ไม่งั้นคืน null (ไปในเว็บเดิม)
 * @param origin ที่อยู่เว็บที่เปิดอยู่ เช่น location.origin
 * @param to path พร้อม query/hash เช่น "/shop/orders?x=1"
 */
export function crossSiteUrl(origin: string, to: string): string | null {
  const here = siteOfOrigin(origin);
  if (!here || !to.startsWith("/") || to.startsWith("//")) return null;
  const path = to.split(/[?#]/)[0];
  const owner = siteOfPath(path);
  if (owner === "any" || owner === here) return null;
  return SITE_ORIGINS[owner] + to;
}

/** เปิด /shop หรือ /admin บนเว็บลูกค้า → ที่อยู่ใหม่บนเว็บร้านค้า/แอดมิน (ที่อยู่อื่นทำงานแบบเดิม → null) */
export function oldPathRedirect(url: URL): string | null {
  if (url.origin !== SITE_ORIGINS.customer) return null;
  const owner = siteOfPath(url.pathname);
  return owner === "shop" || owner === "admin" ? SITE_ORIGINS[owner] + url.pathname + url.search : null;
}
