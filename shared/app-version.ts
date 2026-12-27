/**
 * เวอร์ชันขั้นต่ำของแอปมือถือ (แอดมินตั้งที่หน้า "สถานะระบบ" ไม่ต้อง deploy)
 * แอปเช็ก `GET /api/app/version` ตอนเปิดและตอนกลับเข้าแอป · เวอร์ชันในเครื่องต่ำกว่าขั้นต่ำ = ขึ้นหน้าให้อัปเดต (ใช้ต่อไม่ได้)
 * ขั้นต่ำว่าง = ไม่บังคับ · ลิงก์สโตร์ว่าง = หน้าอัปเดตไม่มีปุ่มไปสโตร์ (ยังไม่ได้ลงสโตร์ แอปไม่แครช)
 * แอปลูกค้า `GET /api/app/version` · แอปร้านค้า `GET /api/app/version/shop` (ตั้งแยกกัน เพราะเลขเวอร์ชันแยกกัน ดู shared/release.ts)
 * เว็บไม่ใช้ (เปิดเว็บได้เวอร์ชันล่าสุดเสมอ)
 */
export type AppPlatform = "ios" | "android";
/** แอปที่ตั้งขั้นต่ำได้ (แอดมินมีแต่เว็บ) */
export type MinVersionApp = "customer" | "shop";
export const MIN_VERSION_APPS: readonly MinVersionApp[] = ["customer", "shop"];
export const APP_PLATFORMS: readonly AppPlatform[] = ["ios", "android"];

/** latest_version = เวอร์ชันล่าสุดในสโตร์: แอปที่เก่ากว่าขึ้นหน้าต่างชวนอัปเดต ปิดไว้ทีหลังได้ · notes = สิ่งที่เปลี่ยน บรรทัดละเรื่อง */
export type AppVersionRule = { min_version: string; store_url: string; latest_version: string; notes: string };
export type AppVersions = Record<AppPlatform, AppVersionRule>;

/** รูปแบบเวอร์ชัน 1 ถึง 3 ช่อง เช่น 1 · 1.2 · 1.2.3 */
export const VERSION_RE = /^\d{1,5}(\.\d{1,5}){0,2}$/;
/** ที่อยู่หน้าแอปในสโตร์ที่ยอมรับ (กันใส่ลิงก์ไปที่อื่น) */
export const STORE_HOSTS: Record<AppPlatform, string> = { ios: "apps.apple.com", android: "play.google.com" };
export const STORE_URL_MAX = 300;

export const NO_RULE: AppVersionRule = { min_version: "", store_url: "", latest_version: "", notes: "" };
export const NOTES_MAX = 300;

/** key ในตาราง platform_settings · แอปลูกค้า app_min_ios · แอปร้านค้า app_shop_min_ios */
export const appVersionKeys = (p: AppPlatform, app: MinVersionApp = "customer") => {
  const pre = app === "customer" ? "app" : `app_${app}`;
  return { min: `${pre}_min_${p}`, store: `${pre}_store_${p}`, latest: `${pre}_latest_${p}`, notes: `${pre}_notes_${p}` };
};

/** เทียบเวอร์ชันทีละช่อง (ช่องที่ไม่มี = 0) · คืนค่า <0, 0, >0 */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** เวอร์ชันในเครื่องเก่ากว่าขั้นต่ำไหม · ขั้นต่ำว่างหรืออ่านเวอร์ชันไม่ออก = ไม่บังคับ (กันล็อกผู้ใช้เพราะค่าผิด) */
export function needsUpdate(current: string, min: string): boolean {
  if (!min || !VERSION_RE.test(min) || !VERSION_RE.test(current)) return false;
  return compareVersions(current, min) < 0;
}

/** ลิงก์สโตร์ใช้ได้ไหม: https และอยู่บนโดเมนสโตร์ของแพลตฟอร์มนั้น */
export function validStoreUrl(p: AppPlatform, url: string): boolean {
  if (url.length > STORE_URL_MAX) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === STORE_HOSTS[p] && !u.username && !u.password && !u.port;
  } catch {
    return false;
  }
}

/** แปลงค่าจากตาราง platform_settings (ค่าที่ไม่ผ่านรูปแบบ = ถือว่าว่าง) */
export function parseAppVersions(m: Record<string, string | undefined>, app: MinVersionApp = "customer"): AppVersions {
  const one = (p: AppPlatform): AppVersionRule => {
    const k = appVersionKeys(p, app);
    const min = (m[k.min] ?? "").trim();
    const store = (m[k.store] ?? "").trim();
    const latest = (m[k.latest] ?? "").trim();
    return {
      min_version: VERSION_RE.test(min) ? min : "",
      store_url: store && validStoreUrl(p, store) ? store : "",
      latest_version: VERSION_RE.test(latest) ? latest : "",
      notes: (m[k.notes] ?? "").trim(),
    };
  };
  return { ios: one("ios"), android: one("android") };
}

/** ตรวจค่าที่แอดมินส่งมา → ค่าที่จะบันทึก หรือข้อความผิดพลาด */
export function cleanAppVersions(b: unknown): AppVersions | { error: string } {
  const v = (b ?? {}) as Record<string, unknown>;
  const out = {} as AppVersions;
  for (const p of APP_PLATFORMS) {
    const r = (v[p] ?? {}) as Record<string, unknown>;
    const min = typeof r.min_version === "string" ? r.min_version.trim() : "";
    const store = typeof r.store_url === "string" ? r.store_url.trim() : "";
    const name = p === "ios" ? "iOS" : "Android";
    if (min && !VERSION_RE.test(min)) return { error: `เวอร์ชันขั้นต่ำของ ${name} ต้องเป็นตัวเลขแบบ 1.2.3` };
    if (store && !validStoreUrl(p, store)) return { error: `ลิงก์สโตร์ของ ${name} ต้องขึ้นต้นด้วย https://${STORE_HOSTS[p]}/` };
    const latest = typeof r.latest_version === "string" ? r.latest_version.trim() : "";
    const notes = typeof r.notes === "string" ? r.notes.trim().slice(0, NOTES_MAX) : "";
    if (latest && !VERSION_RE.test(latest)) return { error: `เวอร์ชันล่าสุดของ ${name} ต้องเป็นตัวเลขแบบ 1.2.3` };
    if (latest && min && compareVersions(latest, min) < 0) return { error: `เวอร์ชันล่าสุดของ ${name} ต้องไม่ต่ำกว่าขั้นต่ำ` };
    out[p] = { min_version: min, store_url: store, latest_version: latest, notes };
  }
  return out;
}
