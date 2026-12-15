import { zoomLocked } from "@shared/sites.ts";

/**
 * ล็อกการซูมบนเว็บลูกค้า (shared/sites.ts `zoomLocked`)
 * - viewport maximum-scale=1, user-scalable=no: Android ซูมไม่ได้ · iPhone ไม่ซูมเองตอนแตะช่องกรอก
 * - iPhone ไม่สน user-scalable=no → กัน gesture* (Safari) และ touchmove 2 นิ้ว
 * - แตะสองครั้งไม่ซูม: คลาส `zoom-lock` บน <html> (touch-action: manipulation ใน base.css)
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
  document.addEventListener(
    "touchmove",
    (e) => {
      const scale = (e as TouchEvent & { scale?: number }).scale;
      if (e.touches.length > 1 || (scale !== undefined && scale !== 1)) stop(e);
    },
    { passive: false }
  );
}
