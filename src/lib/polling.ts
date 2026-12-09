import { useEffect, useRef } from "react";

/**
 * เรียกฟังก์ชันซ้ำทุก ms มิลลิวินาที แต่หยุดเมื่อแท็บถูกซ่อน และเรียกทันทีเมื่อกลับมาดู
 * ลดภาระเซิร์ฟเวอร์ตอนมีคนเปิดแอปค้างไว้หลายพันคน
 */
export function usePolling(fn: () => unknown, ms: number, enabled = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") ref.current();
      timer = setTimeout(tick, ms);
    };
    const onVisible = () => document.visibilityState === "visible" && tick();
    timer = setTimeout(tick, ms);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ms, enabled]);
}
