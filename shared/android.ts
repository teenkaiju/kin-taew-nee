/**
 * แอป Android แบบ Trusted Web Activity (TWA) — ตอนนี้มีแอปร้านค้า (android-shop/) เปิดเว็บร้านค้าเต็มจอ
 * เว็บต้องตอบ /.well-known/assetlinks.json ด้วยลายนิ้วมือ SHA-256 ของกุญแจเซ็นแอป
 * ไม่งั้นแอปจะเปิดพร้อมแถบที่อยู่แบบ Chrome แทนเต็มจอ (ดู docs/ANDROID-SHOP.md)
 */
export const SHOP_ANDROID_PACKAGE = "com.kintaewnee.shop";
export const ASSET_LINKS_PATH = "/.well-known/assetlinks.json";

const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/** ลายนิ้วมือคั่นด้วยจุลภาค (กุญแจ Play App Signing + กุญแจอัปโหลด) · ค่าผิดรูปแบบถูกข้าม · ไม่สนตัวพิมพ์ */
export function parseFingerprints(raw: string | undefined): string[] {
  const out: string[] = [];
  for (const part of (raw ?? "").split(",")) {
    const f = part.trim().toUpperCase();
    if (FINGERPRINT.test(f) && !out.includes(f)) out.push(f);
  }
  return out;
}

/** เนื้อหา assetlinks.json · ยังไม่มีลายนิ้วมือ = [] (แอปยังเปิดได้ แต่มีแถบที่อยู่) */
export function assetLinks(packageName: string, raw: string | undefined) {
  const fingerprints = parseFingerprints(raw);
  if (!fingerprints.length) return [];
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: packageName, sha256_cert_fingerprints: fingerprints },
    },
  ];
}

/**
 * referrer ที่แอปร้านค้า (TWA) ส่งมาตอนเปิดเว็บ คือ android-app://com.kintaewnee.shop[/...]
 * ใช้รู้ว่ากำลังเปิดในแอปจาก Play เพื่อซ่อนการเติม Token (กฎ Google Play · ผู้ใช้เลือก 21 ธ.ค. 2026)
 */
export function isShopAppReferrer(referrer: string | undefined | null): boolean {
  const r = (referrer ?? "").trim().toLowerCase();
  const base = `android-app://${SHOP_ANDROID_PACKAGE}`;
  return r === base || r.startsWith(`${base}/`);
}
