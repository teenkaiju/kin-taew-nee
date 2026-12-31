/** สำรองข้อมูลทุกคืน: ส่งออกตารางใน D1 เป็น JSON ไปเก็บใน R2 (kin-taew-nee-backups) */

/** เก็บย้อนหลังกี่วัน */
export const BACKUP_KEEP_DAYS = 30;
/** เริ่มสำรองหลังเวลานี้ (ชั่วโมง เวลาไทย) ช่วงคนใช้น้อย */
export const BACKUP_START_HOUR = 3;
/** ถึงเวลานี้แล้วยังไม่เสร็จ = เตือนแอดมิน (ปกติเสร็จใน 10 นาที) */
export const BACKUP_LATE_HOUR = 9;
/** แถวต่อไฟล์ และแถวสูงสุดต่อรอบ cron (5 นาที) ให้แต่ละรอบใช้เวลาน้อย */
export const BACKUP_PAGE = 500;
export const BACKUP_ROWS_PER_RUN = 2000;

/**
 * ตารางที่ไม่สำรอง: รหัสเข้าระบบ/อุปกรณ์ (ผู้ใช้เข้าระบบใหม่ได้) ตัวนับกันสแปม รูปเก่าใน D1 (ย้ายไป R2 แล้ว) และตารางของระบบ
 * backup_runs ห้ามกู้คืน: แถวของคืนนั้นยังเป็น "กำลังสำรอง" cron จะทำต่อแล้วเขียนทับไฟล์สำรองที่กำลังใช้กู้
 */
export const BACKUP_SKIP = [
  "sessions",
  "app_grants",
  "staff_invites",
  "push_subscriptions",
  "apns_tokens",
  "fcm_tokens",
  "live_activities",
  "widget_tokens",
  "email_codes",
  "rate_limits",
  "backup_runs",
  "slip_blobs",
  "d1_migrations",
];

/** ตารางที่ล้างตอนกู้คืน (อ้างถึงผู้ใช้/ร้านแต่ไม่ได้สำรอง) — ทุกคนต้องเข้าระบบใหม่ · slip_blobs ไม่ล้าง (รูปที่ยังไม่ย้ายไป R2) */
export const RESTORE_CLEAR = [
  "sessions",
  "app_grants",
  "staff_invites",
  "push_subscriptions",
  "apns_tokens",
  "fcm_tokens",
  "live_activities",
  "widget_tokens",
  "email_codes",
  "rate_limits",
];

export const backupTable = (name: string) => !BACKUP_SKIP.includes(name) && !name.startsWith("sqlite_") && !name.startsWith("_cf_");

/** ชื่อไฟล์ใน R2: วัน/ตาราง/ลำดับไฟล์ */
export const partKey = (day: string, table: string, n: number) => `${day}/${table}/${String(n).padStart(5, "0")}.json`;
export const manifestKey = (day: string) => `${day}/manifest.json`;

/** วันที่ (YYYY-MM-DD) ที่เก่ากว่าที่เก็บไว้ เทียบกับวันนี้ */
export function expiredDays(days: string[], today: string, keep = BACKUP_KEEP_DAYS) {
  const cut = new Date(Date.parse(`${today}T00:00:00Z`) - (keep - 1) * 86400_000).toISOString().slice(0, 10);
  return days.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < cut);
}

export type BackupTable = { name: string; rows: number; parts: string[] };
export type BackupManifest = {
  day: string;
  started_at: number;
  finished_at: number;
  migration: string | null;
  schema: { name: string; sql: string }[];
  tables: BackupTable[];
};

export type Cell = null | number | string | boolean | { $b64: string };

/** แปลงค่าใน D1 ให้เก็บเป็น JSON ได้ (ไบต์ → base64) */
export function encodeCell(v: unknown): Cell {
  if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) {
    const bytes = v instanceof ArrayBuffer ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return { $b64: btoa(s) };
  }
  return v as Cell;
}

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;

function sqlValue(v: Cell): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NULL";
  if (typeof v === "boolean") return v ? "1" : "0";
  if (typeof v === "object") {
    const bin = atob(v.$b64);
    let hex = "";
    for (let i = 0; i < bin.length; i++) hex += bin.charCodeAt(i).toString(16).padStart(2, "0");
    return `X'${hex}'`;
  }
  return `'${String(v).replace(/'/g, "''")}'`;
}

/**
 * ไฟล์ SQL สำหรับกู้คืน 1 ฐาน: ลบข้อมูลเดิมแล้วใส่ข้อมูลจากไฟล์สำรอง ทีละตาราง
 * tables = ตารางที่ใส่ข้อมูล · clear = ตารางที่ล้างอย่างเดียว · แยกไฟล์ตามฐานใน scripts/restore-plan.ts
 * ใช้กับฐานข้อมูลที่รัน migration ถึงตัวเดียวกับใน manifest แล้ว (ดู docs/RUNBOOK.md)
 */
export function restoreSql(
  manifest: BackupManifest,
  rowsOf: (table: string) => Record<string, Cell>[],
  tables = manifest.tables.map((t) => t.name).filter(backupTable),
  clear = RESTORE_CLEAR
): string {
  const out = [`-- กู้คืนข้อมูลจากไฟล์สำรองวันที่ ${manifest.day} (migration ล่าสุด: ${manifest.migration ?? "-"})`, "PRAGMA defer_foreign_keys = true;"];
  for (const name of [...clear, ...tables]) out.push(`DELETE FROM ${ident(name)};`);
  for (const name of tables) {
    for (const row of rowsOf(name)) {
      const cols = Object.keys(row);
      if (!cols.length) continue;
      // แถวเดียวกันถูกเขียนใหม่ระหว่างสำรอง = มีสองแถวในไฟล์ ใช้แถวแรก ไม่ให้ทั้งไฟล์ล้ม
      out.push(`INSERT INTO ${ident(name)} (${cols.map(ident).join(", ")}) VALUES (${cols.map((c) => sqlValue(row[c])).join(", ")}) ON CONFLICT DO NOTHING;`);
    }
  }
  return out.join("\n") + "\n";
}
