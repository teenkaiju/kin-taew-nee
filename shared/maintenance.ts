/**
 * โหมดปิดปรับปรุง (แอดมินเปิด-ปิดที่หน้า "สถานะระบบ")
 * เปิดอยู่ = ลูกค้าสั่งออเดอร์ใหม่ไม่ได้ ทุกเว็บขึ้นแถบแจ้ง · ออเดอร์ที่ค้างอยู่ทำต่อได้ตามปกติ · แอดมินใช้งานได้ตามปกติ
 * ตั้งเวลาสิ้นสุดได้ → เลยเวลาแล้วถือว่าปิดเอง (ไม่ต้องมี cron)
 */
export type Maintenance = { on: boolean; note: string; until: number | null };

export const MAINT_OFF: Maintenance = { on: false, note: "", until: null };
/** ข้อความถึงผู้ใช้ยาวได้ไม่เกิน */
export const MAINT_NOTE_MAX = 200;
/** ระยะเวลาให้เลือกตอนเปิด (นาที) · 0 = จนกว่าแอดมินจะปิดเอง */
export const MAINT_DURATIONS = [30, 60, 120, 0] as const;

/** แปลงค่าจากตาราง platform_settings */
export function parseMaintenance(m: Record<string, string | undefined>): Maintenance {
  const until = Number(m.maintenance_until ?? 0);
  return {
    on: m.maintenance_on === "1",
    note: (m.maintenance_note ?? "").slice(0, MAINT_NOTE_MAX),
    until: Number.isFinite(until) && until > 0 ? until : null,
  };
}

/** สถานะจริง ณ เวลา t: เลยเวลาสิ้นสุดแล้ว = ปิด */
export function liveMaintenance(m: Maintenance, t: number): Maintenance {
  if (!m.on || (m.until != null && m.until <= t)) return MAINT_OFF;
  return m;
}

/** ตรวจค่าที่แอดมินส่งมา → ค่าที่จะบันทึก หรือข้อความผิดพลาด */
export function cleanMaintenance(b: unknown, t: number): Maintenance | { error: string } {
  const v = (b ?? {}) as Record<string, unknown>;
  if (typeof v.on !== "boolean") return { error: "ข้อมูลไม่ถูกต้อง" };
  if (!v.on) return MAINT_OFF;
  const minutes = Number(v.minutes ?? 0);
  if (!(MAINT_DURATIONS as readonly number[]).includes(minutes)) return { error: "เลือกระยะเวลาไม่ถูกต้อง" };
  const note = typeof v.note === "string" ? v.note.trim().slice(0, MAINT_NOTE_MAX) : "";
  return { on: true, note, until: minutes ? t + minutes * 60 : null };
}
