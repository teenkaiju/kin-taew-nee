/**
 * เว็บจริงแยกเป็น 3 ที่อยู่ (ทุกเว็บใช้ API และฐานข้อมูลเดียวกัน ผ่าน worker หลัก kin-taew-nee)
 * ลูกค้า = เว็บหลัก · ร้านค้า = /shop · แอดมิน = /admin · แอปมือถือ = api. (เมื่อมีโดเมนของตัวเอง)
 * ที่อยู่ชุด workers.dev ใช้ได้เสมอ · ตั้งโดเมนของตัวเองใน shared/site-config.ts = มีอีกชุดหนึ่ง
 * ที่อยู่อื่น (เครื่องตัวเอง, ลิงก์ทดลองของ Cloudflare) ไม่อยู่ในรายการ → ทำงานเป็นเว็บเดียวแบบเดิม
 */
import { SITE_CONFIG } from "./site-config.ts";

export type Site = "customer" | "shop" | "admin";
export type SiteSet = Record<Site, string>;
export type SitesConfig = { workersDev: SiteSet; customDomain: string; shareLogin: boolean; redirectWorkersDev: boolean };

/** หน้าแรกของแต่ละเว็บ */
export const SITE_HOME: Record<Site, string> = { customer: "/", shop: "/shop", admin: "/admin" };

/** หน้านี้เป็นของเว็บไหน · "any" = มีทุกเว็บ (เข้าสู่ระบบ ข้อกำหนด ไฟล์ static) */
export function siteOfPath(path: string): Site | "any" {
  if (path === "/shop" || path.startsWith("/shop/")) return "shop";
  if (path === "/admin" || path.startsWith("/admin/")) return "admin";
  if (path === "/login" || path.startsWith("/login/") || path === "/privacy" || path === "/terms") return "any";
  if (path.startsWith("/api/") || /\.[a-z0-9]+$/i.test(path)) return "any";
  return "customer";
}

