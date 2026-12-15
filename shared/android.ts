/**
 * แอป Android ของลูกค้า (Trusted Web Activity ใน android/)
 * เว็บลูกค้าต้องตอบ /.well-known/assetlinks.json ด้วยลายนิ้วมือ SHA-256 ของกุญแจเซ็นแอป
 * ไม่งั้นแอปจะเปิดเว็บพร้อมแถบที่อยู่แบบ Chrome แทนเต็มจอ (ดู docs/ANDROID.md)
 */
export const ANDROID_PACKAGE = "app.kintaewnee.customer";
export const ASSET_LINKS_PATH = "/.well-known/assetlinks.json";

const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/** ANDROID_CERT_SHA256 = ลายนิ้วมือคั่นด้วยจุลภาค (กุญแจ Play App Signing + กุญแจอัปโหลด) · ค่าผิดรูปแบบถูกข้าม */
export function parseFingerprints(raw: string | undefined): string[] {
  const out: string[] = [];
  for (const part of (raw ?? "").split(",")) {
    const f = part.trim().toUpperCase();
    if (FINGERPRINT.test(f) && !out.includes(f)) out.push(f);
  }
  return out;
}

export function assetLinks(raw: string | undefined) {
  const fingerprints = parseFingerprints(raw);
  if (!fingerprints.length) return [];
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: fingerprints },
    },
  ];
}
