import { zoomLocked } from "@shared/sites.ts";

/**
 * ล็อกการซูมบนเว็บลูกค้า (shared/sites.ts `zoomLocked`)
 * - viewport maximum-scale=1, user-scalable=no: Android ซูมไม่ได้ · iPhone ไม่ซูมเองตอนแตะช่องกรอก
 * - iPhone ไม่สน user-scalable=no → คลาส `zoom-lock` บน <html> (touch-action: pan-x pan-y ใน base.css
 *   = เลื่อนได้อย่างเดียว ถ่างนิ้ว/แตะสองครั้งไม่ซูม) และกัน gesture* ของ Safari
 * - กัน touchmove เฉพาะตอนมีนิ้วที่สองแตะอยู่: ถ้าฟัง touchmove แบบ passive:false ไว้ตลอด
 *   เบราว์เซอร์ต้องรอ JS ทุกครั้งก่อนเลื่อนจอ → เลื่อนกระตุกทั้งเว็บ
 * แผนที่ (MapLibre) ฟัง touch บนกล่องแผนที่เอง จึงยังถ่างนิ้วซูมแผนที่ได้
 */
const BASE = "width=device-width, initial-scale=1, viewport-fit=cover";
const LOCKED = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";

let locked = false;

/** เรียกตอนเปิดเว็บและทุกครั้งที่เปลี่ยนหน้า */
export function applyZoomLock(path = location.pathname) {
  locked = zoomLocked(location.origin, path);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const content = locked ? LOCKED : BASE;
  if (meta && meta.content !== content) meta.content = content;
  document.documentElement.classList.toggle("zoom-lock", locked);
}

const stop = (e: Event) => {
  if (locked && e.cancelable) e.preventDefault();
};

export function installZoomLock() {
  applyZoomLock();
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(type, stop, { passive: false });
  const onPinch = (e: TouchEvent) => {
    if (e.touches.length > 1) stop(e);
  };
  let guarding = false;
  const update = (e: TouchEvent) => {
    const pinch = locked && e.touches.length > 1;
    if (pinch === guarding) return;
    guarding = pinch;
    if (pinch) document.addEventListener("touchmove", onPinch, { passive: false });
    else document.removeEventListener("touchmove", onPinch);
  };
  for (const type of ["touchstart", "touchend", "touchcancel"] as const) document.addEventListener(type, update, { passive: true });
}
