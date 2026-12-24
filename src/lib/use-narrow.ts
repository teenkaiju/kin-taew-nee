import { useEffect, useState } from "react";

/** จอแคบ (มือถือ) · หน้าร้านค้าใช้ useWide (700) แทน ให้เท่ากับแอป */
export const NARROW_QUERY = "(max-width: 760px)";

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
