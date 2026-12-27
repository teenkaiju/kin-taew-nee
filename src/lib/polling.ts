import { useEffect, useRef } from "react";

/** ข้อความจาก service worker เมื่อมี Push เข้า (public/sw.js) → หน้าที่เปิดอยู่โหลดใหม่ทันที */
export const PUSH_MESSAGE = "ktn-push";

/** ไม่มีใครแตะหน้าจอนานเท่านี้ = เปิดทิ้งไว้ */
const IDLE_AFTER = 10 * 60_000;

/**
 * เรียกฟังก์ชันซ้ำ เริ่มทุก ms มิลลิวินาที แล้วค่อย ๆ ห่างขึ้น (×1.5 ต่อรอบ) จนถึง maxMs ถ้าไม่มีใครแตะหน้าจอ
 * - แตะ/พิมพ์/กลับมาดูแท็บ/มี Push เข้า = เรียกทันทีและกลับไปถี่เหมือนเดิม
 * - ซ่อนแท็บ = หยุด
 * - ไม่มีใครแตะเกิน 10 นาที = ห่างขึ้นต่อจนถึง idleMs (เฉพาะงานที่ห่างถึง 1 นาทีได้อยู่แล้ว)
 * เปิดหน้าค้างไว้ทั้งวัน (เช่น แท็บเล็ตหน้าร้าน) จึงยิงคำขอน้อยลงมาก แต่ยังเห็นของใหม่ทันทีเมื่อมี Push
 * (โควตาคำขอต่อวันของ Cloudflare แผนฟรี: ดู docs/SCALING.md)
 */
export function usePolling(fn: () => unknown, ms: number, enabled = true, maxMs = Math.min(ms * 4, 60_000), idleMs = maxMs >= 60_000 ? 300_000 : maxMs) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wait = ms;
    let touched = Date.now();
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(tick, wait);
    };
    function tick() {
      if (document.visibilityState === "visible") ref.current();
      wait = Math.min(Math.round(wait * 1.5), Math.max(ms, Date.now() - touched > IDLE_AFTER ? idleMs : maxMs));
      schedule();
    }
    /** มีความเคลื่อนไหว: กลับไปถี่ (เรียกทันทีถ้าต้องการ) */
    const wake = (now: boolean) => {
      const idle = wait > ms;
      touched = Date.now();
      wait = ms;
      if (now) tick();
      else if (idle) schedule();
    };
    const onVisible = () => document.visibilityState === "visible" && wake(true);
    const onActivity = () => wake(false);
    const onMessage = (e: MessageEvent) => e.data?.type === PUSH_MESSAGE && wake(true);
    schedule();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pointerdown", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [ms, enabled, maxMs, idleMs]);
}
