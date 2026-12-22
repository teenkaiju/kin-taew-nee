import { useSyncExternalStore } from "react";

/** จอกว้าง (แท็บเล็ต คอม) — ขนาดเดียวกับแอป iOS/Android: ตั้งแต่ 700 ขึ้นไปใช้หน้าหลายช่อง */
export const WIDE_QUERY = "(min-width: 700px)";

function watch(query: string) {
  const mq = typeof window === "undefined" ? null : window.matchMedia(query);
  const subscribe = (cb: () => void) => {
    mq?.addEventListener("change", cb);
    return () => mq?.removeEventListener("change", cb);
  };
  return () =>
    useSyncExternalStore(
      subscribe,
      () => !!mq?.matches,
      () => false
    );
}

export const useWide = watch(WIDE_QUERY);
/** กว้างพอสำหรับสามช่อง (แท็บเล็ตแนวนอน) */
export const useRoomy = watch("(min-width: 1000px)");