/** สร้างชุดฟังก์ชันจากค่าตั้ง (แยกออกมาเพื่อทดสอบกับโดเมนสมมติได้) */
export function makeSites(cfg: SitesConfig) {
  const domain = cfg.customDomain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
  const custom: SiteSet | null = domain ? { customer: `https://${domain}`, shop: `https://shop.${domain}`, admin: `https://admin.${domain}` } : null;
  /** ที่อยู่ API สำหรับแอปมือถือ (worker หลัก) */
  const apiOrigin = custom ? `https://api.${domain}` : cfg.workersDev.customer;
  const sets: SiteSet[] = custom ? [custom, cfg.workersDev] : [cfg.workersDev];
  /** ชุดหลัก: โดเมนของตัวเองถ้ามี ไม่งั้น workers.dev */
  const primary = sets[0];
  const extra: [string, Site][] = custom ? [[`https://www.${domain}`, "customer"]] : [];

  /** ที่อยู่นี้อยู่ชุดไหน เป็นเว็บไหน */
  function locate(origin: string): { set: SiteSet; site: Site } | null {
    for (const set of sets) for (const s of Object.keys(set) as Site[]) if (set[s] === origin) return { set, site: s };
    for (const [o, s] of extra) if (o === origin) return { set: custom!, site: s };
    return null;
  }

  /** ที่อยู่นี้เป็นเว็บไหน (null = ไม่ใช่เว็บจริง → โหมดเว็บเดียว) */
  const siteOfOrigin = (origin: string): Site | null => locate(origin)?.site ?? null;

  /** ชุดที่ใช้ทำลิงก์จากที่อยู่นี้ (เปิด redirectWorkersDev = ลิงก์จาก workers.dev ไปโดเมนของตัวเอง) */
  const linkSet = (set: SiteSet) => (custom && cfg.redirectWorkersDev && set === cfg.workersDev ? custom : set);

  /** เว็บ `site` ในชุดเดียวกับที่อยู่นี้ (ไม่รู้จัก = ชุดหลัก) */
  const originFor = (fromOrigin: string, site: Site): string => {
    const here = locate(fromOrigin);
    return (here ? linkSet(here.set) : primary)[site];
  };

  /**
   * ถ้าหน้าที่จะไปอยู่อีกเว็บ คืนที่อยู่เต็มของเว็บนั้น ไม่งั้นคืน null (ไปในเว็บเดิม)
   * @param origin ที่อยู่เว็บที่เปิดอยู่ เช่น location.origin
   * @param to path พร้อม query/hash เช่น "/shop/orders?x=1"
   */
  function crossSiteUrl(origin: string, to: string): string | null {
    const here = locate(origin);
    if (!here || !to.startsWith("/") || to.startsWith("//")) return null;
    const owner = siteOfPath(to.split(/[?#]/)[0]);
    const target = owner === "any" ? here.site : owner;
    const dest = linkSet(here.set)[target];
    return dest === origin ? null : dest + to;
  }

  /**
   * เปิดหน้าเว็บ (ไม่ใช่ /api) ที่อยู่ที่ไม่ใช่ที่อยู่หลักของหน้านั้น → ที่อยู่ที่ควรไป · null = อยู่ที่เดิม
   * - www. และ api. → เว็บลูกค้า (โดเมนของตัวเอง)
   * - เปิด redirectWorkersDev แล้ว: workers.dev → เว็บเดียวกันบนโดเมนของตัวเอง
   */
  function hostMove(url: URL): string | null {
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return null;
    if (custom && (url.origin === apiOrigin || url.origin === `https://www.${domain}`)) return custom.customer + url.pathname + url.search;
    const here = locate(url.origin);
    if (!here) return null;
    const dest = linkSet(here.set)[here.site];
    return dest === url.origin ? null : dest + url.pathname + url.search;
  }

  /** เปิด /shop หรือ /admin บนเว็บลูกค้า → ที่อยู่ใหม่บนเว็บร้านค้า/แอดมิน (ที่อยู่อื่นทำงานแบบเดิม → null) */
  function oldPathRedirect(url: URL): string | null {
    const moved = hostMove(url);
    if (moved) return moved;
    const here = locate(url.origin);
    if (here?.site !== "customer") return null;
    const owner = siteOfPath(url.pathname);
    return owner === "shop" || owner === "admin" ? here.set[owner] + url.pathname + url.search : null;
  }

  /**
   * คุกกี้เข้าสู่ระบบของที่อยู่นี้
   * - โดเมนของตัวเอง + shareLogin: ลูกค้า ร้านค้า api. ใช้คุกกี้ ktn_sid ของโดเมนหลักร่วมกัน (เข้าครั้งเดียวได้ทั้งสองเว็บ)
   * - แอดมินบนโดเมนของตัวเอง: คุกกี้ ktn_asid ของ admin. เท่านั้น (ไม่รับคุกกี้ร่วม)
   * - workers.dev / ที่อื่น: ktn_sid ของที่อยู่นั้นเท่านั้น (แบบเดิม)
   */
  function cookieScope(origin: string): { name: string; domain?: string } {
    if (!custom || !cfg.shareLogin) return { name: "ktn_sid" };
    const here = locate(origin);
    const onCustom = here?.set === custom || origin === apiOrigin;
    if (!onCustom) return { name: "ktn_sid" };
    if (here?.site === "admin") return { name: "ktn_asid" };
    return { name: "ktn_sid", domain: domain };
  }

  /** ที่อยู่เว็บลูกค้าทุกชุด (ลิงก์ในคิวอาร์ที่พิมพ์ไว้อาจเป็นชุดไหนก็ได้) */
  const customerOrigins = [...sets.map((s) => s.customer), ...extra.filter(([, s]) => s === "customer").map(([o]) => o)];

  return { custom, primary, sets, apiOrigin, customerOrigins, siteOfOrigin, originFor, crossSiteUrl, hostMove, oldPathRedirect, cookieScope };
}

const sites = makeSites(SITE_CONFIG);

/** ที่อยู่ชุดหลัก (โดเมนของตัวเองถ้าตั้งไว้ ไม่งั้น workers.dev) */
export const SITE_ORIGINS: SiteSet = sites.primary;
export const API_ORIGIN = sites.apiOrigin;
export const CUSTOMER_ORIGINS = sites.customerOrigins;
export const { siteOfOrigin, originFor, crossSiteUrl, hostMove, oldPathRedirect, cookieScope } = sites;

/**
 * ล็อกการซูมไหม: เว็บลูกค้าเท่านั้น (ให้รู้สึกเหมือนแอป) · เว็บร้านค้า/แอดมินซูมได้ตามปกติ
 * ที่อยู่จริงตัดสินจากที่อยู่เว็บ · เครื่องตัวเอง/ลิงก์ทดลอง (เว็บเดียว) ตัดสินจากหน้า
 */
export function zoomLocked(origin: string, path: string): boolean {
  const site = siteOfOrigin(origin);
  if (site) return site === "customer";
  const owner = siteOfPath(path);
  return owner !== "shop" && owner !== "admin";
}
