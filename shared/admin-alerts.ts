/** การแจ้งเตือนถึงแอดมิน: ประเภท ค่าเริ่มต้น และช่วงไม่รบกวน (ไม่แตะ DB — ใช้ทั้ง worker และหน้าเว็บ) */

export const ADMIN_ALERT_KINDS = ["shop_new", "dispute", "topup", "banner", "support", "problem", "payback", "quota"] as const;
export type AdminAlertKind = (typeof ADMIN_ALERT_KINDS)[number];

/** ปิดไว้เป็นค่าเริ่มต้น (แบนเนอร์มาบ่อยและไม่ด่วน) */
const DEFAULT_OFF: readonly AdminAlertKind[] = ["banner"];
/** ส่ง Push แม้อยู่ในช่วงไม่รบกวน */
export const ALWAYS_PUSH: readonly AdminAlertKind[] = ["dispute"];

/** ช่วงไม่รบกวน 00:00–07:00 เวลาไทย */
export const QUIET_FROM = 0;
export const QUIET_TO = 7;

export type AdminAlertPrefs = { kinds: Record<AdminAlertKind, boolean>; quiet: boolean };

export function defaultPrefs(): AdminAlertPrefs {
  return { kinds: Object.fromEntries(ADMIN_ALERT_KINDS.map((k) => [k, !DEFAULT_OFF.includes(k)])) as Record<AdminAlertKind, boolean>, quiet: true };
}

/** อ่านค่าจาก DB (kinds เป็น JSON) · ค่าที่ไม่รู้จักถูกทิ้ง ค่าที่ไม่มีใช้ค่าเริ่มต้น */
export function parsePrefs(row: { kinds: string | null; quiet: number } | null): AdminAlertPrefs {
  const p = defaultPrefs();
  if (!row) return p;
  let saved: Record<string, unknown> = {};
  try {
    const v = JSON.parse(row.kinds ?? "{}");
    if (v && typeof v === "object" && !Array.isArray(v)) saved = v;
  } catch {
    // ค่าเสีย → ใช้ค่าเริ่มต้น
  }
  for (const k of ADMIN_ALERT_KINDS) if (typeof saved[k] === "boolean") p.kinds[k] = saved[k] as boolean;
  return { kinds: p.kinds, quiet: row.quiet !== 0 };
}

/** รับค่าจากฟอร์ม → เก็บเฉพาะประเภทที่รู้จัก */
export function cleanKinds(input: unknown): Record<AdminAlertKind, boolean> {
  const base = defaultPrefs().kinds;
  if (!input || typeof input !== "object") return base;
  for (const k of ADMIN_ALERT_KINDS) {
    const v = (input as Record<string, unknown>)[k];
    if (typeof v === "boolean") base[k] = v;
  }
  return base;
}

/** อยู่ในช่วงไม่รบกวนไหม (unix วินาที) */
export function inQuietHours(unix: number): boolean {
  const hour = Math.floor((unix + 7 * 3600) / 3600) % 24;
  return hour >= QUIET_FROM && hour < QUIET_TO;
}

/**
 * แอดมินคนนี้ควรได้อะไร: none = ไม่แจ้ง · inbox = เก็บในกล่องแจ้งเตือนอย่างเดียว · push = กล่อง + Push
 * ปิดประเภทนั้น → none · ช่วงไม่รบกวน → inbox (ยกเว้นเรื่องร้องเรียน)
 */
export function alertDelivery(prefs: AdminAlertPrefs, kind: AdminAlertKind, unix: number): "none" | "inbox" | "push" {
  if (!prefs.kinds[kind]) return "none";
  if (prefs.quiet && inQuietHours(unix) && !ALWAYS_PUSH.includes(kind)) return "inbox";
  return "push";
}

/** อีเมลแบบปิดบางส่วน เช่น ton••••@gmail.com */
export function maskEmail(email: string | null | undefined): string {
  if (!email) return "";
  const at = email.indexOf("@");
  if (at < 1) return "••••";
  return `${email.slice(0, Math.min(3, at))}••••${email.slice(at)}`;
}

/** รหัสออเดอร์ที่พิมพ์มา → รูปแบบที่ใช้ค้น (ตัดช่องว่าง # และทำเป็นตัวใหญ่) */
export function normalizeOrderCode(input: string): string {
  return input
    .trim()
    .replace(/^#/, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 12);
}
