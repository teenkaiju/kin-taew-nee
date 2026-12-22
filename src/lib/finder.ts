/** คำค้นหน้าแรกบนจอกว้าง: ช่องค้นหาอยู่บนแถบบน (MainBar) ผลอยู่ในหน้าแรก */
import { useSyncExternalStore } from "react";

let word = "";
const watchers = new Set<() => void>();

export function setFinder(q: string) {
  word = q;
  watchers.forEach((w) => w());
}

export const useFinder = () =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => watchers.delete(w);
    },
    () => word,
    () => ""
  );
