import { useEffect, useState } from "react";

/** จอแคบ (มือถือ) — ใช้สลับหน้าร้านค้าเป็นแบบมือถือ */
export const NARROW_QUERY = "(max-width: 760px)";

/** แท็บเล็ตแนวตั้ง — หน้าร้านย่อเมนูซ้ายไว้ก่อน */
const TABLET_QUERY = "(max-width: 1000px)";

function useMedia(query: string) {
  const [on, setOn] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const change = () => setOn(mq.matches);
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, [query]);
  return on;
}

export const useNarrow = () => useMedia(NARROW_QUERY);
export const useTablet = () => useMedia(TABLET_QUERY);
