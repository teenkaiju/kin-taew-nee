/**
 * ยิงคำขอล่วงหน้าตอนเปิดเว็บ ไม่ต้องรอ /api/me ตอบก่อน (เดิมหน้าแรกรอ /me แล้วค่อยโหลดร้านโปร/สั่งอีกครั้ง)
 * - เครื่องที่เคยล็อกอิน (จำไว้ใน localStorage) เท่านั้นที่ยิงล่วงหน้า
 * - ผลใช้ได้ครั้งเดียวภายใน 15 วิ · ยิงพลาด/ออกจากระบบไปแล้ว = เรียกใหม่ตามปกติ
 */
import { api } from "@/lib/api.ts";

const HINT = "ktn_signed_in";
const TTL_MS = 15_000;
const pending = new Map<string, { at: number; p: Promise<unknown> }>();

export function rememberSignedIn(on: boolean) {
  try {
    if (on) localStorage.setItem(HINT, "1");
    else localStorage.removeItem(HINT);
  } catch {}
}

function wasSignedIn() {
  try {
    return localStorage.getItem(HINT) === "1";
  } catch {
    return false;
  }
}

/** เริ่มโหลดล่วงหน้า (เฉพาะเครื่องที่เคยล็อกอิน) */
export function prefetchSignedIn(paths: string[]) {
  if (!wasSignedIn()) return;
  for (const path of paths) {
    const p = api(path);
    p.catch(() => {}); // ไม่มีใครใช้ผลก็ไม่ต้องขึ้น error
    pending.set(path, { at: Date.now(), p });
  }
}

/** ใช้ผลที่โหลดล่วงหน้าไว้ (ถ้ามีและยังใหม่) ไม่งั้นเรียก API ตามปกติ */
export function apiOnce<T>(path: string): Promise<T> {
  const hit = pending.get(path);
  pending.delete(path);
  if (hit && Date.now() - hit.at < TTL_MS) return (hit.p as Promise<T>).catch(() => api<T>(path));
  return api<T>(path);
}
