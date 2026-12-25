/**
 * โหมดยุ่งของร้าน (เจ้าของหรือพนักงานหน้าร้านกดจากหน้าออเดอร์)
 * - บวกเวลาทำ +10 / +20 นาที นาน 1 ชม. → ลูกค้าเห็นเวลารอนานขึ้น ช่วงนัดรับเลื่อนตาม
 * - พักร้านส่ง 15 / 30 นาที → ลูกค้าเลือก "ร้านส่ง" ไม่ได้ชั่วคราว (รับที่ร้าน/กินที่ร้านยังได้)
 * หมดเวลาแล้วกลับปกติเอง ไม่ต้องมี cron
 */
import { withClosures } from "./closures.ts";

export const BUSY_EXTRA_OPTIONS = [10, 20] as const;
export const BUSY_EXTRA_SEC = 60 * 60;
export const DELIVERY_PAUSE_OPTIONS = [15, 30] as const;

export type BusyFields = { busy_extra_min?: number | null; busy_until?: number | null; delivery_pause_until?: number | null };
export type BusyState = { extra_min: number; until: number | null; delivery_paused_until: number | null };

/** สถานะ ณ เวลา t (ที่หมดเวลาแล้วถือว่าไม่มี) */
export function busyState(s: BusyFields, t: number): BusyState {
  const extraOn = (s.busy_extra_min ?? 0) > 0 && (s.busy_until ?? 0) > t;
  const paused = (s.delivery_pause_until ?? 0) > t;
  return { extra_min: extraOn ? s.busy_extra_min! : 0, until: extraOn ? s.busy_until! : null, delivery_paused_until: paused ? s.delivery_pause_until! : null };
}

export const isBusy = (b: BusyState) => b.extra_min > 0 || b.delivery_paused_until != null;

/** ร้านตามที่ลูกค้าเห็นตอนนี้: เวลาทำรวมเวลาที่บวก · ปิดร้านส่งถ้าพักอยู่ · งดบริการตามวันหยุดที่ตั้งไว้ */
export function withBusy<S extends BusyFields & { prep_minutes: number; accept_delivery: number; closures?: string | null }>(raw: S, t: number): S {
  const s = withClosures(raw, t);
  const b = busyState(s, t);
  if (!isBusy(b)) return s;
  return { ...s, prep_minutes: s.prep_minutes + b.extra_min, accept_delivery: b.delivery_paused_until ? 0 : s.accept_delivery };
}

export type BusyAction = { action: "extra"; minutes: number } | { action: "pause_delivery"; minutes: number } | { action: "clear" };

/** ตรวจคำขอจากร้าน → ค่าคอลัมน์ที่จะบันทึก หรือข้อความผิดพลาด */
export function busyUpdate(b: unknown, t: number): Partial<Required<BusyFields>> | { error: string } {
  const v = (b ?? {}) as Record<string, unknown>;
  const minutes = Number(v.minutes);
  if (v.action === "clear") return { busy_extra_min: 0, busy_until: 0, delivery_pause_until: 0 };
  if (v.action === "extra" && (BUSY_EXTRA_OPTIONS as readonly number[]).includes(minutes)) return { busy_extra_min: minutes, busy_until: t + BUSY_EXTRA_SEC };
  if (v.action === "pause_delivery" && (DELIVERY_PAUSE_OPTIONS as readonly number[]).includes(minutes)) return { delivery_pause_until: t + minutes * 60 };
  return { error: "ข้อมูลไม่ถูกต้อง" };
}
