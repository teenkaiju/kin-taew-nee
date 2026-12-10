import { useEffect, useState } from "react";

/** จอแคบ (มือถือ) — ใช้สลับหน้าร้านค้าเป็นแบบมือถือ */
export const NARROW_QUERY = "(max-width: 760px)";

export function useNarrow() {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(NARROW_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}
