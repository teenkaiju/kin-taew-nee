/**
 * ฟีเจอร์ในแอปมือถือที่ทำไว้แล้วแต่ยังซ่อน (เปิด-ปิดได้จากหน้า "สถานะระบบ" ของแอดมิน ไม่ต้องออกแอปใหม่)
 * เก็บใน platform_settings · ค่าเริ่มต้น = ปิด · แอปอ่านจาก GET /api/auth/config → features
 */
export const APP_FEATURES = {
  /** สแกน QR ติดโต๊ะในแอป iOS/Android (กินที่ร้าน) */
  table_scan: { key: "app_table_scan", label: "สแกน QR โต๊ะในแอป", help: "ปุ่มสแกน QR ติดโต๊ะในหน้าแรกและหน้ายืนยันสั่งของแอป iOS และ Android" },
} as const;

export type AppFeature = keyof typeof APP_FEATURES;
export type AppFeatures = Record<AppFeature, boolean>;

export const APP_FEATURE_NAMES = Object.keys(APP_FEATURES) as AppFeature[];
export const APP_FEATURE_KEYS = APP_FEATURE_NAMES.map((f) => APP_FEATURES[f].key);

/** แถวจาก platform_settings → เปิด/ปิด (ไม่มีแถว หรือค่าอื่นที่ไม่ใช่ "1" = ปิด) */
export function parseAppFeatures(rows: Record<string, string | undefined>): AppFeatures {
  return Object.fromEntries(APP_FEATURE_NAMES.map((f) => [f, rows[APP_FEATURES[f].key] === "1"])) as AppFeatures;
}

/** ค่าที่แอดมินส่งมา { table_scan: true } → เฉพาะชื่อที่รู้จัก ค่าต้องเป็น true/false · ไม่มีอะไรให้เปลี่ยน = error */
export function cleanAppFeatures(raw: unknown): Partial<AppFeatures> | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "ข้อมูลไม่ถูกต้อง" };
  const out: Partial<AppFeatures> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!(APP_FEATURE_NAMES as string[]).includes(k)) return { error: `ไม่รู้จักฟีเจอร์ ${k}` };
    if (typeof v !== "boolean") return { error: "ค่าต้องเป็นเปิดหรือปิด" };
    out[k as AppFeature] = v;
  }
  return Object.keys(out).length ? out : { error: "ไม่มีอะไรให้เปลี่ยน" };
}
