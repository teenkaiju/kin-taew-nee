import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useChatSocket } from "@/lib/chat-socket.ts";
import { usePolling } from "@/lib/polling.ts";

/**
 * สายสดของร้าน (docs/CHAT-REALTIME.md): ออเดอร์ แชท งานส่ง หรือเมนูของร้านเปลี่ยน → ทุกหน้าที่เปิดอยู่โหลดของตัวเองใหม่ทันที
 * ShopApp ถือสายเดียวต่อแท็บ · หน้าอื่นใช้ useShopPolling แทน usePolling
 */
const EVENT = "ktn-shop-live";
let connected = false;
const subs = new Set<() => void>();
const setConnected = (on: boolean) => {
  if (on === connected) return;
  connected = on;
  subs.forEach((f) => f());
};
export const useShopLive = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => connected
  );

/** สัญญาณเดียวกันมักมาติดกันหลายครั้ง (ออเดอร์เปลี่ยน + แจ้งเตือนเข้า): รวมเป็นรอบเดียว */
const GATHER_MS = 120;

export function useShopSocket(enabled: boolean) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const greeted = useRef(false);
  const live = useChatSocket("/shop/live/ws", enabled, (ev) => {
    // ต่อครั้งแรก หน้าเพิ่งโหลดของสดมาแล้ว · ต่อใหม่หลังหลุด = โหลดอีกรอบ เผื่อมีของมาตอนไม่มีสาย
    if (ev.t === "hello" && !greeted.current) return void (greeted.current = true);
    if (ev.t !== "changed" && ev.t !== "hello") return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => dispatchEvent(new Event(EVENT)), GATHER_MS);
  });
  useEffect(() => setConnected(live.connected), [live.connected]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      setConnected(false);
    },
    []
  );
}

/** โหลดทันทีเมื่อมีสัญญาณ · สัญญาณเข้าระหว่างกำลังโหลด = โหลดต่ออีกรอบเดียว */
export function useOnShopLive(load: () => unknown, enabled = true) {
  const fn = useRef(load);
  fn.current = load;
  const busy = useRef(false);
  const again = useRef(false);
  const run = useCallback(async () => {
    if (busy.current) return void (again.current = true);
    busy.current = true;
    try {
      do {
        again.current = false;
        await fn.current();
      } while (again.current);
    } catch {
      /* แต่ละหน้าบอกข้อผิดพลาดเอง */
    } finally {
      busy.current = false;
    }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    addEventListener(EVENT, run);
    return () => removeEventListener(EVENT, run);
  }, [enabled, run]);
}

/** ดึงซ้ำของหน้าร้าน: มีสายสด = ถามซ้ำแค่กันพลาดทุก 1 นาที (ประหยัดโควตา) · ไม่มีสาย = ถี่เท่าเดิม */
export function useShopPolling(load: () => unknown, ms: number, enabled = true, maxMs?: number, idleMs?: number) {
  const live = useShopLive();
  useOnShopLive(load, enabled);
  usePolling(load, live ? 60_000 : ms, enabled, live ? 60_000 : maxMs, live ? 60_000 : idleMs);
}
