/**
 * เลขเวอร์ชันของทุกแอป (คู่มือ: docs/RELEASE-APPS.md "เลขเวอร์ชัน")
 *
 * - ที่เดียวที่เก็บเลข: `versions.json` ที่รากโปรเจกต์ (แอปละ 1 เลข ใช้ร่วมกันทั้ง iOS, Android และเว็บของแอปนั้น)
 * - เลขที่คนเห็น: MAJOR.MINOR.PATCH เช่น 1.4.2
 *   PATCH = แก้บั๊ก · MINOR = เพิ่มฟีเจอร์ · MAJOR = เปลี่ยนใหญ่หรือแอปเก่าต่อ API ไม่ได้แล้ว
 * - เลขบิลด์ (สโตร์บังคับให้เพิ่มทุกครั้ง): GitHub Actions ตั้งให้ ไม่ต้องจำเอง
 * - เว็บ: เลขเวอร์ชันของแอปนั้น + รหัส commit 7 ตัว เช่น 1.4.2 (a1b2c3d) · deploy ทุกครั้งที่ merge เลยใช้ commit แทนเลขบิลด์
 * - tag ปล่อยแอป: `customer-v1.4.2`, `shop-v1.4.2` (ต้องตรงกับ versions.json)
 * - ไฟล์แอป: `ios-customer-1.4.2-b431.ipa`, `android-shop-1.4.2-b431.aab` (ระบบ-แอป-เวอร์ชัน-บิลด์)
 */
export type ReleaseApp = "customer" | "shop" | "admin";
export const RELEASE_APPS: readonly ReleaseApp[] = ["customer", "shop", "admin"];
/** แอปที่มีบนมือถือ (แอดมินมีแต่เว็บ) */
export const MOBILE_APPS: readonly ReleaseApp[] = ["customer", "shop"];
export type ReleasePlatform = "ios" | "android" | "web";

/** เลขเวอร์ชันที่ปล่อยได้: 3 ช่องเสมอ */
export const SEMVER_RE = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

export type VersionPart = "major" | "minor" | "patch";

/** ขยับเลข: major → x+1.0.0 · minor → x.y+1.0 · patch → x.y.z+1 */
export function bumpVersion(v: string, part: VersionPart): string {
  if (!SEMVER_RE.test(v)) throw new Error(`เวอร์ชัน "${v}" ต้องเป็นแบบ 1.2.3`);
  const [a, b, c] = v.split(".").map(Number);
  if (part === "major") return `${a + 1}.0.0`;
  if (part === "minor") return `${a}.${b + 1}.0`;
  return `${a}.${b}.${c + 1}`;
}

export const releaseTag = (app: ReleaseApp, version: string) => `${app}-v${version}`;

/** อ่าน tag `customer-v1.2.3` → { app, version } · ไม่ใช่ tag ปล่อยแอป = null */
export function parseReleaseTag(tag: string): { app: ReleaseApp; version: string } | null {
  const m = /^([a-z]+)-v(.+)$/.exec(tag);
  if (!m || !MOBILE_APPS.includes(m[1] as ReleaseApp) || !SEMVER_RE.test(m[2])) return null;
  return { app: m[1] as ReleaseApp, version: m[2] };
}

/** ชื่อไฟล์แอปที่เก็บไว้: ระบบ-แอป-เวอร์ชัน-บิลด์ */
export const releaseFileName = (platform: ReleasePlatform, app: ReleaseApp, version: string, build: number | string, ext: string) =>
  `${platform}-${app}-${version}-b${build}.${ext}`;

/** เลขที่แสดงบนเว็บ: "1.2.3 (a1b2c3d)" · ไม่รู้ commit (รันในเครื่อง) = เลขอย่างเดียว */
export function webVersionLabel(version: string, commit: string): string {
  const c = commit.trim().slice(0, 7);
  return c ? `${version} (${c})` : version;
}
