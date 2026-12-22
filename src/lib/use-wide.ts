import { useSyncExternalStore } from "react";

/** จอกว้าง (แท็บเล็ต คอม) — ขนาดเดียวกับแอป iOS/Android: ตั้งแต่ 700 ขึ้นไปใช้แถบซ้ายและหน้าสองช่อง */
export const WIDE_QUERY = "(min-width: 700px)";

const mq = typeof window === "undefined" ? null : window.matchMedia(WIDE_QUERY);
const watch = (cb: () => void) => {
  mq?.addEventListener("change", cb);
  return () => mq?.removeEventListener("change", cb);
};

export const useWide = () =>
  useSyncExternalStore(
    watch,
    () => !!mq?.matches,
    () => false
  );
